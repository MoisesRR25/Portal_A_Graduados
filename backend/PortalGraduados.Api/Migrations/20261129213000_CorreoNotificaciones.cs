using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PortalGraduados.Api.Migrations
{
    public partial class CorreoNotificaciones : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                ALTER TABLE public.notificacion
                    ADD COLUMN estado_correo varchar(15)
                        NOT NULL DEFAULT 'NoAplica',
                    ADD COLUMN correo_intentos integer
                        NOT NULL DEFAULT 0,
                    ADD COLUMN correo_enviado_en timestamp,
                    ADD COLUMN correo_ultimo_intento timestamp;

                CREATE INDEX ix_notificacion_correo_pendiente
                ON public.notificacion(id_notificacion)
                WHERE estado_correo = 'Pendiente';

                CREATE FUNCTION public.fn_preparar_correo()
                RETURNS trigger
                LANGUAGE plpgsql
                AS $$
                BEGIN
                    IF NEW.tipo = 'Oferta afin'
                       OR (
                           NEW.tipo = 'Oferta'
                           AND NEW.mensaje LIKE
                               'Tu oferta % fue rechazada.%'
                       )
                    THEN
                        NEW.estado_correo := 'Pendiente';
                    END IF;

                    RETURN NEW;
                END;
                $$;

                CREATE TRIGGER trg_preparar_correo
                BEFORE INSERT ON public.notificacion
                FOR EACH ROW
                EXECUTE FUNCTION public.fn_preparar_correo();
                """);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TRIGGER trg_preparar_correo
                    ON public.notificacion;

                DROP FUNCTION public.fn_preparar_correo();

                DROP INDEX public.ix_notificacion_correo_pendiente;

                ALTER TABLE public.notificacion
                    DROP COLUMN estado_correo,
                    DROP COLUMN correo_intentos,
                    DROP COLUMN correo_enviado_en,
                    DROP COLUMN correo_ultimo_intento;
                """);
        }
    }
}
