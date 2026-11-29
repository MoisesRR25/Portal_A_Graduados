import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './api.config';
import {
  ContactoPostulante,
  CrearPostulacionDto,
  EstadoPostulacion,
  Postulacion
} from '../models/postulacion.model';

@Injectable({ providedIn: 'root' })
export class PostulacionesService {
  private http = inject(HttpClient);
  private url = `${API_URL}/postulaciones`;

  listar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<Postulacion[]>(this.url, { params, observe: 'response' });
  }

  obtener(idPostulacion: number) {
    return this.http.get<Postulacion>(`${this.url}/${idPostulacion}`);
  }

  crear(d: CrearPostulacionDto) {
    return this.http.post<Postulacion>(this.url, d);
  }

  cambiarEstado(idPostulacion: number, estado: EstadoPostulacion) {
    return this.http.put<Postulacion>(`${this.url}/${idPostulacion}/estado`, { estado });
  }

  contacto(idPostulacion: number) {
    return this.http.get<ContactoPostulante>(`${this.url}/${idPostulacion}/contacto`);
  }

  retirar(idPostulacion: number) {
    return this.http.delete(`${this.url}/${idPostulacion}`);
  }
}