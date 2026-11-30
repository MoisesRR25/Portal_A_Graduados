
export interface Notificacion {
  idNotificacion: number;
  tipo?: string;
  mensaje: string;
  fecha: string;
  leida: boolean;

  // Compatibilidad temporal con las vistas existentes
  idUsuario?: number;
  titulo: string;
  fechaCreacion: string;
  enlace?: string | null;
}

export interface NotificacionesNoLeidas {
  cantidad?: number;
  total?: number;
  noLeidas?: number;
}

export function resolverCantidadNoLeidas(
  resp: NotificacionesNoLeidas | null | undefined
): number {
  if (!resp) return 0;

  const valor =
    resp.cantidad ??
    resp.noLeidas ??
    resp.total ??
    0;

  return Number.isFinite(valor) && valor > 0
    ? valor
    : 0;
}
