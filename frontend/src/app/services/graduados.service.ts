import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './api.config';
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

@Injectable({ providedIn: 'root' })
export class GraduadosService {
  private http = inject(HttpClient);
  private url = `${API_URL}/graduados`;

  registrar(d: RegistroGraduadoDto) {
    return this.http.post<Graduado>(this.url, d);
  }

  obtener(idGraduado: number) {
    return this.http.get<GraduadoDetalle>(`${this.url}/${idGraduado}`);
  }

  actualizar(idGraduado: number, d: GraduadoPerfilActualizar) {
    return this.http.put<Graduado>(`${this.url}/${idGraduado}`, d);
  }

  listar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<Graduado[]>(this.url, { params, observe: 'response' });
  }

  buscar(filtros: Record<string, string | number | boolean> = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== '' && v !== null && v !== undefined) {
        params = params.set(k, String(v));
      }
    }
    return this.http.get<Graduado[]>(`${this.url}/buscar`, { params, observe: 'response' });
  }

  verificar(idGraduado: number, verificado: boolean) {
    return this.http.put<Graduado>(`${this.url}/${idGraduado}/verificacion`, { verificado });
  }

  // Experiencias
  listarExperiencias(idGraduado: number) {
    return this.http.get<Experiencia[]>(`${this.url}/${idGraduado}/experiencias`);
  }

  crearExperiencia(idGraduado: number, d: ExperienciaDto) {
    return this.http.post<Experiencia>(`${this.url}/${idGraduado}/experiencias`, d);
  }

  actualizarExperiencia(idGraduado: number, idExperiencia: number, d: ExperienciaDto) {
    return this.http.put<Experiencia>(`${this.url}/${idGraduado}/experiencias/${idExperiencia}`, d);
  }

  eliminarExperiencia(idGraduado: number, idExperiencia: number) {
    return this.http.delete(`${this.url}/${idGraduado}/experiencias/${idExperiencia}`);
  }

  // Proyectos
  listarProyectos(idGraduado: number) {
    return this.http.get<Proyecto[]>(`${this.url}/${idGraduado}/proyectos`);
  }

  crearProyecto(idGraduado: number, d: ProyectoDto) {
    return this.http.post<Proyecto>(`${this.url}/${idGraduado}/proyectos`, d);
  }

  actualizarProyecto(idGraduado: number, idProyecto: number, d: ProyectoDto) {
    return this.http.put<Proyecto>(`${this.url}/${idGraduado}/proyectos/${idProyecto}`, d);
  }

  eliminarProyecto(idGraduado: number, idProyecto: number) {
    return this.http.delete(`${this.url}/${idGraduado}/proyectos/${idProyecto}`);
  }

  // Habilidades del graduado
  asignarHabilidad(idGraduado: number, idHabilidad: number) {
    return this.http.put(`${this.url}/${idGraduado}/habilidades/${idHabilidad}`, {});
  }

  quitarHabilidad(idGraduado: number, idHabilidad: number) {
    return this.http.delete(`${this.url}/${idGraduado}/habilidades/${idHabilidad}`);
  }
}