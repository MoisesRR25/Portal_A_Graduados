export type Rol = 'Administrador de la Escuela' | 'Graduado' | 'Empresa';

export interface UsuarioAuth {
  esAdministradorPrincipal?: boolean;
  idUsuario: number; correo: string; rol: Rol;
  idGraduado: number | null; idEmpresa: number | null;
}

export interface LoginRespuesta {
  token: string; tipoToken: string; expiracion: string;
  usuario: UsuarioAuth;
}