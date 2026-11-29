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

export function resolverCantidadNoLeidas(resp: NotificacionesNoLeidas | null | undefined): number {
  if (!resp) return 0;
  const valor = resp.cantidad ?? resp.noLeidas ?? resp.total ?? 0;
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
}