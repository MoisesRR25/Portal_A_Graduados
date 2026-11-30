import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { API_URL } from './api.config';
import { AuthService } from './auth.service';
import {
  RegistroGraduadoDto,
  Graduado,
  GraduadoPerfilActualizar,
  GraduadoDetalle,
  Experiencia,
  ExperienciaDto,
  Proyecto,
  ProyectoDto
} from '../models/graduado.model';

export interface FiltrosGraduadosApi {
  pagina?: number;
  tamano?: number;
  [clave: string]: string | number | boolean | undefined | null;
}

@Injectable({ providedIn: 'root' })
export class GraduadosService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly url = `${API_URL}/graduados`;

  private obtenerSesionUsuario(): Record<string, unknown> | null {
    const sesionRaw = this.authService.sesion() as unknown as Record<string, unknown> | null;
    if (!sesionRaw) return null;
    return (sesionRaw['usuario'] ?? sesionRaw) as Record<string, unknown> | null;
  }

  private obtenerRolNormalizado(): string {
    const usuarioRaw = this.obtenerSesionUsuario();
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

  private puedeEditarPerfil(idGraduado: number): boolean {
    if (this.esAdministrador()) return true;
    if (!this.esGraduado()) return false;

    const usuarioRaw = this.obtenerSesionUsuario();
    const idSesion = Number(usuarioRaw?.['idGraduado']);
    return !Number.isFinite(idSesion) || idSesion <= 0 || idSesion === idGraduado;
  }

  private construirParamsPaginados(filtros: FiltrosGraduadosApi = {}): HttpParams {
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

  registrar(d: RegistroGraduadoDto): Observable<Graduado> {
    return this.http.post<Graduado>(this.url, d);
  }

  obtener(idGraduado: number): Observable<GraduadoDetalle> {
    return this.http.get<GraduadoDetalle>(`${this.url}/${idGraduado}`);
  }

  actualizar(idGraduado: number, d: GraduadoPerfilActualizar): Observable<Graduado> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para actualizar este perfil de graduado.')
      );
    }
    return this.http.put<Graduado>(`${this.url}/${idGraduado}`, d);
  }

  listar(filtros: FiltrosGraduadosApi = {}): Observable<HttpResponse<Graduado[]>> {
    if (!this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: solo el administrador puede listar el padrón completo de graduados.')
      );
    }
    const params = this.construirParamsPaginados(filtros);
    return this.http.get<Graduado[]>(this.url, { params, observe: 'response' });
  }

  buscar(filtros: FiltrosGraduadosApi = {}): Observable<HttpResponse<Graduado[]>> {
    if (!this.esEmpresa() && !this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para buscar perfiles de graduados.')
      );
    }
    const params = this.construirParamsPaginados(filtros);
    return this.http.get<Graduado[]>(`${this.url}/buscar`, { params, observe: 'response' });
  }

  verificar(idGraduado: number, verificado: boolean): Observable<Graduado> {
    if (!this.esAdministrador()) {
      return throwError(
        () => new Error('Acceso denegado: solo el administrador puede verificar graduados.')
      );
    }
    return this.http.put<Graduado>(`${this.url}/${idGraduado}/verificacion`, { verificado });
  }

  // Experiencias
  listarExperiencias(idGraduado: number): Observable<Experiencia[]> {
    return this.http.get<Experiencia[]>(`${this.url}/${idGraduado}/experiencias`);
  }

  crearExperiencia(idGraduado: number, d: ExperienciaDto): Observable<Experiencia> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para agregar experiencias a este perfil.')
      );
    }
    return this.http.post<Experiencia>(`${this.url}/${idGraduado}/experiencias`, d);
  }

  actualizarExperiencia(
    idGraduado: number,
    idExperiencia: number,
    d: ExperienciaDto
  ): Observable<Experiencia> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para editar experiencias de este perfil.')
      );
    }
    return this.http.put<Experiencia>(
      `${this.url}/${idGraduado}/experiencias/${idExperiencia}`,
      d
    );
  }

  eliminarExperiencia(idGraduado: number, idExperiencia: number): Observable<unknown> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para eliminar experiencias de este perfil.')
      );
    }
    return this.http.delete(`${this.url}/${idGraduado}/experiencias/${idExperiencia}`);
  }

  // Proyectos
  listarProyectos(idGraduado: number): Observable<Proyecto[]> {
    return this.http.get<Proyecto[]>(`${this.url}/${idGraduado}/proyectos`);
  }

  crearProyecto(idGraduado: number, d: ProyectoDto): Observable<Proyecto> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para agregar proyectos a este perfil.')
      );
    }
    return this.http.post<Proyecto>(`${this.url}/${idGraduado}/proyectos`, d);
  }

  actualizarProyecto(
    idGraduado: number,
    idProyecto: number,
    d: ProyectoDto
  ): Observable<Proyecto> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para editar proyectos de este perfil.')
      );
    }
    return this.http.put<Proyecto>(
      `${this.url}/${idGraduado}/proyectos/${idProyecto}`,
      d
    );
  }

  eliminarProyecto(idGraduado: number, idProyecto: number): Observable<unknown> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para eliminar proyectos de este perfil.')
      );
    }
    return this.http.delete(`${this.url}/${idGraduado}/proyectos/${idProyecto}`);
  }

  // Habilidades del graduado
  asignarHabilidad(idGraduado: number, idHabilidad: number): Observable<unknown> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para modificar habilidades de este perfil.')
      );
    }
    return this.http.put(`${this.url}/${idGraduado}/habilidades/${idHabilidad}`, {});
  }

  quitarHabilidad(idGraduado: number, idHabilidad: number): Observable<unknown> {
    if (!this.puedeEditarPerfil(idGraduado)) {
      return throwError(
        () => new Error('Acceso denegado: no tienes permisos para modificar habilidades de este perfil.')
      );
    }
    return this.http.delete(`${this.url}/${idGraduado}/habilidades/${idHabilidad}`);
  }
}