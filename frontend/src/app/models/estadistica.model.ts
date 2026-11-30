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

export function resolverValorEstadistica(item: ItemEstadistica | null | undefined): number {
  if (!item) return 0;
  const raw = item.total ?? item.cantidad ?? item.conteo ?? 0;
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(num) ? num : 0;
}

export function resolverEtiquetaEstadistica(item: ItemEstadistica | null | undefined): string {
  if (!item) return 'Sin etiqueta';
  const etiqueta =
    item.etiqueta ??
    item.categoria ??
    item.nombre ??
    item.estado ??
    item.area ??
    (item.anio !== undefined ? String(item.anio) : '');
  return String(etiqueta || 'Sin etiqueta').trim();
}