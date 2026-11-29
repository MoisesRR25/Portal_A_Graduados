export interface CrearReporteDto {
  idOferta: number;
  motivo: string; // 10-1000 caracteres
}

export interface Reporte {
  idReporte: number;
  idOferta: number;
  idGraduado?: number;
  cargo?: string;
  nombreEmpresa?: string;
  nombreGraduado?: string;
  motivo: string;
  fechaReporte: string;
  resuelto?: boolean;
  estado?: string;
}