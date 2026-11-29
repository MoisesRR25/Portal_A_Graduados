import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './api.config';
import { Oferta, OfertaDetalle, OfertaEdicion, Habilidad } from '../models/oferta.model';

@Injectable({ providedIn: 'root' })
export class OfertasService {
  private http = inject(HttpClient);
  private url = `${API_URL}/ofertas`;

  listar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<Oferta[]>(this.url, { params });
  }

  detalle(id: number) {
    return this.http.get<OfertaDetalle>(`${this.url}/${id}`);
  }

  crear(d: OfertaEdicion & { idEmpresa: number }) {
    return this.http.post<Oferta>(this.url, d);
  }

  editar(id: number, d: OfertaEdicion) {
    return this.http.put<Oferta>(`${this.url}/${id}`, d);
  }

  cerrar(id: number) {
    return this.http.put<Oferta>(`${this.url}/${id}/cierre`, {});
  }

  revisar(id: number, aprobada: boolean, motivo?: string) {
    return this.http.put<Oferta>(`${this.url}/${id}/revision`, { aprobada, motivo });
  }

  habilidades(id: number) {
    return this.http.get<Habilidad[]>(`${this.url}/${id}/habilidades`);
  }

  asociarHabilidad(idOferta: number, idHabilidad: number) {
    return this.http.put(`${this.url}/${idOferta}/habilidades/${idHabilidad}`, {});
  }

  catalogoHabilidades() {
    return this.http.get<Habilidad[]>(`${API_URL}/habilidades`);
  }
}