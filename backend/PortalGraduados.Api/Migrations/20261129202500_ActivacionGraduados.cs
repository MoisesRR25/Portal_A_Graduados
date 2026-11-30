using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PortalGraduados.Api.Migrations
{
    public partial class ActivacionGraduados : Migration
    {
        protected override void Up(
            MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                CREATE TABLE public.activacion_graduado (
                    id_graduado integer PRIMARY KEY
                        REFERENCES public.graduado(id_graduado)
                        ON DELETE CASCADE,

                    codigo_hash varchar(64),

                    emitido_por integer NOT NULL
                        REFERENCES public.usuario(id_usuario)
                        ON DELETE RESTRICT,

                    emitido_en timestamp NOT NULL,
                    vence_en timestamp NOT NULL,
                    consumido_en timestamp,

                    veracidad_aceptada boolean
                        NOT NULL DEFAULT false,

                    CONSTRAINT ck_activacion_vencimiento
                        CHECK (vence_en > emitido_en),

                    CONSTRAINT ck_activacion_consumo
                        CHECK (
                            (consumido_en IS NULL
                                AND codigo_hash IS NOT NULL
                                AND NOT veracidad_aceptada)
                            OR
                            (consumido_en IS NOT NULL
                                AND codigo_hash IS NULL
                                AND veracidad_aceptada)
                        )
                );

                REVOKE ALL
                ON public.activacion_graduado
                FROM PUBLIC;
                """);
        }

        protected override void Down(
            MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TABLE public.activacion_graduado;
                """);
        }
    }
}
