import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { API_URL } from './api.config';
import { AuthService } from './auth.service';
import { Oferta, OfertaDetalle, OfertaEdicion, Habilidad } from '../models/oferta.model';

export interface FiltrosDisponibles {
  areas: string[];
  ubicaciones: string[];
  modalidades: { valor: string; total: number }[];
  clasificaciones: { valor: string; total: number }[];
}

export interface FiltrosOfertas {
  pagina?: number;
  tamano?: number;
  [clave: string]: string | number | boolean | undefined | null;
}

@Injectable({ providedIn: 'root' })
export class OfertasService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly url = `${API_URL}/ofertas`;
  private readonly urlHabilidades = `${API_URL}/habilidades`;

  private obtenerRolNormalizado(): string {
    const sesionRaw = this.authService.sesion() as unknown as Record<string, unknown> | null;
    const usuarioRaw = (sesionRaw?.['usuario'] ?? sesionRaw) as Record<string, unknown> | null;
    const rol = typeof usuarioRaw?.['rol'] === 'string' ? usuarioRaw['rol'] : '';
    return rol.trim().toLowerCase();
  }

  private esAdministrador(): boolean {
    const rol = this.obtenerRolNormalizado();
    return rol === 'administrador' || rol === 'administrador de la escuela';
  }

  private esEmpresa(): boolean {
    return this.obtenerRolNormalizado() === 'empresa';
  }

  listar(filtros: FiltrosOfertas = {}): Observable<HttpResponse<Oferta[]>> {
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

    return this.http.get<Oferta[]>(this.url, {
      params,
      observe: 'response'
    });
  }

  filtrosDisponibles(): Observable<FiltrosDisponibles> {
    return this.http.get<FiltrosDisponibles>(
      `${this.url}/filtros`
    );
  }

  detalle(id: number): Observable<OfertaDetalle> {
    return this.http.get<OfertaDetalle>(`${this.url}/${id}`);
  }

  crear(d: OfertaEdicion & { idEmpresa: number }): Observable<Oferta> {
    if (!this.esEmpresa() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para crear ofertas.')
      );
    }
    return this.http.post<Oferta>(this.url, d);
  }

  editar(id: number, d: OfertaEdicion): Observable<Oferta> {
    if (!this.esEmpresa() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para editar ofertas.')
      );
    }
    return this.http.put<Oferta>(`${this.url}/${id}`, d);
  }

  cerrar(id: number): Observable<Oferta> {
    if (!this.esEmpresa() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para cerrar ofertas.')
      );
    }
    return this.http.put<Oferta>(`${this.url}/${id}/cierre`, {});
  }

  revisar(id: number, aprobada: boolean, motivo?: string): Observable<Oferta> {
    if (!this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: solo el administrador puede revisar ofertas.')
      );
    }
    return this.http.put<Oferta>(`${this.url}/${id}/revision`, { aprobada, motivo });
  }

  habilidades(id: number): Observable<Habilidad[]> {
    return this.http.get<Habilidad[]>(`${this.url}/${id}/habilidades`);
  }

  asociarHabilidad(idOferta: number, idHabilidad: number): Observable<unknown> {
    if (!this.esEmpresa() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para asociar habilidades.')
      );
    }
    return this.http.put(`${this.url}/${idOferta}/habilidades/${idHabilidad}`, {});
  }

  catalogoHabilidades(
    pagina = 1,
    tamano = 20,
    busqueda = ''
  ): Observable<HttpResponse<Habilidad[]>> {
    let params = new HttpParams()
      .set('pagina', String(pagina))
      .set('tamano', String(tamano));

    if (busqueda.trim() !== '') {
      params = params.set('buscar', busqueda.trim());
    }

    return this.http.get<Habilidad[]>(this.urlHabilidades, {
      params,
      observe: 'response'
    });
  }
}