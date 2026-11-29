export type GrupoEstadistica =
  | 'estado-academico'
  | 'estado-laboral'
  | 'areas'
  | 'anios'
  | 'postulaciones'
  | 'ofertas';

export interface ResumenEstadisticas {
  totalGraduados?: number;
  graduadosVerificados?: number;
  graduadosPendientes?: number;
  totalEmpresas?: number;
  empresasAprobadas?: number;
  empresasPendientes?: number;
  totalOfertas?: number;
  ofertasPublicadas?: number;
  ofertasEnRevision?: number;
  totalPostulaciones?: number;
  [clave: string]: number | undefined;
}

export interface ItemEstadistica {
  etiqueta?: string;
  categoria?: string;
  nombre?: string;
  estado?: string;
  area?: string;
  anio?: string | number;
  total?: number;
  cantidad?: number;
  conteo?: number;
  [clave: string]: string | number | undefined;
}