export type EstadoPostulacion = 'Pendiente' | 'En revision' | 'Aceptada' | 'Rechazada' | 'Retirada';

export interface CrearPostulacionDto {
  idGraduado: number;
  idOferta: number;
  cvEnviado?: string | null;
}

export interface Postulacion {
  idPostulacion: number;
  idOferta: number;
  idGraduado: number;
  cargo?: string;
  cargoOferta?: string;
  nombreEmpresa?: string;
  nombreGraduado?: string;
  fechaPostulacion: string;
  estado: EstadoPostulacion;
  cvEnviado?: string | null;
}

export interface ContactoPostulante {
  idPostulacion: number;
  idGraduado: number;
  nombres?: string;
  apellidos?: string;
  correo: string;
  telefono?: string;
  portafolioEnlace?: string | null;
}