using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PortalGraduados.Api.Data;
using PortalGraduados.Api.Models;

namespace PortalGraduados.Api.Controllers;

[ApiController]
[Route("api/administradores")]
[Authorize(Policy = "AdministradorPrincipal")]
public class AdministradoresController : ControllerBase
{
    private const string RolAdmin =
        "Administrador de la Escuela";

    private readonly PortalGraduadosDbContext _context;
    private readonly IPasswordHasher<Usuario> _hasher;

    public AdministradoresController(
        PortalGraduadosDbContext context,
        IPasswordHasher<Usuario> hasher)
    {
        _context = context;
        _hasher = hasher;
    }

    public sealed class CrearAdministradorDto
    {
        [Required]
        [EmailAddress]
        [StringLength(150)]
        public string Correo { get; set; } = "";

        [Required]
        [StringLength(128, MinimumLength = 12)]
        public string Contrasena { get; set; } = "";
    }

    public sealed class EstadoAdministradorDto
    {
        [Required]
        public bool? Activo { get; set; }
    }

    // LISTAR ADMINISTRADORES

    [HttpGet]
    public async Task<IActionResult> Listar()
    {
        var administradores = await _context.Usuarios
            .AsNoTracking()
            .Where(u => u.Rol.NombreRol == RolAdmin)
            .OrderByDescending(u => u.EsAdministradorPrincipal)
            .ThenBy(u => u.Correo)
            .Select(u => new
            {
                u.IdUsuario,
                u.Correo,
                u.EstadoCuenta,
                u.EsAdministradorPrincipal
            })
            .ToListAsync();

        return Ok(administradores);
    }

    // CREAR ADMINISTRADOR SECUNDARIO

    [HttpPost]
    public async Task<IActionResult> Crear(
        [FromBody] CrearAdministradorDto dto)
    {
        var correo = dto.Correo
            .Trim()
            .ToLowerInvariant();

        if (dto.Contrasena.Trim().Length < 12)
        {
            return BadRequest(new
            {
                mensaje =
                    "La contrasena debe tener al menos 12 caracteres."
            });
        }

        if (await _context.Usuarios.AnyAsync(u =>
            u.Correo == correo))
        {
            return Conflict(new
            {
                mensaje = "El correo ya esta registrado."
            });
        }

        var rol = await _context.Roles.SingleAsync(r =>
            r.NombreRol == RolAdmin);

        var usuario = new Usuario
        {
            IdRol = rol.IdRol,
            Correo = correo,
            EstadoCuenta = true,
            EsAdministradorPrincipal = false
        };

        usuario.ContrasenaHash =
            _hasher.HashPassword(usuario, dto.Contrasena);

        _context.Usuarios.Add(usuario);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException ex)
            when (ex.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation
            })
        {
            return Conflict(new
            {
                mensaje = "El correo ya esta registrado."
            });
        }

        return StatusCode(201, new
        {
            usuario.IdUsuario,
            usuario.Correo,
            usuario.EstadoCuenta,
            usuario.EsAdministradorPrincipal
        });
    }

    // HABILITAR O DESHABILITAR ADMINISTRADORES

    [HttpPut("{id:int}/estado")]
    public async Task<IActionResult> CambiarEstado(
        int id,
        [FromBody] EstadoAdministradorDto dto)
    {
        var usuario = await _context.Usuarios
            .Include(u => u.Rol)
            .FirstOrDefaultAsync(u =>
                u.IdUsuario == id &&
                u.Rol.NombreRol == RolAdmin);

        if (usuario is null)
        {
            return NotFound(new
            {
                mensaje = "El administrador no existe."
            });
        }

        if (usuario.EsAdministradorPrincipal)
        {
            return Conflict(new
            {
                mensaje =
                    "La cuenta principal no puede deshabilitarse."
            });
        }

        usuario.EstadoCuenta = dto.Activo!.Value;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            usuario.IdUsuario,
            usuario.Correo,
            usuario.EstadoCuenta,
            usuario.EsAdministradorPrincipal
        });
    }
}
