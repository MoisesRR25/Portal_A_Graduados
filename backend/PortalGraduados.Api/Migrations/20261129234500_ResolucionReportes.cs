using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PortalGraduados.Api.Migrations
{
    public partial class ResolucionReportes : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                ALTER TABLE public.reporte_oferta
                ADD COLUMN estado_revision varchar(20)
                    NOT NULL DEFAULT 'Pendiente';

                ALTER TABLE public.reporte_oferta
                ADD CONSTRAINT ck_reporte_estado_revision
                CHECK (
                    estado_revision IN (
                        'Pendiente',
                        'Aceptado',
                        'Descartado',
                        'ResueltoAnterior'
                    )
                );

                UPDATE public.reporte_oferta r
                SET estado_revision = 'ResueltoAnterior'
                FROM public.oferta o
                WHERE o.id_oferta = r.id_oferta
                  AND o.estado <> 'En revision';

                CREATE INDEX ix_reportes_pendientes
                ON public.reporte_oferta(id_oferta)
                WHERE estado_revision = 'Pendiente';
                """);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP INDEX public.ix_reportes_pendientes;

                ALTER TABLE public.reporte_oferta
                DROP COLUMN estado_revision;
                """);
        }
    }
}