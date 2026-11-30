using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PortalGraduados.Api.Data;

namespace PortalGraduados.Api.Controllers
{
    [ApiController]
    [Route("api/ofertas/publicas")]
    public class OfertasPublicasController : ControllerBase
    {
        private readonly PortalGraduadosDbContext _context;

        public OfertasPublicasController(
            PortalGraduadosDbContext context)
        {
            _context = context;
        }

        [AllowAnonymous]
        [HttpGet]
        public async Task<IActionResult> Listar(
            [FromQuery] string? busqueda,
            [FromQuery] string? area,
            [FromQuery] string? modalidades,
            [FromQuery] int pagina = 1,
            [FromQuery] int tamano = 20)
        {
            if (pagina < 1 ||
                tamano < 1 ||
                tamano > 50 ||
                pagina > int.MaxValue / tamano)
            {
                return BadRequest(new
                {
                    mensaje = "Pagina o tamano invalidos."
                });
            }

            if (busqueda?.Length > 150 ||
                area?.Length > 100 ||
                modalidades?.Length > 100)
            {
                return BadRequest(new
                {
                    mensaje = "Filtros demasiado largos."
                });
            }

            var ahora = DateTime.SpecifyKind(
                DateTime.UtcNow,
                DateTimeKind.Unspecified);

            var consulta = _context.Ofertas
                .AsNoTracking()
                .Where(o =>
                    o.Estado == "Publicada" &&
                    o.FechaCierre > ahora &&
                    o.Empresa.EstadoAprobacion &&
                    o.Empresa.Usuario.EstadoCuenta);

            var totalGeneral = await consulta.CountAsync();

            var areas = await consulta
                .Select(o => o.Area)
                .Distinct()
                .OrderBy(a => a)
                .ToListAsync();

            if (!string.IsNullOrWhiteSpace(area))
            {
                var valor = area.Trim().ToLower();

                consulta = consulta.Where(o =>
                    o.Area.ToLower() == valor);
            }

            if (!string.IsNullOrWhiteSpace(modalidades))
            {
                var valores = modalidades.Split(
                    ',',
                    StringSplitOptions.TrimEntries |
                    StringSplitOptions.RemoveEmptyEntries)
                    .Distinct()
                    .ToArray();

                if (valores.Any(v =>
                    v != "Presencial" &&
                    v != "Hibrido" &&
                    v != "Remoto"))
                {
                    return BadRequest(new
                    {
                        mensaje = "Modalidad invalida."
                    });
                }

                consulta = consulta.Where(o =>
                    valores.Contains(o.Modalidad));
            }

            if (!string.IsNullOrWhiteSpace(busqueda))
            {
                var valor = busqueda.Trim().ToLower();

                consulta = consulta.Where(o =>
                    o.Cargo.ToLower().Contains(valor) ||
                    o.Empresa.NombreComercial
                        .ToLower().Contains(valor) ||
                    o.Area.ToLower().Contains(valor) ||
                    o.Ubicacion.ToLower().Contains(valor) ||
                    _context.OfertaHabilidades.Any(oh =>
                        oh.IdOferta == o.IdOferta &&
                        oh.Habilidad.NombreHabilidad
                            .ToLower().Contains(valor)));
            }

            var total = await consulta.CountAsync();

            var ofertas = await consulta
                .OrderByDescending(o => o.FechaPublicacion)
                .ThenByDescending(o => o.IdOferta)
                .Skip((pagina - 1) * tamano)
                .Take(tamano)
                .Select(o => new
                {
                    o.IdOferta,
                    Empresa = o.Empresa.NombreComercial,
                    Puesto = o.Cargo,
                    o.Area,
                    o.Ubicacion,
                    o.Modalidad,
                    o.FechaPublicacion
                })
                .ToListAsync();

            var ids = ofertas
                .Select(o => o.IdOferta)
                .ToArray();

            var habilidades = await _context.OfertaHabilidades
                .AsNoTracking()
                .Where(oh => ids.Contains(oh.IdOferta))
                .Select(oh => new
                {
                    oh.IdOferta,
                    Nombre = oh.Habilidad.NombreHabilidad
                })
                .ToListAsync();

            var resultado = ofertas.Select(o => new
            {
                Id = o.IdOferta,
                o.Empresa,
                o.Puesto,
                o.Area,
                o.Ubicacion,
                o.Modalidad,
                o.FechaPublicacion,

                Habilidades = habilidades
                    .Where(h => h.IdOferta == o.IdOferta)
                    .Select(h => h.Nombre)
                    .Distinct()
                    .OrderBy(h => h)
                    .ToArray()
            });

            return Ok(new
            {
                total,
                totalGeneral,
                pagina,
                tamano,
                areas,
                ofertas = resultado
            });
        }
    }
}