import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './api.config';
import { CrearReporteDto, Reporte } from '../models/reporte.model';

@Injectable({ providedIn: 'root' })
export class ReportesService {
  private http = inject(HttpClient);
  private url = `${API_URL}/reportes`;

  crear(d: CrearReporteDto) {
    return this.http.post<Reporte>(this.url, d);
  }

  listar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<Reporte[]>(this.url, { params, observe: 'response' });
  }
}