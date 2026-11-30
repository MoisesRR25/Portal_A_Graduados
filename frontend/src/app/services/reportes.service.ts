import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { API_URL } from './api.config';
import { AuthService } from './auth.service';
import { CrearReporteDto, Reporte } from '../models/reporte.model';

export interface FiltrosReportesApi {
  pagina?: number;
  tamano?: number;
  [clave: string]: string | number | boolean | undefined | null;
}

@Injectable({ providedIn: 'root' })
export class ReportesService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly url = `${API_URL}/reportes`;

  private obtenerRolNormalizado(): string {
    const sesionRaw = this.authService.sesion() as unknown as Record<string, unknown> | null;
    if (!sesionRaw) return '';
    const usuarioRaw = (sesionRaw['usuario'] ?? sesionRaw) as Record<string, unknown>;
    const rol = typeof usuarioRaw['rol'] === 'string' ? usuarioRaw['rol'] : '';
    return rol.trim().toLowerCase();
  }

  private esAdministrador(): boolean {
    const rol = this.obtenerRolNormalizado();
    return rol === 'administrador' || rol === 'administrador de la escuela';
  }

  private construirParamsPaginados(filtros: FiltrosReportesApi = {}): HttpParams {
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

  crear(d: CrearReporteDto): Observable<Reporte> {
    if (this.obtenerRolNormalizado() !== 'graduado') {
      return throwError(
        () => new Error('Solo los graduados pueden reportar ofertas.')
      );
    }

    return this.http.post<Reporte>(this.url, d);
  }

  listar(filtros: FiltrosReportesApi = {}): Observable<HttpResponse<Reporte[]>> {
    if (!this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: solo el administrador puede consultar reportes.')
      );
    }
    const params = this.construirParamsPaginados(filtros);
    return this.http.get<Reporte[]>(this.url, { params, observe: 'response' });
  }
}