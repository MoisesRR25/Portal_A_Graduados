import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { API_URL } from './api.config';
import { AuthService } from './auth.service';
import {
  ContactoPostulante,
  CrearPostulacionDto,
  EstadoPostulacion,
  Postulacion
} from '../models/postulacion.model';

export interface ResumenPostulaciones {
  total: number;
  pendientes: number;
  enRevision: number;
  aceptadas: number;
  rechazadas: number;
  retiradas: number;
  activas: number;
  finalizadas: number;
  porOferta: { idOferta: number; total: number }[];
}

export interface FiltrosPostulacionesApi {
  pagina?: number;
  tamano?: number;
  [clave: string]: string | number | boolean | undefined | null;
}

@Injectable({ providedIn: 'root' })
export class PostulacionesService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly url = `${API_URL}/postulaciones`;

  private obtenerRolNormalizado(): string {
    const sesionRaw = this.authService.sesion() as unknown as Record<string, unknown> | null;
    const usuarioRaw = (sesionRaw?.['usuario'] ?? sesionRaw) as Record<string, unknown> | null;
    const rol = typeof usuarioRaw?.['rol'] === 'string' ? usuarioRaw['rol'] : '';
    return rol.trim().toLowerCase();
  }

  private esGraduado(): boolean {
    return this.obtenerRolNormalizado() === 'graduado';
  }

  private esEmpresa(): boolean {
    return this.obtenerRolNormalizado() === 'empresa';
  }

  private esAdministrador(): boolean {
    const rol = this.obtenerRolNormalizado();
    return rol === 'administrador' || rol === 'administrador de la escuela';
  }

  listar(filtros: FiltrosPostulacionesApi = {}): Observable<HttpResponse<Postulacion[]>> {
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

    return this.http.get<Postulacion[]>(this.url, {
      params,
      observe: 'response'
    });
  }

  resumen(): Observable<ResumenPostulaciones> {
    return this.http.get<ResumenPostulaciones>(
      `${this.url}/resumen`
    );
  }

  obtener(idPostulacion: number): Observable<Postulacion> {
    return this.http.get<Postulacion>(`${this.url}/${idPostulacion}`);
  }

  crear(d: CrearPostulacionDto): Observable<Postulacion> {
    if (!this.esGraduado() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: solo los graduados pueden postularse a ofertas.')
      );
    }
    return this.http.post<Postulacion>(this.url, d);
  }

  cambiarEstado(
    idPostulacion: number,
    estado: EstadoPostulacion
  ): Observable<Postulacion> {
    if (!this.esEmpresa() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para cambiar el estado de la postulación.')
      );
    }
    return this.http.put<Postulacion>(`${this.url}/${idPostulacion}/estado`, { estado });
  }

  contacto(idPostulacion: number): Observable<ContactoPostulante> {
    if (!this.esEmpresa() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para consultar el contacto del postulante.')
      );
    }
    return this.http.get<ContactoPostulante>(`${this.url}/${idPostulacion}/contacto`);
  }

  retirar(idPostulacion: number): Observable<unknown> {
    if (!this.esGraduado() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para retirar esta postulación.')
      );
    }
    return this.http.delete(`${this.url}/${idPostulacion}`);
  }
}