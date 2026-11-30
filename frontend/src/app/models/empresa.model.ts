export interface RegistroEmpresaDto {
  nombreEmpresa: string;
  correo: string;
  contrasena: string;
  sector?: string;
  telefono?: string;
  ubicacion?: string;
  descripcion?: string;
  sitioWeb?: string | null;
}

export interface Empresa {
  idEmpresa: number;
  idUsuario: number;
  nombreEmpresa: string;
  correo: string;
  sector?: string;
  telefono?: string;
  ubicacion?: string;
  descripcion?: string;
  sitioWeb?: string | null;
  estadoAprobacion: boolean;
  fechaRegistro?: string;
}