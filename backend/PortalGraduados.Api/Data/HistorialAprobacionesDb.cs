using Microsoft.EntityFrameworkCore;

namespace PortalGraduados.Api.Data
{
    public static class HistorialAprobacionesDb
    {
        public static IQueryable<int> Rechazadas(
            PortalGraduadosDbContext db,
            string tipo)
        {
            return db.Database.SqlQuery<int>($"""
                SELECT id_solicitud AS "Value"
                FROM (
                    SELECT DISTINCT ON (id_solicitud)
                        id_solicitud,
                        estado
                    FROM public.historial_aprobacion
                    WHERE tipo = {tipo}
                    ORDER BY id_solicitud, id_historial DESC
                ) AS ultima
                WHERE estado = 'Rechazada'
                """);
        }

        public static Task<int> Registrar(
            PortalGraduadosDbContext db,
            string tipo,
            int id,
            string titulo,
            string dato,
            bool aprobada,
            string? motivo,
            int administrador)
        {
            var estado = aprobada ? "Aprobada" : "Rechazada";

            var motivoFinal = aprobada
                ? ""
                : motivo?.Trim() ?? "";

            return db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO public.historial_aprobacion (
                    tipo,
                    id_solicitud,
                    titulo,
                    dato,
                    estado,
                    motivo_rechazo,
                    id_administrador
                )
                VALUES (
                    {tipo},
                    {id},
                    {titulo},
                    {dato},
                    {estado},
                    {motivoFinal},
                    {administrador}
                )
                """);
        }
    }
}