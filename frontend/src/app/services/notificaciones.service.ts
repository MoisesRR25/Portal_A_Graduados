import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './api.config';
import { Notificacion, NotificacionesNoLeidas } from '../models/notificacion.model';

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private http = inject(HttpClient);
  private url = `${API_URL}/notificaciones`;

  listar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<Notificacion[]>(this.url, { params, observe: 'response' });
  }

  noLeidas() {
    return this.http.get<NotificacionesNoLeidas>(`${this.url}/no-leidas`);
  }

  marcarLeida(idNotificacion: number) {
    return this.http.put(`${this.url}/${idNotificacion}/leer`, {});
  }

  marcarTodasLeidas() {
    return this.http.put(`${this.url}/leer-todas`, {});
  }
}