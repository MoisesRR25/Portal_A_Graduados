using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PortalGraduados.Api.Migrations
{
    public partial class VerificacionCorreoRegistro : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                CREATE TABLE public.verificacion_correo_registro (
                    correo varchar(150) PRIMARY KEY,

                    codigo_hash varchar(64),

                    emitido_en timestamptz NOT NULL,

                    vence_en timestamptz NOT NULL,

                    consumido_en timestamptz,

                    id_graduado integer
                        REFERENCES public.graduado(id_graduado)
                        ON DELETE SET NULL,

                    veracidad_aceptada boolean NOT NULL DEFAULT false,

                    CONSTRAINT ck_codigo_correo_consumido
                    CHECK (
                        (consumido_en IS NULL AND codigo_hash IS NOT NULL)
                        OR
                        (consumido_en IS NOT NULL AND codigo_hash IS NULL)
                    )
                );
                """);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TABLE public.verificacion_correo_registro;
                """);
        }
    }
}