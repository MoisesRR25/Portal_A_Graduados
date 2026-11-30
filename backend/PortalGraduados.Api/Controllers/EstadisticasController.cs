
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PortalGraduados.Api.Data;

namespace PortalGraduados.Api.Controllers
{
    [Authorize(Roles = "Administrador de la Escuela")]
    [ApiController]
    [Route("api/[controller]")]
    public class EstadisticasController : ControllerBase
    {
        public sealed class EstadisticaAreaSql
        {
            public string Area { get; set; } = string.Empty;
            public long Total { get; set; }
        }

        public sealed class EmpleabilidadSql
        {
            public long Empleados { get; set; }
            public long Desempleados { get; set; }
        }

        public sealed class EstadisticaOfertaSql
        {
            public int IdOferta { get; set; }
            public string Cargo { get; set; } = string.Empty;
            public string Empresa { get; set; } = string.Empty;
            public string Estado { get; set; } = string.Empty;
            public long TotalPostulaciones { get; set; }
        }
        private readonly PortalGraduadosDbContext _context;

        public EstadisticasController(
            PortalGraduadosDbContext context)
        {
            _context = context;
        }

        // ==========================================
        // RF-12: RESUMEN ADMINISTRATIVO
        // ==========================================

        [HttpGet]
        [HttpGet("resumen")]
        public async Task<IActionResult> ObtenerResumen()
        {
            var ahora = DateTime.SpecifyKind(
                DateTime.UtcNow,
                DateTimeKind.Unspecified);

            var totalGraduados =
                await _context.Graduados.CountAsync();

            var graduadosVerificados =
                await _context.Graduados.CountAsync(g =>
                    g.Verificado &&
                    g.Consentimiento &&
                    g.Usuario.EstadoCuenta);

            var graduadosRechazados =
                HistorialAprobacionesDb.Rechazadas(
                    _context, "Graduado");

            var graduadosPendientes =
                await _context.Graduados.CountAsync(g =>
                    !g.Verificado &&
                    !graduadosRechazados.Contains(g.IdGraduado));

            var totalEmpresas =
                await _context.Empresas.CountAsync();

            var empresasActivas =
                await _context.Empresas.CountAsync(e =>
                    e.EstadoAprobacion &&
                    e.Usuario.EstadoCuenta);

            var empresasRechazadas =
                HistorialAprobacionesDb.Rechazadas(
                    _context, "Empresa");

            var empresasPendientes =
                await _context.Empresas.CountAsync(e =>
                    !e.EstadoAprobacion &&
                    !empresasRechazadas.Contains(e.IdEmpresa));

            var totalOfertas =
                await _context.Ofertas.CountAsync();

            var ofertasActivas =
                await _context.Database.SqlQueryRaw<long>("""
                    SELECT COUNT(*) AS "Value"
                    FROM public.vw_ofertas_vigentes
                    """).SingleAsync();

            var ofertasPendientes =
                await _context.Ofertas.CountAsync(o =>
                    o.Estado == "En revision");

            var ofertasCerradas =
                await _context.Ofertas.CountAsync(o =>
                    o.Estado == "Cerrada");

            var ofertasVencidas =
                await _context.Ofertas.CountAsync(o =>
                    o.Estado == "Publicada" &&
                    o.FechaCierre <= ahora);

            var totalPostulaciones =
                await _context.Postulaciones.CountAsync();

            var totalReportes =
                await _context.ReportesOferta.CountAsync();

            var reportesPendientes =
                await ReportesRevisionDb
                    .Pendientes(_context)
                    .CountAsync();

            var totalCargas =
                await _context.CargasPerfiles.CountAsync();

            // ==========================================
            // ESTADÍSTICAS DE EMPLEABILIDAD
            // ==========================================

            var empleabilidad = await _context.Database
                .SqlQueryRaw<EmpleabilidadSql>("""
                    SELECT
                        COALESCE(SUM(empleados), 0)::bigint
                            AS "Empleados",
                        COALESCE(SUM(desempleados), 0)::bigint
                            AS "Desempleados"
                    FROM public.vw_empleabilidad_area
                    """)
                .SingleAsync();

            var empleados = empleabilidad.Empleados;

            var desempleados = empleabilidad.Desempleados;

            var totalConEstadoConocido =
                empleados + desempleados;

            var tasaEmpleabilidad =
                totalConEstadoConocido == 0
                    ? 0
                    : Math.Round(
                        empleados * 100.0 /
                        totalConEstadoConocido, 2);

            return Ok(new
            {
                totalGraduados,
                graduadosVerificados,
                graduadosPendientes,

                totalEmpresas,
                empresasActivas,
                empresasPendientes,

                totalOfertas,
                ofertasActivas,
                ofertasPendientes,
                ofertasCerradas,
                ofertasVencidas,

                totalPostulaciones,
                totalReportes,
                reportesPendientes,

                totalPendientes =
                    graduadosPendientes +
                    empresasPendientes +
                    ofertasPendientes +
                    reportesPendientes,
                totalCargas,

                empleados,
                desempleados,

                otrosEstadosLaborales =
                    totalGraduados - totalConEstadoConocido,

                tasaEmpleabilidad,

                fechaConsulta = DateTime.UtcNow
            });
        }

