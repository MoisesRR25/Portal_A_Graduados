export interface RegistroCarga {
  fila: number;
  nombre: string;
  correo: string;
  carnet: string;
  anio: string;
  estadoLaboral: string;
}

export interface ResultadoFilaCarga {
  fila?: number;
  nombre?: string;
  correo?: string;
  carnet?: string;
  errores: string[];
  idGraduado: number | null;
  estado: string;
}

export interface CargaRespuesta {
  idCarga: number;
  totalRegistros: number;
  totalCargados: number;
  totalRechazados: number;
  fechaCarga: string;
  resultados: ResultadoFilaCarga[];
}