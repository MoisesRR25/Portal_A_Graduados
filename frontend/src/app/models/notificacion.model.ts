export interface Notificacion {
  idNotificacion: number;
  idUsuario?: number;
  titulo: string;
  mensaje: string;
  tipo?: string;
  leida: boolean;
  fechaCreacion: string;
  enlace?: string | null;
}

export interface NotificacionesNoLeidas {
  cantidad?: number;
  total?: number;
  noLeidas?: number;
}