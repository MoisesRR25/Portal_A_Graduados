import { Habilidad } from './oferta.model';

export interface RegistroGraduadoDto {
  codigoCorreo: string;
  declaracionVeracidad: boolean;
  nombres: string;
  apellidos: string;
  correo: string;
  contrasena: string;
  telefono: string;
  anioGraduacion: number;
  estadoAcademico: string;
  estadoLaboral: string;
  areaTrabajo: string;
  ubicacion: string;
  consentimiento: boolean;
  portafolioEnlace?: string | null;
}

export interface GraduadoPerfilActualizar {
  nombres: string;
  apellidos: string;
  telefono: string;
  anioGraduacion: number;
  estadoAcademico: string;
  estadoLaboral: string;
  areaTrabajo: string;
  ubicacion: string;
  portafolioEnlace?: string | null;
}

export interface Graduado extends GraduadoPerfilActualizar {
  idGraduado: number;
  idUsuario: number;
  correo: string;
  carnet?: string | null;
  verificado: boolean;
  consentimiento: boolean;
  cvAdjunto?: string | null;
  fechaUltimaActualizacion?: string;
}

export interface GraduadoDetalle {
  graduado: Graduado;
  habilidades: Habilidad[];
}

export interface ExperienciaDto {
  empresa: string;
  cargo: string;
  descripcion: string;
  fechaInicio: string; // YYYY-MM-DD
  fechaFin?: string | null; // YYYY-MM-DD opcional
}

export interface Experiencia extends ExperienciaDto {
  idExperiencia: number;
  idGraduado: number;
}

export interface ProyectoDto {
  nombreProyecto: string;
  descripcion: string;
  tecnologiasUtilizadas: string;
  urlProyecto?: string | null;
}

export interface Proyecto extends ProyectoDto {
  idProyecto: number;
  idGraduado: number;
}