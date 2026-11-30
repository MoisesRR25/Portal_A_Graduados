
using System.Linq.Expressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PortalGraduados.Api.Data;
using PortalGraduados.Api.DTOs;
using PortalGraduados.Api.Models;

namespace PortalGraduados.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class OfertasController : ControllerBase
    {
        // ==========================================
        // ROLES Y ESTADOS
        // ==========================================

        private const string Administrador =
            "Administrador de la Escuela";

        private const string Empresa = "Empresa";
        private const string Graduado = "Graduado";

        private const string EnRevision = "En revision";
        private const string Aprobada = "Aprobada";
        private const string Rechazada = "Rechazada";
        private const string Publicada = "Publicada";
        private const string Cerrada = "Cerrada";

        private readonly PortalGraduadosDbContext _context;

        public OfertasController(
            PortalGraduadosDbContext context)
        {
            _context = context;
        }

        // ==========================================
        // PROYECCIÓN DE OFERTAS
        // ==========================================

        private static readonly Expression<Func<Oferta, OfertaDto>>
            Proyeccion = o => new OfertaDto
        {
            IdOferta = o.IdOferta,
            IdEmpresa = o.IdEmpresa,
            NombreEmpresa = o.Empresa.NombreComercial,
            Cargo = o.Cargo,
            Area = o.Area,
            Ubicacion = o.Ubicacion,
            DescripcionCorta = o.DescripcionCorta,
            Descripcion = o.Descripcion,
            Requisitos = o.Requisitos,
            RangoSalarial = o.RangoSalarial,
            Modalidad = o.Modalidad,
            ClasificacionOportunidad = o.ClasificacionOportunidad,
            FechaPublicacion = o.FechaPublicacion,
            FechaCierre = o.FechaCierre,
            Estado = o.Estado
        };

        // ==========================================
        // IDENTIFICAR EMPRESA AUTENTICADA
        // ==========================================

        private async Task<int?> ObtenerEmpresaActual()
        {
            if (!User.IsInRole(Empresa))
                return null;

            if (!int.TryParse(
                User.FindFirst("sub")?.Value,
                out int idUsuario))
            {
                return null;
            }

            return await _context.Empresas
                .Where(e =>
                    e.IdUsuario == idUsuario &&
                    e.EstadoAprobacion &&
                    e.Usuario.EstadoCuenta)
                .Select(e => (int?)e.IdEmpresa)
                .FirstOrDefaultAsync();
        }

        // ==========================================
        // COMPROBAR PROPIEDAD DE UNA OFERTA
        // ==========================================

        private async Task<bool> PuedeGestionarOferta(int id)
        {
            var idEmpresa = await ObtenerEmpresaActual();

            if (!idEmpresa.HasValue)
                return false;

            return await _context.Ofertas.AnyAsync(o =>
                o.IdOferta == id &&
                o.IdEmpresa == idEmpresa.Value);
        }

        // ==========================================
        // CONSULTA SEGÚN ROL
        // ==========================================

        private async Task<IQueryable<Oferta>>
            ObtenerOfertasPermitidas()
        {
            var consulta = _context.Ofertas.AsNoTracking();

            if (User.IsInRole(Administrador))
                return consulta;

            if (User.IsInRole(Empresa))
            {
                var idEmpresa = await ObtenerEmpresaActual();

                if (!idEmpresa.HasValue)
                    return consulta.Where(o => false);

                return consulta.Where(o =>
                    o.IdEmpresa == idEmpresa.Value);
            }

            if (User.IsInRole(Graduado))
            {
                var ahora = Ahora();

                return consulta.Where(o =>
                    o.Estado == Publicada &&
                    o.FechaCierre > ahora &&
                    o.Empresa.EstadoAprobacion &&
                    o.Empresa.Usuario.EstadoCuenta);
            }

            return consulta.Where(o => false);
        }

        // ==========================================
        // RF-09: LISTAR Y FILTRAR OFERTAS
        // ==========================================

        [Authorize(Roles = Administrador + ",Empresa,Graduado")]
        [HttpGet]
        public async Task<ActionResult<IEnumerable<OfertaDto>>> Listar(
            [FromQuery] int? idEmpresa,
            [FromQuery] string? estado,
            [FromQuery] string? area,
            [FromQuery] string? modalidad,
            [FromQuery] string? ubicacion,
            [FromQuery] string? habilidad,
            [FromQuery] string? clasificacion,
            [FromQuery] string? busqueda,
            [FromQuery] string? modalidades,
            [FromQuery] string? clasificaciones,
            [FromQuery] string? idsHabilidades,
            [FromQuery] decimal? salarioMinimo,
            [FromQuery] decimal? salarioMaximo,
            [FromQuery] string orden = "recientes",
            [FromQuery] bool vigentes = false,
            [FromQuery] bool afines = false,
            [FromQuery] int pagina = 1,
            [FromQuery] int tamano = 20)
        {
            if (pagina < 1 || tamano < 1 || tamano > 100)
            {
                return BadRequest(new
                {
                    mensaje = "Página o tamaño inválidos."
                });
            }

            var consulta = await ObtenerOfertasPermitidas();

            if (orden != "recientes" &&
                orden != "compatibilidad")
            {
                return BadRequest(new
                {
                    mensaje = "Orden de ofertas invalido."
                });
            }

            if (salarioMinimo < 0 ||
                salarioMaximo < 0 ||
                (salarioMinimo.HasValue &&
                 salarioMaximo.HasValue &&
                 salarioMinimo.Value > salarioMaximo.Value) ||
                (salarioMinimo.HasValue &&
                 decimal.Round(salarioMinimo.Value, 2) != salarioMinimo.Value) ||
                (salarioMaximo.HasValue &&
                 decimal.Round(salarioMaximo.Value, 2) != salarioMaximo.Value))
            {
                return BadRequest(new
                {
                    mensaje = "Rango salarial de busqueda invalido."
                });
            }

            if (!string.IsNullOrWhiteSpace(modalidades))
            {
                var valores = modalidades.Split(
                    ',',
                    StringSplitOptions.TrimEntries |
                    StringSplitOptions.RemoveEmptyEntries
                )
                .Select(m => m == "Híbrido" ? "Hibrido" : m)
                .Distinct()
                .ToArray();

                if (valores.Any(m =>
                    m != "Hibrido" &&
                    m != "Presencial" &&
                    m != "Remoto"))
                {
                    return BadRequest(new
                    {
                        mensaje = "Modalidad invalida."
                    });
                }

                consulta = consulta.Where(o =>
                    valores.Contains(o.Modalidad));
            }

            if (!string.IsNullOrWhiteSpace(clasificaciones))
            {
                var valores = clasificaciones.Split(
                    ',',
                    StringSplitOptions.TrimEntries |
                    StringSplitOptions.RemoveEmptyEntries
                )
                .Select(c => c.ToLowerInvariant()
                    .Replace("é", "e")
                    .Replace("í", "i"))
                .Distinct()
                .ToArray();

                consulta = consulta.Where(o =>
                    valores.Contains(
                        o.ClasificacionOportunidad
                            .Trim()
                            .ToLower()
                            .Replace("é", "e")
                            .Replace("í", "i")));
            }

            if (!string.IsNullOrWhiteSpace(idsHabilidades))
            {
                var valores = idsHabilidades.Split(
                    ',',
                    StringSplitOptions.TrimEntries |
                    StringSplitOptions.RemoveEmptyEntries
                );

                if (valores.Length > 100 ||
                    valores.Any(v =>
                        !int.TryParse(v, out var id) || id <= 0))
                {
                    return BadRequest(new
                    {
                        mensaje = "Filtro de habilidades invalido."
                    });
                }

                foreach (var id in valores.Select(int.Parse).Distinct())
                {
                    var idHabilidad = id;

                    consulta = consulta.Where(o =>
                        _context.OfertaHabilidades.Any(oh =>
                            oh.IdOferta == o.IdOferta &&
                            oh.IdHabilidad == idHabilidad));
                }
            }

            if (salarioMinimo.HasValue || salarioMaximo.HasValue)
            {
                var minimo = salarioMinimo.GetValueOrDefault();
                var maximo = salarioMaximo.GetValueOrDefault();

                var idsSalarios = _context.Database.SqlQuery<int>($$"""
                    SELECT o.id_oferta AS "Value"
                    FROM public.oferta o
                    CROSS JOIN LATERAL regexp_match(
                        o.rango_salarial,
                        '^[[:space:]]*[$]?[[:space:]]*([0-9]+(?:[.,][0-9]{1,2})?)[[:space:]]*-[[:space:]]*[$]?[[:space:]]*([0-9]+(?:[.,][0-9]{1,2})?)[[:space:]]*$'
                    ) AS r(partes)
                    WHERE
                        (NOT {{salarioMinimo.HasValue}}
                         OR replace(r.partes[2], ',', '.')::numeric >= {{minimo}})
                    AND
                        (NOT {{salarioMaximo.HasValue}}
                         OR replace(r.partes[1], ',', '.')::numeric <= {{maximo}})
                    """);

                consulta = consulta.Where(o =>
                    idsSalarios.Contains(o.IdOferta));
            }

            if (afines)
            {
                if (!User.IsInRole(Graduado))
                    return Forbid();

                if (!int.TryParse(
                    User.FindFirst("sub")?.Value,
                    out int idUsuario))
                {
                    return Unauthorized();
                }

                var idGraduado = await _context.Graduados
                    .Where(g =>
                        g.IdUsuario == idUsuario &&
                        g.Verificado &&
                        g.Consentimiento &&
                        g.Usuario.EstadoCuenta)
                    .Select(g => (int?)g.IdGraduado)
                    .FirstOrDefaultAsync();

                if (!idGraduado.HasValue)
                    return Forbid();

                var idsAfines = _context.Database
                    .SqlQuery<int>($"""
                        SELECT id_oferta AS "Value"
                        FROM public.fn_ofertas_afines(
                            {idGraduado.Value}
                        )
                        """);

                consulta = consulta.Where(o =>
                    idsAfines.Contains(o.IdOferta));
            }

            if (idEmpresa.HasValue)
            {
                consulta = consulta.Where(o =>
                    o.IdEmpresa == idEmpresa.Value);
            }

            if (!string.IsNullOrWhiteSpace(estado))
            {
                var valor = estado.Trim();

                consulta = consulta.Where(o =>
                    o.Estado == valor);
            }

            if (!string.IsNullOrWhiteSpace(modalidad))
            {
                var valor = modalidad.Trim();

                consulta = consulta.Where(o =>
                    o.Modalidad == valor);
            }

            if (!string.IsNullOrWhiteSpace(area))
            {
                var valor = area.Trim().ToLower();

                consulta = consulta.Where(o =>
                    o.Area.ToLower() == valor);
            }

            if (!string.IsNullOrWhiteSpace(ubicacion))
            {
                var valor = ubicacion.Trim().ToLower();

                consulta = consulta.Where(o =>
                    o.Ubicacion.ToLower().Contains(valor));
            }

            if (!string.IsNullOrWhiteSpace(clasificacion))
            {
                var valor = clasificacion.Trim().ToLower();

                consulta = consulta.Where(o =>
                    o.ClasificacionOportunidad
                        .ToLower().Contains(valor));
            }

            if (!string.IsNullOrWhiteSpace(habilidad))
            {
                var valor = habilidad.Trim().ToLower();

                consulta = consulta.Where(o =>
                    _context.OfertaHabilidades.Any(oh =>
                        oh.IdOferta == o.IdOferta &&
                        oh.Habilidad.NombreHabilidad
                            .ToLower().Contains(valor)));
            }

            if (!string.IsNullOrWhiteSpace(busqueda))
            {
                var valor = busqueda.Trim().ToLower();

                consulta = consulta.Where(o =>
                    o.Cargo.ToLower().Contains(valor) ||
                    o.Area.ToLower().Contains(valor) ||
                    o.Ubicacion.ToLower().Contains(valor) ||
                    o.DescripcionCorta.ToLower().Contains(valor) ||
                    o.Empresa.NombreComercial
                        .ToLower().Contains(valor) ||
                    o.Modalidad.ToLower().Contains(valor) ||
                    _context.OfertaHabilidades.Any(oh =>
                        oh.IdOferta == o.IdOferta &&
                        oh.Habilidad.NombreHabilidad
                            .ToLower().Contains(valor)));
            }

            if (vigentes)
            {
                var ahora = Ahora();

                consulta = consulta.Where(o =>
                    o.Estado == Publicada &&
                    o.FechaCierre > ahora);
            }

            var total = await consulta.CountAsync();

            Response.Headers["X-Total-Count"] =
                total.ToString();

            var consultaOrdenada = consulta
                .OrderByDescending(o => o.FechaPublicacion)
                .ThenByDescending(o => o.IdOferta);

            if (orden == "compatibilidad")
            {
                if (!User.IsInRole(Graduado))
                    return Forbid();

                if (!int.TryParse(
                    User.FindFirst("sub")?.Value,
                    out int usuarioId))
                {
                    return Unauthorized();
                }

                var perfil = await _context.Graduados
                    .Where(g => g.IdUsuario == usuarioId)
                    .Select(g => new
                    {
                        g.IdGraduado,
                        g.AreaTrabajo
                    })
                    .FirstOrDefaultAsync();

                if (perfil is null)
                    return Forbid();

                var areaPerfil = perfil.AreaTrabajo.Trim().ToLower();

                var habilidadesPerfil = await _context.GraduadoHabilidades
                    .Where(gh => gh.IdGraduado == perfil.IdGraduado)
                    .Select(gh => gh.IdHabilidad)
                    .ToArrayAsync();

                consultaOrdenada = consulta
                    .OrderByDescending(o =>
                        o.Area.Trim().ToLower() == areaPerfil &&
                        _context.OfertaHabilidades.Any(oh =>
                            oh.IdOferta == o.IdOferta &&
                            habilidadesPerfil.Contains(oh.IdHabilidad))
                        ? (double)_context.OfertaHabilidades.Count(oh =>
                            oh.IdOferta == o.IdOferta &&
                            habilidadesPerfil.Contains(oh.IdHabilidad))
                          / _context.OfertaHabilidades.Count(oh =>
                            oh.IdOferta == o.IdOferta)
                        : 0.0)
                    .ThenByDescending(o => o.FechaPublicacion)
                    .ThenByDescending(o => o.IdOferta);
            }

            var lista = await consultaOrdenada
                .Skip((pagina - 1) * tamano)
                .Take(tamano)
                .Select(Proyeccion)
                .ToListAsync();

            return Ok(lista);
        }

        // ==========================================
        // CONSULTAR DETALLE DE OFERTA
        // ==========================================

        [Authorize(Roles = Graduado)]
        [HttpGet("filtros")]
        public async Task<IActionResult> ObtenerFiltros()
        {
            var consulta = await ObtenerOfertasPermitidas();

            var areas = await consulta
                .Select(o => o.Area)
                .Distinct()
                .OrderBy(a => a)
                .ToListAsync();

            var ubicaciones = await consulta
                .Select(o => o.Ubicacion)
                .Distinct()
                .OrderBy(u => u)
                .ToListAsync();

            var modalidades = await consulta
                .GroupBy(o => o.Modalidad)
                .Select(g => new
                {
                    valor = g.Key,
                    total = g.Count()
                })
                .ToListAsync();

            var clasificaciones = await consulta
                .GroupBy(o => o.ClasificacionOportunidad)
                .Select(g => new
                {
                    valor = g.Key,
                    total = g.Count()
                })
                .ToListAsync();

            return Ok(new
            {
                areas,
                ubicaciones,
                modalidades,
                clasificaciones
            });
        }

        [Authorize(Roles = Administrador + ",Empresa,Graduado")]
        [HttpGet("{id:int}")]
        public async Task<ActionResult<OfertaDetalleDto>>
            ObtenerPorId(int id)
        {
            var consulta = await ObtenerOfertasPermitidas();

            var oferta = await consulta
                .Where(o => o.IdOferta == id)
                .Select(Proyeccion)
                .FirstOrDefaultAsync();

            if (oferta is null)
            {
                return NotFound(new
                {
                    mensaje = "Oferta no disponible."
                });
            }

            var habilidades = await ConsultarHabilidades(id);

            return Ok(new OfertaDetalleDto
            {
                Oferta = oferta,
                Habilidades = habilidades
            });
        }

        // ==========================================
        // RF-05: PUBLICAR OFERTA
        // ==========================================

        [Authorize(Roles = Empresa)]
        [HttpPost]
        public async Task<ActionResult<OfertaDto>> Publicar(
            [FromBody] OfertaCrearDto dto)
        {
            var idEmpresa = await ObtenerEmpresaActual();

            if (!idEmpresa.HasValue)
                return Forbid();

            // No confiar en el identificador enviado
            // desde el frontend.

            if (dto.IdEmpresa != idEmpresa.Value)
                return Forbid();

            if (dto.IdHabilidades is null ||
                dto.IdHabilidades.Count < 1 ||
                dto.IdHabilidades.Count > 15 ||
                dto.IdHabilidades.Any(h => h <= 0) ||
                dto.IdHabilidades.Distinct().Count() !=
                    dto.IdHabilidades.Count)
            {
                return BadRequest(new
                {
                    mensaje =
                        "Selecciona entre 1 y 15 habilidades validas, sin duplicados."
                });
            }

            var idsHabilidades = dto.IdHabilidades.ToArray();

            var existentes = await _context.Habilidades
                .CountAsync(h =>
                    idsHabilidades.Contains(h.IdHabilidad));

            if (existentes != idsHabilidades.Length)
            {
                return BadRequest(new
                {
                    mensaje =
                        "Una o mas habilidades no existen en el catalogo."
                });
            }

            var ahora = Ahora();

            var cierre = Normalizar(dto.FechaCierre!.Value);

            if (cierre <= ahora)
            {
                return BadRequest(new
                {
                    mensaje =
                        "La fecha de cierre debe ser futura."
                });
            }

            var sinRango =
                string.IsNullOrWhiteSpace(dto.RangoSalarial);

            // RF-21: la primera oferta y las ofertas
            // sin salario requieren revisión.

            var esPrimera = !await _context.Ofertas.AnyAsync(o =>
                o.IdEmpresa == idEmpresa.Value &&
                (
                    o.Estado == Publicada ||
                    o.Estado == Aprobada ||
                    o.Estado == Cerrada
                ));

            var oferta = new Oferta
            {
                IdEmpresa = idEmpresa.Value,
                FechaPublicacion = ahora,
                Estado = sinRango || esPrimera
                    ? EnRevision
                    : Publicada
            };

            Aplicar(oferta, dto, cierre);

            await using var transaccion =
                await _context.Database.BeginTransactionAsync();

            _context.Ofertas.Add(oferta);

            foreach (var idHabilidad in idsHabilidades)
            {
                _context.OfertaHabilidades.Add(
                    new OfertaHabilidad
                    {
                        Oferta = oferta,
                        IdHabilidad = idHabilidad
                    });
            }

            // EF Core guarda la oferta y sus habilidades
            // en una misma transaccion.

            await _context.SaveChangesAsync();

            await NotificarGraduadosAfinesAsync(oferta);

            await transaccion.CommitAsync();

            var respuesta = await _context.Ofertas
                .AsNoTracking()
                .Where(o => o.IdOferta == oferta.IdOferta)
                .Select(Proyeccion)
                .FirstAsync();

            return CreatedAtAction(
                nameof(ObtenerPorId),
                new { id = oferta.IdOferta },
                respuesta);
        }

        // ==========================================
        // RF-06: MODIFICAR OFERTA PROPIA
        // ==========================================

        [Authorize(Roles = Empresa)]
        [HttpPut("{id:int}")]
        public async Task<ActionResult<OfertaDto>> Actualizar(
            int id,
            [FromBody] OfertaActualizarDto dto)
        {
            if (!await PuedeGestionarOferta(id))
                return Forbid();

            var oferta = await _context.Ofertas.FindAsync(id);

            if (oferta is null)
                return NotFound();

            if (oferta.Estado == Cerrada ||
                oferta.Estado == Rechazada)
            {
                return Conflict(new
                {
                    mensaje =
                        $"No se puede modificar una oferta {oferta.Estado}."
                });
            }

            var cierre =
                Normalizar(dto.FechaCierre!.Value);

            if (cierre <= oferta.FechaPublicacion ||
                cierre <= Ahora())
            {
                return BadRequest(new
                {
                    mensaje = "La fecha de cierre debe ser futura."
                });
            }

            Aplicar(oferta, dto, cierre);

            // Si se elimina el salario de una oferta
            // publicada, vuelve a revisión.

            if (oferta.Estado == Publicada &&
                oferta.RangoSalarial is null)
            {
                oferta.Estado = EnRevision;
            }

            await _context.SaveChangesAsync();

            var respuesta = await _context.Ofertas
                .AsNoTracking()
                .Where(o => o.IdOferta == id)
                .Select(Proyeccion)
                .FirstAsync();

            return Ok(respuesta);
        }

        // ==========================================
        // RF-21: APROBAR O RECHAZAR OFERTA
        // Exclusivo del administrador.
        // ==========================================

        [Authorize(Roles = Administrador)]
        [HttpPut("{id:int}/revision")]
        public async Task<ActionResult<OfertaDto>> Revisar(
            int id,
            [FromBody] RevisionOfertaDto dto)
        {
            if (!int.TryParse(
                User.FindFirst("sub")?.Value,
                out int administrador))
                return Unauthorized();

            await using var transaccion =
                await _context.Database.BeginTransactionAsync();

            // Bloquear la oferta durante la revision.
            await _context.Database.SqlQuery<int>($"""
                SELECT id_oferta AS "Value"
                FROM public.oferta
                WHERE id_oferta = {id}
                FOR UPDATE
                """).ToListAsync();

            var oferta = await _context.Ofertas
                .Include(o => o.Empresa)
                .ThenInclude(e => e.Usuario)
                .FirstOrDefaultAsync(o =>
                    o.IdOferta == id);

            if (oferta is null)
                return NotFound();

            if (oferta.Estado != EnRevision)
            {
                return Conflict(new
                {
                    mensaje =
                        "Solo se pueden revisar ofertas pendientes."
                });
            }

            var ahora = Ahora();

            if (dto.Aprobada!.Value)
            {
                if (oferta.FechaCierre <= ahora)
                {
                    return Conflict(new
                    {
                        mensaje = "La oferta ya venció."
                    });
                }

                if (!oferta.Empresa.EstadoAprobacion ||
                    !oferta.Empresa.Usuario.EstadoCuenta)
                {
                    return Conflict(new
                    {
                        mensaje = "La empresa no está habilitada."
                    });
                }

                oferta.Estado = Publicada;

                _context.Notificaciones.Add(new Notificacion
                {
                    IdUsuario = oferta.Empresa.IdUsuario,
                    Tipo = "Oferta",
                    Mensaje =
                        $"Tu oferta \"{oferta.Cargo}\" fue aprobada y publicada.",
                    Fecha = ahora,
                    Leida = false
                });
            }
            else
            {
                oferta.Estado = Rechazada;

                _context.Notificaciones.Add(new Notificacion
                {
                    IdUsuario = oferta.Empresa.IdUsuario,
                    Tipo = "Oferta",
                    Mensaje =
                        $"Tu oferta \"{oferta.Cargo}\" fue rechazada. " +
                        $"Motivo: {dto.Motivo!.Trim()}",
                    Fecha = ahora,
                    Leida = false
                });
            }

            // Oferta, notificacion e historial se guardan juntos.
            await _context.SaveChangesAsync();

            await HistorialAprobacionesDb.Registrar(
                _context,
                "Oferta",
                id,
                oferta.Cargo,
                oferta.Empresa.NombreComercial,
                dto.Aprobada!.Value,
                dto.Motivo,
                administrador
            );

            var idsReportesPendientes =
                ReportesRevisionDb.Pendientes(_context);

            var reportesPendientes =
                await _context.ReportesOferta
                    .Where(r =>
                        r.IdOferta == id &&
                        idsReportesPendientes.Contains(r.IdReporte))
                    .ToListAsync();

            var reporteAceptado = !dto.Aprobada!.Value;

            var estadoReporte = reporteAceptado
                ? "Aceptado"
                : "Descartado";

            foreach (var reporte in reportesPendientes)
            {
                await _context.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE public.reporte_oferta
                    SET estado_revision = {estadoReporte}
                    WHERE id_reporte = {reporte.IdReporte}
                      AND estado_revision = 'Pendiente'
                    """);

                await HistorialAprobacionesDb.Registrar(
                    _context,
                    "Reporte",
                    reporte.IdReporte,
                    oferta.Cargo,
                    oferta.Empresa.NombreComercial,
                    reporteAceptado,
                    reporteAceptado
                        ? null
                        : "La oferta fue aprobada tras la revision administrativa.",
                    administrador
                );

                _context.Notificaciones.Add(new Notificacion
                {
                    IdUsuario = reporte.IdUsuario,
                    Tipo = "Reporte",
                    Mensaje = reporteAceptado
                        ? $"Tu reporte sobre '{oferta.Cargo}' fue aceptado."
                        : $"Tu reporte sobre '{oferta.Cargo}' fue descartado tras la revision.",
                    Fecha = ahora,
                    Leida = false
                });
            }

            await _context.SaveChangesAsync();

            await NotificarGraduadosAfinesAsync(oferta);

            await transaccion.CommitAsync();

            var respuesta = await _context.Ofertas
                .AsNoTracking()
                .Where(o => o.IdOferta == id)
                .Select(Proyeccion)
                .FirstAsync();

            return Ok(respuesta);
        }

        // ==========================================
        // RF-07: CERRAR OFERTA PROPIA
        // ==========================================

        [Authorize(Roles = Empresa)]
        [HttpPut("{id:int}/cierre")]
        public async Task<ActionResult<OfertaDto>> Cerrar(
            int id)
        {
            if (!await PuedeGestionarOferta(id))
                return Forbid();

            await using var transaccion =
                await _context.Database.BeginTransactionAsync();

            await _context.Database.SqlQuery<int>($"""
                SELECT id_oferta AS "Value"
                FROM public.oferta
                WHERE id_oferta = {id}
                FOR UPDATE
                """).ToListAsync();

            var oferta = await _context.Ofertas.FindAsync(id);

            if (oferta is null)
                return NotFound();

            if (oferta.Estado != Publicada)
            {
                return Conflict(new
                {
                    mensaje =
                        "Solo se puede cerrar una oferta publicada."
                });
            }

            oferta.Estado = Cerrada;

            await _context.SaveChangesAsync();

            await transaccion.CommitAsync();

            var respuesta = await _context.Ofertas
                .AsNoTracking()
                .Where(o => o.IdOferta == id)
                .Select(Proyeccion)
                .FirstAsync();

            return Ok(respuesta);
        }

        // ==========================================
        // ELIMINAR OFERTA PROPIA
        // ==========================================

        [Authorize(Roles = Empresa)]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Eliminar(int id)
        {
            if (!await PuedeGestionarOferta(id))
                return Forbid();

            var oferta = await _context.Ofertas.FindAsync(id);

            if (oferta is null)
                return NotFound();

            if (await _context.Postulaciones.AnyAsync(p =>
                p.IdOferta == id))
            {
                return Conflict(new
                {
                    mensaje =
                        "La oferta tiene postulaciones. Ciérrela en lugar de eliminarla."
                });
            }

            if (await _context.ReportesOferta.AnyAsync(r =>
                r.IdOferta == id))
            {
                return Conflict(new
                {
                    mensaje =
                        "La oferta tiene reportes asociados."
                });
            }

            var habilidades = await _context.OfertaHabilidades
                .Where(oh => oh.IdOferta == id)
                .ToListAsync();

            _context.OfertaHabilidades.RemoveRange(habilidades);

            _context.Ofertas.Remove(oferta);

            await _context.SaveChangesAsync();

            return NoContent();
        }

        // ==========================================
        // CONSULTAR HABILIDADES DE UNA OFERTA
        // ==========================================

        [Authorize(Roles = Administrador + ",Empresa,Graduado")]
        [HttpGet("{id:int}/habilidades")]
        public async Task<ActionResult<IEnumerable<HabilidadDto>>>
            ListarHabilidades(int id)
        {
            var consulta = await ObtenerOfertasPermitidas();

            if (!await consulta.AnyAsync(o =>
                o.IdOferta == id))
            {
                return NotFound();
            }

            return Ok(await ConsultarHabilidades(id));
        }

        // ==========================================
        // ASIGNAR HABILIDAD A OFERTA PROPIA
        // ==========================================

        [Authorize(Roles = Empresa)]
        [HttpPut("{id:int}/habilidades/{idHabilidad:int}")]
        public async Task<IActionResult> AsignarHabilidad(
            int id,
            int idHabilidad)
        {
            if (!await PuedeGestionarOferta(id))
                return Forbid();

            await using var transaccion =
                await _context.Database.BeginTransactionAsync();

            await _context.Database.SqlQuery<int>($"""
                SELECT id_oferta AS "Value"
                FROM public.oferta
                WHERE id_oferta = {id}
                FOR UPDATE
                """).ToListAsync();

            if (!await _context.Ofertas.AnyAsync(o =>
                o.IdOferta == id &&
                o.Estado != Cerrada &&
                o.Estado != Rechazada))
            {
                return Conflict(new
                {
                    mensaje = "La oferta no admite modificaciones."
                });
            }

            if (!await _context.Habilidades.AnyAsync(h =>
                h.IdHabilidad == idHabilidad))
            {
                return NotFound(new
                {
                    mensaje = "No existe la habilidad."
                });
            }

            if (await _context.OfertaHabilidades.AnyAsync(oh =>
                oh.IdOferta == id &&
                oh.IdHabilidad == idHabilidad))
            {
                return NoContent();
            }

            var cantidad = await _context.OfertaHabilidades
                .CountAsync(oh => oh.IdOferta == id);

            if (cantidad >= 15)
            {
                return Conflict(new
                {
                    mensaje = "La oferta admite un maximo de 15 habilidades."
                });
            }

            _context.OfertaHabilidades.Add(
                new OfertaHabilidad
                {
                    IdOferta = id,
                    IdHabilidad = idHabilidad
                });

            await _context.SaveChangesAsync();

            await transaccion.CommitAsync();

            return NoContent();
        }

        // ==========================================
        // QUITAR HABILIDAD DE OFERTA PROPIA
        // ==========================================

        [Authorize(Roles = Empresa)]
        [HttpDelete("{id:int}/habilidades/{idHabilidad:int}")]
        public async Task<IActionResult> QuitarHabilidad(
            int id,
            int idHabilidad)
        {
            if (!await PuedeGestionarOferta(id))
                return Forbid();

            await using var transaccion =
                await _context.Database.BeginTransactionAsync();

            await _context.Database.SqlQuery<int>($"""
                SELECT id_oferta AS "Value"
                FROM public.oferta
                WHERE id_oferta = {id}
                FOR UPDATE
                """).ToListAsync();

            if (!await _context.Ofertas.AnyAsync(o =>
                o.IdOferta == id &&
                o.Estado != Cerrada &&
                o.Estado != Rechazada))
            {
                return Conflict(new
                {
                    mensaje = "La oferta no admite modificaciones."
                });
            }

            var asignacion = await _context.OfertaHabilidades
                .FindAsync(id, idHabilidad);

            if (asignacion is null)
                return NotFound();

            var cantidad = await _context.OfertaHabilidades
                .CountAsync(oh => oh.IdOferta == id);

            if (cantidad <= 1)
            {
                return Conflict(new
                {
                    mensaje = "La oferta debe conservar al menos una habilidad."
                });
            }

            _context.OfertaHabilidades.Remove(asignacion);

            await _context.SaveChangesAsync();

            await transaccion.CommitAsync();

            return NoContent();
        }

        // ==========================================
        // MÉTODOS AUXILIARES
        // ==========================================

        private Task<List<HabilidadDto>> ConsultarHabilidades(
            int idOferta)
        {
            return _context.OfertaHabilidades
                .AsNoTracking()
                .Where(oh => oh.IdOferta == idOferta)
                .OrderBy(oh => oh.Habilidad.NombreHabilidad)
                .Select(oh => new HabilidadDto
                {
                    IdHabilidad = oh.IdHabilidad,
                    NombreHabilidad =
                        oh.Habilidad.NombreHabilidad,
                    Categoria = oh.Habilidad.Categoria
                })
                .ToListAsync();
        }

        private static void Aplicar(
            Oferta oferta,
            OfertaActualizarDto dto,
            DateTime cierre)
        {
            oferta.Cargo = dto.Cargo.Trim();
            oferta.Area = dto.Area.Trim();
            oferta.Ubicacion = dto.Ubicacion.Trim();

            oferta.DescripcionCorta =
                dto.DescripcionCorta.Trim();

            oferta.Descripcion = dto.Descripcion.Trim();
            oferta.Requisitos = dto.Requisitos.Trim();

            oferta.RangoSalarial =
                string.IsNullOrWhiteSpace(dto.RangoSalarial)
                    ? null
                    : dto.RangoSalarial.Trim();

            oferta.Modalidad = dto.Modalidad;

            oferta.ClasificacionOportunidad =
                dto.ClasificacionOportunidad.Trim();

            oferta.FechaCierre = cierre;
        }

        private async Task NotificarGraduadosAfinesAsync(
            Oferta oferta)
        {
            if (oferta.Estado != Publicada)
                return;

            var prefijo = $"[Oferta #{oferta.IdOferta}] ";

            var mensaje = prefijo +
                $"Nueva vacante compatible con tu perfil: " +
                $"{oferta.Cargo}. Consulta la bolsa de trabajo.";

            await _context.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO public.notificacion (
                    id_usuario,
                    tipo,
                    mensaje,
                    fecha,
                    leida
                )
                SELECT DISTINCT
                    g.id_usuario,
                    'Oferta afin',
                    {mensaje},
                    clock_timestamp() AT TIME ZONE 'UTC',
                    false

                FROM public.graduado g

                JOIN public.usuario u
                    ON u.id_usuario = g.id_usuario

                JOIN public.vw_ofertas_vigentes o
                    ON LOWER(TRIM(o.area)) =
                       LOWER(TRIM(g.area_trabajo))

                WHERE o.id_oferta = {oferta.IdOferta}
                    AND g.verificado
                    AND g.consentimiento
                    AND u.estado_cuenta

                    AND EXISTS (
                        SELECT 1
                        FROM public.graduado_habilidad gh

                        JOIN public.oferta_habilidad oh
                            ON oh.id_habilidad = gh.id_habilidad

                        WHERE gh.id_graduado = g.id_graduado
                            AND oh.id_oferta = o.id_oferta
                    )

                    AND NOT EXISTS (
                        SELECT 1
                        FROM public.notificacion n
                        WHERE n.id_usuario = g.id_usuario
                            AND n.tipo = 'Oferta afin'
                            AND starts_with(n.mensaje, {prefijo})
                    )
                """);
        }

        private static DateTime Ahora() =>
            DateTime.SpecifyKind(
                DateTime.UtcNow,
                DateTimeKind.Unspecified);

        private static DateTime Normalizar(DateTime fecha) =>
            fecha.Kind switch
            {
                DateTimeKind.Utc =>
                    DateTime.SpecifyKind(
                        fecha,
                        DateTimeKind.Unspecified),

                DateTimeKind.Local =>
                    DateTime.SpecifyKind(
                        fecha.ToUniversalTime(),
                        DateTimeKind.Unspecified),

                _ => fecha
            };
    }
}
