using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PortalGraduados.Api.Data;

namespace PortalGraduados.Api.Controllers
{
    [Authorize(Roles = "Administrador de la Escuela")]
    [ApiController]
    [Route("api/aprobaciones")]
    public class AprobacionesController : ControllerBase
    {
        private readonly PortalGraduadosDbContext _context;

        public AprobacionesController(
            PortalGraduadosDbContext context)
        {
            _context = context;
        }

        public sealed class RegistroHistorial
        {
            public long IdHistorial { get; set; }
            public int Id { get; set; }
            public string Tipo { get; set; } = "";
            public string Titulo { get; set; } = "";
            public string Dato { get; set; } = "";
            public string Estado { get; set; } = "";
            public string MotivoRechazo { get; set; } = "";
            public DateTime Fecha { get; set; }
            public int IdAdministrador { get; set; }
            public string Administrador { get; set; } = "";
        }

        [HttpGet("historial")]
        public async Task<IActionResult> Listar(
            [FromQuery] string estado = "Aprobada",
            [FromQuery] int pagina = 1,
            [FromQuery] int tamano = 20)
        {
            if ((estado != "Aprobada" && estado != "Rechazada") ||
                pagina < 1 ||
                tamano < 1 ||
                tamano > 100 ||
                pagina > int.MaxValue / tamano)
            {
                return BadRequest(new
                {
                    mensaje = "Filtros invalidos."
                });
            }

            var consulta = _context.Database
                .SqlQueryRaw<RegistroHistorial>("""
                    SELECT
                        h.id_historial AS "IdHistorial",
                        h.id_solicitud AS "Id",
                        h.tipo AS "Tipo",
                        h.titulo AS "Titulo",
                        h.dato AS "Dato",
                        h.estado AS "Estado",
                        h.motivo_rechazo AS "MotivoRechazo",
                        h.fecha AS "Fecha",
                        h.id_administrador AS "IdAdministrador",
                        u.correo AS "Administrador"
                    FROM public.historial_aprobacion h
                    JOIN public.usuario u
                        ON u.id_usuario = h.id_administrador
                    """);

            var aprobadas = await consulta
                .CountAsync(h => h.Estado == "Aprobada");

            var rechazadas = await consulta
                .CountAsync(h => h.Estado == "Rechazada");

            var registros = await consulta
                .Where(h => h.Estado == estado)
                .OrderByDescending(h => h.IdHistorial)
                .Skip((pagina - 1) * tamano)
                .Take(tamano)
                .ToListAsync();

            return Ok(new
            {
                aprobadas,
                rechazadas,
                pagina,
                tamano,
                total = estado == "Aprobada"
                    ? aprobadas
                    : rechazadas,
                registros
            });
        }
    }
}