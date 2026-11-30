using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Net.Mail;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using PortalGraduados.Api.Data;

namespace PortalGraduados.Api.Controllers
{
    [ApiController]
    [Route("api/verificacion-correo")]
    public class VerificacionCorreoController : ControllerBase
    {
        private readonly PortalGraduadosDbContext _context;
        private readonly IConfiguration _config;
        private readonly IWebHostEnvironment _entorno;

        public VerificacionCorreoController(
            PortalGraduadosDbContext context,
            IConfiguration config,
            IWebHostEnvironment entorno)
        {
            _context = context;
            _config = config;
            _entorno = entorno;
        }

        public sealed class SolicitudDto
        {
            [Required]
            [EmailAddress]
            [StringLength(150)]
            public string Correo { get; set; } = "";
        }

        [AllowAnonymous]
        [EnableRateLimiting("login")]
        [HttpPost("solicitar")]
        public async Task<IActionResult> Solicitar(
            [FromBody] SolicitudDto dto)
        {
            Response.Headers["Cache-Control"] = "no-store";

            if (!_entorno.IsDevelopment() ||
                _config["Correo:Host"] != "mailpit")
            {
                return StatusCode(503, new
                {
                    mensaje = "Servicio de correo no disponible."
                });
            }

            var correo = dto.Correo.Trim().ToLowerInvariant();

            if (await _context.Usuarios.AnyAsync(u =>
                u.Correo == correo))
            {
                return Conflict(new
                {
                    mensaje = "Ya existe una cuenta con ese correo."
                });
            }

            var codigo = Convert.ToHexString(
                RandomNumberGenerator.GetBytes(16));

            var hash = VerificacionCorreoDb.Hash(codigo);

            var actualizadas =
                await _context.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO public.verificacion_correo_registro AS v (
                        correo,
                        codigo_hash,
                        emitido_en,
                        vence_en
                    )
                    VALUES (
                        {correo},
                        {hash},
                        CURRENT_TIMESTAMP,
                        CURRENT_TIMESTAMP + INTERVAL '15 minutes'
                    )
                    ON CONFLICT (correo)
                    DO UPDATE SET
                        codigo_hash = EXCLUDED.codigo_hash,
                        emitido_en = EXCLUDED.emitido_en,
                        vence_en = EXCLUDED.vence_en
                    WHERE v.consumido_en IS NULL
                      AND v.emitido_en <
                        CURRENT_TIMESTAMP - INTERVAL '1 minute'
                    """);

            if (actualizadas == 0)
            {
                return StatusCode(429, new
                {
                    mensaje = "Espera un minuto antes de solicitar otro codigo."
                });
            }

            try
            {
                using var mensaje = new MailMessage(
                    "portal@portal.example",
                    correo,
                    "Verifica tu correo - Portal de Graduados UES",
                    "Tu codigo de verificacion es:\n\n" +
                    codigo +
                    "\n\nValidez: 15 minutos." +
                    "\nNo compartas este codigo."
                );

                mensaje.SubjectEncoding = Encoding.UTF8;
                mensaje.BodyEncoding = Encoding.UTF8;

                using var smtp = new SmtpClient(
                    "mailpit",
                    _config.GetValue<int>("Correo:Puerto", 1025)
                );

                smtp.EnableSsl = false;

                using var limite =
                    new CancellationTokenSource(
                        TimeSpan.FromSeconds(10));

                await smtp.SendMailAsync(
                    mensaje,
                    limite.Token);
            }
            catch (Exception)
            {
                await _context.Database.ExecuteSqlInterpolatedAsync($"""
                    DELETE FROM public.verificacion_correo_registro
                    WHERE correo = {correo}
                      AND codigo_hash = {hash}
                      AND consumido_en IS NULL
                    """);

                return StatusCode(503, new
                {
                    mensaje = "No se pudo enviar el correo. Intenta nuevamente."
                });
            }

            return Ok(new
            {
                mensaje = "Codigo enviado al correo registrado.",
                minutosValidez = 15
            });
        }
    }
}