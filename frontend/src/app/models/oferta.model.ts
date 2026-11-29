export type EstadoOferta = 'En revision' | 'Aprobada' | 'Publicada' | 'Rechazada' | 'Cerrada';
export type ModalidadApi = 'Presencial' | 'Remoto' | 'Hibrido';

export interface Habilidad {
  idHabilidad: number;
  nombreHabilidad: string;
  categoria: string;
}

export interface OfertaEdicion {
  cargo: string;
  area: string;
  ubicacion: string;
  descripcionCorta: string;
  descripcion: string;
  requisitos: string;
  rangoSalarial: string | null;
  modalidad: ModalidadApi;
  clasificacionOportunidad: string;
  fechaCierre: string;
}

export interface Oferta extends OfertaEdicion {
  idOferta: number;
  idEmpresa: number;
  nombreEmpresa: string;
  fechaPublicacion: string;
  estado: EstadoOferta;
}

export interface OfertaDetalle {
  oferta: Oferta;
  habilidades: Habilidad[];
}