using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using PortalGraduados.Api.Data;
using PortalGraduados.Api.Models;

namespace PortalGraduados.Api.Controllers;

[ApiController]
[Route("api/activacion")]
public class ActivacionController : ControllerBase
{
    private readonly PortalGraduadosDbContext _context;
    private readonly IPasswordHasher<Usuario> _hasher;

    public ActivacionController(
        PortalGraduadosDbContext context,
        IPasswordHasher<Usuario> hasher)
    {
        _context = context;
        _hasher = hasher;
    }

    public sealed class EmisionDto
    {
        public bool IdentidadVerificada { get; set; }
    }

    public sealed class ConfirmacionDto
    {
        [Required]
        [EmailAddress]
        [StringLength(150)]
        public string Correo { get; set; } = "";

        [Required]
        [RegularExpression("^[A-Fa-f0-9]{32}$")]
        public string Codigo { get; set; } = "";

        [Required]
        [StringLength(100, MinimumLength = 8)]
        public string Contrasena { get; set; } = "";

        public bool Consentimiento { get; set; }

        public bool DeclaracionVeracidad { get; set; }
    }

    private static string CalcularHash(string codigo)
    {
        return Convert.ToHexString(
            SHA256.HashData(
                Encoding.UTF8.GetBytes(
                    codigo.Trim().ToUpperInvariant()
                )
            )
        );
    }

    private static bool EsPerfilPendiente(Graduado g)
    {
        return !string.IsNullOrWhiteSpace(g.Carnet)
            && !g.Verificado
            && !g.Consentimiento
            && !g.Usuario.EstadoCuenta;
    }

    // ==========================================
    // GENERAR CODIGO DE ACTIVACION
    // ==========================================

