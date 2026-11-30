using System.Security.Cryptography;
using System.Text;

namespace PortalGraduados.Api.Data
{
    public static class VerificacionCorreoDb
    {
        public static string Hash(string codigo)
        {
            return Convert.ToHexString(
                SHA256.HashData(
                    Encoding.UTF8.GetBytes(
                        codigo.Trim().ToUpperInvariant()
                    )
                )
            );
        }
    }
}