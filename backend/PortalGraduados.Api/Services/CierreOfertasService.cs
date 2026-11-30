using Microsoft.EntityFrameworkCore;
using PortalGraduados.Api.Data;

namespace PortalGraduados.Api.Services;

public sealed class CierreOfertasService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<CierreOfertasService> _logger;

    public CierreOfertasService(
        IServiceScopeFactory scopeFactory,
        ILogger<CierreOfertasService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(
        CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(
            TimeSpan.FromMinutes(1));

        bool primeraEjecucion = true;

        try
        {
            do
            {
                try
                {
                    await using var scope =
                        _scopeFactory.CreateAsyncScope();

                    var context = scope.ServiceProvider
                        .GetRequiredService<PortalGraduadosDbContext>();

                    await context.Database.ExecuteSqlRawAsync(
                        "CALL public.sp_cerrar_ofertas_vencidas();",
                        stoppingToken);

                    if (primeraEjecucion)
                    {
                        _logger.LogInformation(
                            "Cierre automatico de ofertas funcionando.");

                        primeraEjecucion = false;
                    }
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
                        "Error al cerrar ofertas vencidas.");
                }

            } while (
                await timer.WaitForNextTickAsync(stoppingToken)
            );
        }
        catch (OperationCanceledException)
            when (stoppingToken.IsCancellationRequested)
        {
            // Finalizacion normal del servicio.
        }
    }
}