    [Authorize(Roles = "Administrador de la Escuela")]
    [HttpPost("emitir/{id:int}")]
    public async Task<IActionResult> Emitir(
        int id,
        [FromBody] EmisionDto dto)
    {
        Response.Headers["Cache-Control"] = "no-store";

        if (!dto.IdentidadVerificada)
        {
            return BadRequest(new
            {
                mensaje = "Primero verifica la identidad del graduado."
            });
        }

        if (!int.TryParse(
            User.FindFirst("sub")?.Value,
            out int idAdministrador))
        {
            return Unauthorized();
        }

        await using var transaccion =
            await _context.Database.BeginTransactionAsync();

        await _context.Database.SqlQuery<int>($"""
            SELECT id_graduado AS "Value"
            FROM public.graduado
            WHERE id_graduado = {id}
            FOR UPDATE
            """).ToListAsync();

        var graduado = await _context.Graduados
            .Include(g => g.Usuario)
            .FirstOrDefaultAsync(g =>
                g.IdGraduado == id &&
                g.Usuario.Rol.NombreRol == "Graduado");

        if (graduado is null)
        {
            return NotFound(new
            {
                mensaje = "El graduado no existe."
            });
        }

        if (!EsPerfilPendiente(graduado))
        {
            return Conflict(new
            {
                mensaje = "El perfil no admite esta activacion."
            });
        }

        var codigo = Convert.ToHexString(
            RandomNumberGenerator.GetBytes(16));

        var hash = CalcularHash(codigo);

        await _context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.activacion_graduado (
                id_graduado,
                codigo_hash,
                emitido_por,
                emitido_en,
                vence_en,
                consumido_en,
                veracidad_aceptada
            )
            VALUES (
                {id},
                {hash},
                {idAdministrador},
                clock_timestamp() AT TIME ZONE 'UTC',
                (clock_timestamp() AT TIME ZONE 'UTC')
                    + INTERVAL '24 hours',
                NULL,
                false
            )
            ON CONFLICT (id_graduado)
            DO UPDATE SET
                codigo_hash = EXCLUDED.codigo_hash,
                emitido_por = EXCLUDED.emitido_por,
                emitido_en = EXCLUDED.emitido_en,
                vence_en = EXCLUDED.vence_en,
                consumido_en = NULL,
                veracidad_aceptada = false
            """);

        await transaccion.CommitAsync();

        bool correoEnviado = false;

        var config = HttpContext.RequestServices
            .GetRequiredService<IConfiguration>();

        var entorno = HttpContext.RequestServices
            .GetRequiredService<IWebHostEnvironment>();

        if (entorno.IsDevelopment() &&
            config["Correo:Host"] == "mailpit")
        {
            try
            {
                using var mensajeCorreo =
                    new System.Net.Mail.MailMessage(
                        "portal@portal.example",
                        graduado.Usuario.Correo,
                        "Activa tu cuenta - Portal de Graduados UES",
                        "Portal de Graduados - UES\n\n" +
                        "Hola, " + graduado.Nombres + ".\n\n" +
                        "Tu codigo de activacion es:\n\n" +
                        codigo + "\n\n" +
                        "Validez: 24 horas.\n\n" +
                        "Ingresa al portal y selecciona " +
                        "Activar mi cuenta.\n\n" +
                        "No compartas este codigo."
                    );

                mensajeCorreo.SubjectEncoding = Encoding.UTF8;
                mensajeCorreo.BodyEncoding = Encoding.UTF8;

                using var smtp =
                    new System.Net.Mail.SmtpClient(
                        "mailpit",
                        config.GetValue<int>(
                            "Correo:Puerto", 1025)
                    );

                smtp.EnableSsl = false;

                using var limite =
                    new CancellationTokenSource(
                        TimeSpan.FromSeconds(10));

                await smtp.SendMailAsync(
                    mensajeCorreo,
                    limite.Token);

                correoEnviado = true;
            }
            catch (Exception)
            {
                HttpContext.RequestServices
                    .GetRequiredService<
                        ILogger<ActivacionController>>()
                    .LogWarning(
                        "No se pudo enviar el codigo al graduado {Id}.",
                        id);
            }
        }

        return Ok(new
        {
            correoEnviado,
            mensaje = correoEnviado
                ? "Codigo enviado al correo registrado."
                : "Codigo generado para entrega privada.",
            correo = graduado.Usuario.Correo,
            codigo = correoEnviado ? "" : codigo,
            horasValidez = 24
        });
    }

    // ==========================================
    // CONFIRMAR ACTIVACION
    // ==========================================

    [AllowAnonymous]
    [EnableRateLimiting("login")]
    [HttpPost("confirmar")]
    public async Task<IActionResult> Confirmar(
        [FromBody] ConfirmacionDto dto)
    {
        Response.Headers["Cache-Control"] = "no-store";

        if (!dto.Consentimiento ||
            !dto.DeclaracionVeracidad)
        {
            return BadRequest(new
            {
                mensaje =
                    "Debes aceptar ambas declaraciones."
            });
        }

        if (string.IsNullOrWhiteSpace(dto.Contrasena))
        {
            return BadRequest(new
            {
                mensaje = "Introduce una contrasena valida."
            });
        }

        var correo = dto.Correo.Trim().ToLowerInvariant();

        var hash = CalcularHash(dto.Codigo);

        await using var transaccion =
            await _context.Database.BeginTransactionAsync();

        var ids = await _context.Database.SqlQuery<int>($"""
            SELECT g.id_graduado AS "Value"
            FROM public.graduado g
            JOIN public.usuario u
                ON u.id_usuario = g.id_usuario
            WHERE u.correo = {correo}
            FOR UPDATE OF g
            """).ToListAsync();

        if (ids.Count != 1)
        {
            return CodigoInvalido();
        }

        var id = ids[0];

        var graduado = await _context.Graduados
            .Include(g => g.Usuario)
            .FirstOrDefaultAsync(g =>
                g.IdGraduado == id &&
                g.Usuario.Rol.NombreRol == "Graduado");

        if (graduado is null ||
            !EsPerfilPendiente(graduado))
        {
            return CodigoInvalido();
        }

        var actualizadas =
            await _context.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE public.activacion_graduado
                SET consumido_en =
                        clock_timestamp() AT TIME ZONE 'UTC',
                    codigo_hash = NULL,
                    veracidad_aceptada = true

                WHERE id_graduado = {id}
                    AND codigo_hash = {hash}
                    AND consumido_en IS NULL
                    AND vence_en >
                        (clock_timestamp() AT TIME ZONE 'UTC')
                """);

        if (actualizadas != 1)
        {
            return CodigoInvalido();
        }

        graduado.Usuario.ContrasenaHash =
            _hasher.HashPassword(
                graduado.Usuario,
                dto.Contrasena);

        graduado.Consentimiento = true;
        graduado.Verificado = true;
        graduado.Usuario.EstadoCuenta = true;

        graduado.FechaUltimaActualizacion =
            DateTime.SpecifyKind(
                DateTime.UtcNow,
                DateTimeKind.Unspecified);

        await _context.SaveChangesAsync();

        var responsable = await _context.Database.SqlQuery<int>($"""
            SELECT emitido_por AS "Value"
            FROM public.activacion_graduado
            WHERE id_graduado = {id}
            """).SingleAsync();

        await HistorialAprobacionesDb.Registrar(
            _context,
            "Graduado",
            id,
            graduado.Nombres + " " + graduado.Apellidos,
            "Activacion completada",
            true,
            null,
            responsable
        );

        await transaccion.CommitAsync();

        return Ok(new
        {
            mensaje =
                "Cuenta activada. Ya puedes iniciar sesion."
        });
    }

    private IActionResult CodigoInvalido()
    {
        return BadRequest(new
        {
            mensaje =
                "Codigo invalido, vencido o ya utilizado."
        });
    }
}
