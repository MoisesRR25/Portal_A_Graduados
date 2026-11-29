using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PortalGraduados.Api.Migrations
{
    /// <inheritdoc />
    public partial class AdministradorPrincipal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "es_administrador_principal",
                table: "usuario",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "ix_usuario_admin_principal",
                table: "usuario",
                column: "es_administrador_principal",
                unique: true,
                filter: "es_administrador_principal = true");

            migrationBuilder.AddCheckConstraint(
                name: "ck_admin_principal_activo",
                table: "usuario",
                sql: "NOT es_administrador_principal OR estado_cuenta");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_usuario_admin_principal",
                table: "usuario");

            migrationBuilder.DropCheckConstraint(
                name: "ck_admin_principal_activo",
                table: "usuario");

            migrationBuilder.DropColumn(
                name: "es_administrador_principal",
                table: "usuario");
        }
    }
}
