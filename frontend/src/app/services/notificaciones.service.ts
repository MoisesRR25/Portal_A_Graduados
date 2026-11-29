import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { API_URL } from './api.config';
import { AuthService } from './auth.service';
import { Notificacion, NotificacionesNoLeidas } from '../models/notificacion.model';

export interface FiltrosNotificacionesApi {
  pagina?: number;
  tamano?: number;
  [clave: string]: string | number | boolean | undefined | null;
}

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly url = `${API_URL}/notificaciones`;

  private tieneSesionActiva(): boolean {
    return Boolean(this.authService.sesion());
  }

  private construirParamsPaginados(filtros: FiltrosNotificacionesApi = {}): HttpParams {
    const pagina = filtros.pagina ?? 1;
    const tamano = filtros.tamano ?? 20;

    let params = new HttpParams()
      .set('pagina', String(pagina))
      .set('tamano', String(tamano));

    for (const [k, v] of Object.entries(filtros)) {
      if (k === 'pagina' || k === 'tamano') {
        continue;
      }
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }

    return params;
  }

  listar(filtros: FiltrosNotificacionesApi = {}): Observable<HttpResponse<Notificacion[]>> {
    if (!this.tieneSesionActiva()) {
      return throwError(
        () => new Error('Acceso denegado: debes iniciar sesión para consultar tus notificaciones.')
      );
    }
    const params = this.construirParamsPaginados(filtros);
    return this.http.get<Notificacion[]>(this.url, { params, observe: 'response' });
  }

  noLeidas(): Observable<NotificacionesNoLeidas> {
    if (!this.tieneSesionActiva()) {
      return throwError(
        () => new Error('Acceso denegado: debes iniciar sesión para consultar notificaciones no leídas.')
      );
    }
    return this.http.get<NotificacionesNoLeidas>(`${this.url}/no-leidas`);
  }

  marcarLeida(idNotificacion: number): Observable<unknown> {
    if (!this.tieneSesionActiva()) {
      return throwError(
        () => new Error('Acceso denegado: debes iniciar sesión para marcar notificaciones como leídas.')
      );
    }
    if (!Number.isFinite(idNotificacion) || idNotificacion <= 0) {
      return throwError(
        () => new Error('Identificador de notificación no válido.')
      );
    }
    return this.http.put(`${this.url}/${idNotificacion}/leer`, {});
  }

  marcarTodasLeidas(): Observable<unknown> {
    if (!this.tieneSesionActiva()) {
      return throwError(
        () => new Error('Acceso denegado: debes iniciar sesión para marcar todas las notificaciones como leídas.')
      );
    }
    return this.http.put(`${this.url}/leer-todas`, {});
  }
}