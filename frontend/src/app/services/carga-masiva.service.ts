import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './api.config';
import { CargaRespuesta, RegistroCarga } from '../models/carga-masiva.model';

@Injectable({ providedIn: 'root' })
export class CargaMasivaService {
  private http = inject(HttpClient);
  private url = `${API_URL}/carga-masiva`;

  importar(registros: RegistroCarga[]) {
    return this.http.post<CargaRespuesta>(this.url, { registros });
  }

  listar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<CargaRespuesta[]>(this.url, { params, observe: 'response' });
  }
}