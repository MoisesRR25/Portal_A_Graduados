using Microsoft.EntityFrameworkCore;

namespace PortalGraduados.Api.Data
{
    public static class ReportesRevisionDb
    {
        public static IQueryable<int> PorEstado(
            PortalGraduadosDbContext db,
            string estado)
        {
            return db.Database.SqlQuery<int>($"""
                SELECT id_reporte AS "Value"
                FROM public.reporte_oferta
                WHERE estado_revision = {estado}
                """);
        }

        public static IQueryable<int> Pendientes(
            PortalGraduadosDbContext db)
        {
            return PorEstado(db, "Pendiente");
        }
    }
}