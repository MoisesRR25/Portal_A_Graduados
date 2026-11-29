import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from './api.config';
import {
  GrupoEstadistica,
  ItemEstadistica,
  ResumenEstadisticas
} from '../models/estadistica.model';

@Injectable({ providedIn: 'root' })
export class EstadisticasService {
  private http = inject(HttpClient);
  private url = `${API_URL}/estadisticas`;

  resumen() {
    return this.http.get<ResumenEstadisticas>(`${this.url}/resumen`);
  }

  porGrupo(grupo: GrupoEstadistica) {
    return this.http.get<ItemEstadistica[]>(`${this.url}/${grupo}`);
  }
}