        // ==========================================
        // ESTADÍSTICAS POR ESTADO ACADÉMICO
        // ==========================================

        [HttpGet("estado-academico")]
        public async Task<IActionResult> PorEstadoAcademico()
        {
            var resultado = await _context.Graduados
                .AsNoTracking()
                .GroupBy(g => g.EstadoAcademico)
                .Select(grupo => new
                {
                    estado = grupo.Key,
                    total = grupo.Count()
                })
                .OrderByDescending(g => g.total)
                .ToListAsync();

            return Ok(resultado);
        }

        // ==========================================
        // ESTADÍSTICAS POR ESTADO LABORAL
        // ==========================================

        [HttpGet("estado-laboral")]
        public async Task<IActionResult> PorEstadoLaboral()
        {
            var resultado = await _context.Graduados
                .AsNoTracking()
                .GroupBy(g => g.EstadoLaboral)
                .Select(grupo => new
                {
                    estado = grupo.Key,
                    total = grupo.Count()
                })
                .OrderByDescending(g => g.total)
                .ToListAsync();

            return Ok(resultado);
        }

        // ==========================================
        // ESTADÍSTICAS POR ÁREA PROFESIONAL
        // ==========================================

        [HttpGet("areas")]
        public async Task<IActionResult> PorArea()
        {
            var resultado = await _context.Database
                .SqlQueryRaw<EstadisticaAreaSql>("""
                    SELECT
                        area AS "Area",
                        total_graduados AS "Total"
                    FROM public.vw_graduados_por_area
                    """)
                .OrderByDescending(g => g.Total)
                .Select(g => new
                {
                    area = g.Area,
                    total = g.Total
                })
                .ToListAsync();

            return Ok(resultado);
        }

        // ==========================================
        // ESTADÍSTICAS POR AÑO DE GRADUACIÓN
        // ==========================================

        [HttpGet("anios")]
        public async Task<IActionResult> PorAnio()
        {
            var resultado = await _context.Graduados
                .AsNoTracking()
                .GroupBy(g => g.AnioGraduacion)
                .Select(grupo => new
                {
                    anio = grupo.Key,
                    total = grupo.Count()
                })
                .OrderBy(g => g.anio)
                .ToListAsync();

            return Ok(resultado);
        }

        // ==========================================
        // POSTULACIONES POR ESTADO
        // ==========================================

        [HttpGet("postulaciones")]
        public async Task<IActionResult> PorPostulacion()
        {
            var resultado = await _context.Postulaciones
                .AsNoTracking()
                .GroupBy(p => p.Estado)
                .Select(grupo => new
                {
                    estado = grupo.Key,
                    total = grupo.Count()
                })
                .OrderByDescending(p => p.total)
                .ToListAsync();

            return Ok(resultado);
        }

        // ==========================================
        // POSTULACIONES POR OFERTA
        // ==========================================

        [HttpGet("ofertas-estado")]
        public async Task<IActionResult> OfertasPorEstado()
        {
            var resultado = await _context.Ofertas
                .AsNoTracking()
                .GroupBy(o => o.Estado)
                .Select(g => new
                {
                    estado = g.Key,
                    total = g.Count()
                })
                .OrderByDescending(g => g.total)
                .ToListAsync();

            return Ok(resultado);
        }

        [HttpGet("ofertas")]
        public async Task<IActionResult> PorOferta(
            [FromQuery] int pagina = 1,
            [FromQuery] int tamano = 20)
        {
            if (pagina < 1 ||
                tamano < 1 ||
                tamano > 100)
            {
                return BadRequest(new
                {
                    mensaje = "Página o tamaño inválidos."
                });
            }

            var resultado = await _context.Database
                .SqlQueryRaw<EstadisticaOfertaSql>("""
                    SELECT
                        o.id_oferta AS "IdOferta",
                        o.cargo AS "Cargo",
                        e.nombre_comercial AS "Empresa",
                        o.estado AS "Estado",
                        public.fn_total_postulaciones(
                            o.id_oferta
                        ) AS "TotalPostulaciones"
                    FROM public.oferta o
                    JOIN public.empresa e
                        ON e.id_empresa = o.id_empresa
                    """)
                .OrderByDescending(o => o.TotalPostulaciones)
                .ThenBy(o => o.IdOferta)
                .Skip((pagina - 1) * tamano)
                .Take(tamano)
                .ToListAsync();

            return Ok(resultado);
        }
    }
}
