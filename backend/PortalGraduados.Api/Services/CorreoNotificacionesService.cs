using System.Net.Mail;
using System.Text;
using Microsoft.EntityFrameworkCore;
using PortalGraduados.Api.Data;

namespace PortalGraduados.Api.Services;

public class CorreoNotificacionesService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IConfiguration _config;
    private readonly ILogger<CorreoNotificacionesService> _logger;

    public CorreoNotificacionesService(
        IServiceScopeFactory scopeFactory,
        IConfiguration config,
        ILogger<CorreoNotificacionesService> logger)
    {
        _scopeFactory = scopeFactory;
        _config = config;
        _logger = logger;
    }

    public sealed class CorreoPendiente
    {
        public int IdNotificacion { get; set; }
        public string Correo { get; set; } = "";
        public string Tipo { get; set; } = "";
        public string Mensaje { get; set; } = "";
    }

    protected override async Task ExecuteAsync(
        CancellationToken stoppingToken)
    {
        _logger.LogInformation(
            "Servicio de correos iniciado.");

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await ProcesarCorreos(stoppingToken);
            }
            catch (OperationCanceledException)
                when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "Error procesando correos pendientes.");
            }

            await Task.Delay(
                TimeSpan.FromSeconds(10),
                stoppingToken);
        }
    }

    private async Task ProcesarCorreos(
        CancellationToken token)
    {
        using var scope = _scopeFactory.CreateScope();

        var db = scope.ServiceProvider
            .GetRequiredService<PortalGraduadosDbContext>();

        var pendientes = await db.Database
            .SqlQueryRaw<CorreoPendiente>("""
                SELECT
                    n.id_notificacion AS "IdNotificacion",
                    u.correo AS "Correo",
                    n.tipo AS "Tipo",
                    n.mensaje AS "Mensaje"
                FROM public.notificacion n
                JOIN public.usuario u
                    ON u.id_usuario = n.id_usuario
                WHERE n.estado_correo = 'Pendiente'
                    AND n.correo_intentos < 5
                    AND u.estado_cuenta
                    AND (
                        n.correo_ultimo_intento IS NULL
                        OR n.correo_ultimo_intento <
                            (now() AT TIME ZONE 'UTC')
                            - INTERVAL '1 minute'
                    )
                ORDER BY n.id_notificacion
                LIMIT 20
                """)
            .ToListAsync(token);

        foreach (var correo in pendientes)
        {
            token.ThrowIfCancellationRequested();

            try
            {
                var asunto = correo.Tipo == "Oferta afin"
                    ? "Nueva oportunidad laboral compatible"
                    : "Resultado de revision de oferta";

                using var mensaje = new MailMessage(
                    "portal@portal.example",
                    correo.Correo,
                    asunto,
                    "Portal de Graduados - UES\n\n" +
                    correo.Mensaje +
                    "\n\nConsulta el Portal de Graduados."
                );

                mensaje.SubjectEncoding = Encoding.UTF8;
                mensaje.BodyEncoding = Encoding.UTF8;

                using var smtp = new SmtpClient(
                    _config["Correo:Host"] ?? "mailpit",
                    _config.GetValue<int>("Correo:Puerto", 1025)
                );

                smtp.EnableSsl = false;

                await smtp.SendMailAsync(mensaje, token);

                await db.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE public.notificacion
                    SET estado_correo = 'Enviado',
                        correo_enviado_en =
                            clock_timestamp() AT TIME ZONE 'UTC',
                        correo_ultimo_intento =
                            clock_timestamp() AT TIME ZONE 'UTC',
                        correo_intentos = correo_intentos + 1
                    WHERE id_notificacion =
                        {correo.IdNotificacion}
                    """, token);

                _logger.LogInformation(
                    "Correo de notificacion {Id} enviado.",
                    correo.IdNotificacion);
            }
            catch (OperationCanceledException)
                when (token.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception)
            {
                await db.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE public.notificacion
                    SET correo_intentos = correo_intentos + 1,
                        correo_ultimo_intento =
                            clock_timestamp() AT TIME ZONE 'UTC',
                        estado_correo =
                            CASE
                                WHEN correo_intentos + 1 >= 5
                                    THEN 'Fallido'
                                ELSE 'Pendiente'
                            END
                    WHERE id_notificacion =
                        {correo.IdNotificacion}
                    """, token);

                _logger.LogWarning(
                    "Fallo de correo en notificacion {Id}.",
                    correo.IdNotificacion);
            }
        }
    }
}
