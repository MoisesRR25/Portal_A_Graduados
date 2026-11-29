import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './api.config';
import { Empresa, RegistroEmpresaDto } from '../models/empresa.model';

@Injectable({ providedIn: 'root' })
export class EmpresasService {
  private http = inject(HttpClient);
  private url = `${API_URL}/empresas`;

  listar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<Empresa[]>(this.url, { params });
  }

  obtener(idEmpresa: number) {
    return this.http.get<Empresa>(`${this.url}/${idEmpresa}`);
  }

  crear(d: RegistroEmpresaDto) {
    return this.http.post<Empresa>(this.url, d);
  }

  aprobar(idEmpresa: number, aprobada: boolean) {
    return this.http.put<Empresa>(`${this.url}/${idEmpresa}/aprobacion`, { aprobada });
  }
}