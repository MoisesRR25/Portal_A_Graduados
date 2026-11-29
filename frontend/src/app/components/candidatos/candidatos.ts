import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { Oferta } from '../../models/oferta.model';
import {
  ContactoPostulante,
  EstadoPostulacion,
  Postulacion
} from '../../models/postulacion.model';
import { API_URL } from '../../services/api.config';
import { AuthService } from '../../services/auth.service';
import { OfertasService } from '../../services/ofertas.service';
import {
  FiltrosPostulacionesApi,
  PostulacionesService
} from '../../services/postulaciones.service';

type FiltroEstado = 'Todos' | EstadoPostulacion;

export interface CandidatoVista extends Postulacion {
  nombreVisible: string;
  iniciales: string;
  color: 'pink' | 'blue' | 'purple' | 'green';
  tituloOferta: string;
  habilidadesLista: string[];
  contactoDetalle?: ContactoPostulante;
}

interface NotificacionCandidatura {
  id: number;
  idPostulacion: number;
  mensaje: string;
  fecha: string;
  leida: boolean;
}

@Component({
  selector: 'app-candidatos',
  imports: [RouterLink, FormsModule],
  templateUrl: './candidatos.html',
  styleUrl: './candidatos.css'
})
export class Candidatos implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly ofertasService = inject(OfertasService);
  private readonly postulacionesService = inject(PostulacionesService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  idEmpresa = 0;
  correoEmpresa = '';

  menuAbierto = false;
  notificacionesAbiertas = false;
  seguridadAbierta = false;

  cargando = true;
  actualizandoEstado = false;
  cargandoContacto = false;
  descargandoCv = false;
  errorGeneral = '';

  // Paginación y totales en servidor
  pagina = 1;
  tamano = 20;
  totalCandidatosServidor = 0;
  totalOfertasServidor = 0;

  textoBusqueda = '';
  busquedaAplicada = '';

  filtroEstado: FiltroEstado = 'Todos';
  filtroOferta: number | null = null;

  readonly estadosPostulacion: EstadoPostulacion[] = [
    'Pendiente',
    'En revision',
    'Aceptada',
    'Rechazada',
    'Retirada'
  ];

  candidatoSeleccionado: CandidatoVista | null = null;
  tipoDetalle: 'perfil' | 'contacto' | null = null;
  mensajeEstado = '';

  ofertasEmpresa: Oferta[] = [];
  candidatos: CandidatoVista[] = [];
  notificaciones: NotificacionCandidatura[] = [];
  idsNotificacionesLeidas = new Set<number>();

  private readonly coloresAvatar: Array<'pink' | 'blue' | 'purple' | 'green'> = [
    'pink',
    'blue',
    'purple',
    'green'
  ];

  ngOnInit(): void {
    const sesion = this.authService.sesion();
    if (!sesion || !sesion.usuario.idEmpresa) {
      this.router.navigate(['/login']);
      return;
    }

    this.idEmpresa = sesion.usuario.idEmpresa;
    this.correoEmpresa = sesion.usuario.correo;
    this.cargarDatos(this.pagina, this.tamano);
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.totalCandidatosServidor / this.tamano));
  }

  private construirFiltrosPostulacion(
    idOferta?: number,
    pagina = this.pagina,
    tamano = this.tamano
  ): FiltrosPostulacionesApi {
    const filtros: FiltrosPostulacionesApi = {
      pagina,
      tamano
    };

    if (idOferta !== undefined) {
      filtros['idOferta'] = idOferta;
    }

    if (this.filtroEstado !== 'Todos') {
      filtros['estado'] = this.filtroEstado;
    }

    if (this.busquedaAplicada) {
      filtros['busqueda'] = this.busquedaAplicada;
    }

    return filtros;
  }

  cargarDatos(pagina = this.pagina, tamano = this.tamano): void {
    this.pagina = pagina;
    this.tamano = tamano;
    this.cargando = true;
    this.errorGeneral = '';

    this.ofertasService
      .listar({ idEmpresa: this.idEmpresa, pagina: 1, tamano: 100 })
      .subscribe({
        next: (ofertasResp) => {
          const listaOfertas: Oferta[] = Array.isArray(ofertasResp?.body)
            ? ofertasResp.body
            : [];
          const headerTotalOfertas = Number(ofertasResp?.headers.get('X-Total-Count'));
          this.totalOfertasServidor =
            Number.isFinite(headerTotalOfertas) && headerTotalOfertas >= 0
              ? headerTotalOfertas
              : listaOfertas.length;

          this.ofertasEmpresa = listaOfertas.filter(
            (o: Oferta) => o.idEmpresa === this.idEmpresa
          );

          if (this.ofertasEmpresa.length === 0) {
            this.candidatos = [];
            this.totalCandidatosServidor = 0;
            this.notificaciones = [];
            this.cargando = false;
            this.cdr.markForCheck();
            return;
          }

          const ofertasAConsultar =
            this.filtroOferta !== null
              ? this.ofertasEmpresa.filter(o => o.idOferta === this.filtroOferta)
              : this.ofertasEmpresa;

          if (ofertasAConsultar.length === 0) {
            this.candidatos = [];
            this.totalCandidatosServidor = 0;
            this.notificaciones = [];
            this.cargando = false;
            this.cdr.markForCheck();
            return;
          }

          const mapaOfertas = new Map<number, Oferta>(
            this.ofertasEmpresa.map(o => [o.idOferta, o])
          );

          const peticiones = ofertasAConsultar.map(oferta =>
            this.postulacionesService
              .listar(
                this.construirFiltrosPostulacion(oferta.idOferta, pagina, tamano)
              )
              .pipe(catchError(() => of(null)))
          );

          forkJoin(peticiones).subscribe({
            next: (respuestas) => {
              const listaRaw: Postulacion[] = [];
              let sumaHeaders = 0;
              let hayHeaderValido = false;

              for (const resp of respuestas) {
                if (resp?.body) {
                  listaRaw.push(...resp.body);
                }
                const headerCount = Number(resp?.headers.get('X-Total-Count'));
                if (Number.isFinite(headerCount) && headerCount >= 0) {
                  sumaHeaders += headerCount;
                  hayHeaderValido = true;
                }
              }

              const unicas = Array.from(
                new Map(listaRaw.map(p => [p.idPostulacion, p])).values()
              );

              this.totalCandidatosServidor = hayHeaderValido
                ? sumaHeaders
                : unicas.length;

              this.candidatos = unicas.map((post, idx) =>
                this.mapearCandidato(post, mapaOfertas, idx)
              );

              this.notificaciones = this.candidatos
                .filter(c => c.estado === 'Pendiente')
                .slice(0, 8)
                .map(c => ({
                  id: c.idPostulacion,
                  idPostulacion: c.idPostulacion,
                  mensaje: `${c.nombreVisible} se postuló a «${c.tituloOferta}».`,
                  fecha: this.formatearFecha(c.fechaPostulacion),
                  leida: this.idsNotificacionesLeidas.has(c.idPostulacion)
                }));

              this.cargando = false;
              this.cdr.markForCheck();
            },
            error: (e) => {
              this.cargando = false;
              this.errorGeneral =
                e.error?.mensaje || 'No se pudieron cargar las postulaciones.';
              this.cdr.markForCheck();
            }
          });
        },
        error: (e) => {
          this.cargando = false;
          this.errorGeneral =
            e.error?.mensaje || 'No se pudieron cargar las ofertas de la empresa.';
          this.cdr.markForCheck();
        }
      });
  }

  irAPagina(nuevaPagina: number): void {
    if (nuevaPagina < 1 || nuevaPagina > this.totalPaginas || nuevaPagina === this.pagina) {
      return;
    }
    this.cargarDatos(nuevaPagina, this.tamano);
  }

  cambiarTamano(nuevoTamano: number): void {
    if (!Number.isFinite(nuevoTamano) || nuevoTamano <= 0 || nuevoTamano === this.tamano) {
      return;
    }
    this.cargarDatos(1, nuevoTamano);
  }

  private mapearCandidato(
    post: Postulacion,
    mapaOfertas: Map<number, Oferta>,
    indice: number
  ): CandidatoVista {
    const anyPost = post as unknown as Record<string, unknown>;
    const nombreRaw =
      post.nombreGraduado?.trim() ||
      (typeof anyPost['nombreCompleto'] === 'string' && anyPost['nombreCompleto']) ||
      (typeof anyPost['nombre'] === 'string' && anyPost['nombre']) ||
      `Graduado #${post.idGraduado}`;

    const partes = nombreRaw.trim().split(/\s+/).filter(Boolean);
    const iniciales =
      partes.length >= 2
        ? (partes[0][0] + partes[partes.length - 1][0]).toUpperCase()
        : (partes[0]?.slice(0, 2) || 'GR').toUpperCase();

    const habRaw = anyPost['habilidades'];
    const habilidadesLista = Array.isArray(habRaw)
      ? habRaw
          .map(h =>
            typeof h === 'string'
              ? h
              : String((h as Record<string, unknown>)['nombreHabilidad'] ?? '')
          )
          .filter(Boolean)
      : [];

    const oferta = mapaOfertas.get(post.idOferta);

    return {
      ...post,
      nombreVisible: nombreRaw,
      iniciales,
      color: this.coloresAvatar[indice % this.coloresAvatar.length],
      tituloOferta: oferta?.cargo || post.cargo || `Oferta #${post.idOferta}`,
      habilidadesLista
    };
  }

  get nombreEmpresaVisible(): string {
    const base = this.correoEmpresa.split('@')[0] || 'Empresa';
    return base.replace(/[._-]+/g, ' ').trim() || 'Empresa';
  }

  get inicialesEmpresa(): string {
    const partes = this.nombreEmpresaVisible.split(/\s+/).filter(Boolean);
    if (partes.length >= 2) {
      return (partes[0][0] + partes[1][0]).toUpperCase();
    }
    return (partes[0]?.slice(0, 2) || 'EM').toUpperCase();
  }

  formatearEstado(estado: EstadoPostulacion): string {
    switch (estado) {
      case 'Pendiente':
        return 'Pendiente';
      case 'En revision':
        return 'En revisión';
      case 'Aceptada':
        return 'Aceptada';
      case 'Rechazada':
        return 'Rechazada';
      default:
        return estado;
    }
  }

  transicionesPermitidas(estadoActual: EstadoPostulacion): EstadoPostulacion[] {
    switch (estadoActual) {
      case 'Pendiente':
        return ['Pendiente', 'En revision', 'Rechazada'];
      case 'En revision':
        return ['En revision', 'Aceptada', 'Rechazada'];
      case 'Aceptada':
        return ['Aceptada'];
      case 'Rechazada':
        return ['Rechazada'];
      default:
        return [estadoActual];
    }
  }

  formatearFecha(fechaIso: string): string {
    if (!fechaIso) return 'No disponible';
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return fechaIso;
    return fecha.toLocaleDateString('es-SV', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  get totalNotificacionesPendientes(): number {
    return this.notificaciones.filter(n => !n.leida).length;
  }

  get totalPendientes(): number {
    return this.candidatos.filter(c => c.estado === 'Pendiente').length;
  }

  get totalEnRevision(): number {
    return this.candidatos.filter(c => c.estado === 'En revision').length;
  }

  get totalAceptadas(): number {
    return this.candidatos.filter(c => c.estado === 'Aceptada').length;
  }

  get totalRechazadas(): number {
    return this.candidatos.filter(c => c.estado === 'Rechazada').length;
  }

  contarCandidatosOferta(idOferta: number): number {
    return this.candidatos.filter(c => c.idOferta === idOferta).length;
  }

  onCambioFiltroOferta(): void {
    this.cargarDatos(1, this.tamano);
  }

  onCambioFiltroEstado(nuevoEstado: FiltroEstado): void {
    this.filtroEstado = nuevoEstado;
    this.cargarDatos(1, this.tamano);
  }

  buscarCandidatos(): void {
    this.busquedaAplicada = this.textoBusqueda.trim();
    this.cargarDatos(1, this.tamano);
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.busquedaAplicada = '';
    this.filtroEstado = 'Todos';
    this.filtroOferta = null;
    this.cargarDatos(1, this.tamano);
  }

  private normalizarTexto(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  get candidatosFiltrados(): CandidatoVista[] {
    const termino = this.normalizarTexto(this.busquedaAplicada);

    return this.candidatos.filter(candidato => {
      const coincideEstado =
        this.filtroEstado === 'Todos' || candidato.estado === this.filtroEstado;

      const coincideOferta =
        this.filtroOferta === null || candidato.idOferta === this.filtroOferta;

      const contenido = this.normalizarTexto([
        candidato.nombreVisible,
        candidato.tituloOferta,
        candidato.nombreEmpresa || '',
        ...candidato.habilidadesLista
      ].join(' '));

      const coincideBusqueda = !termino || contenido.includes(termino);

      return coincideEstado && coincideOferta && coincideBusqueda;
    });
  }

  abrirPerfil(candidato: CandidatoVista): void {
    this.candidatoSeleccionado = candidato;
    this.tipoDetalle = 'perfil';
    this.mensajeEstado = '';
    this.cerrarNotificaciones();
  }

  abrirContacto(candidato: CandidatoVista): void {
    this.candidatoSeleccionado = candidato;
    this.tipoDetalle = 'contacto';
    this.mensajeEstado = '';
    this.cerrarNotificaciones();
    this.cargandoContacto = true;

    this.postulacionesService
      .contacto(candidato.idPostulacion)
      .pipe(catchError(() => of(null)))
      .subscribe({
        next: (contacto) => {
          this.cargandoContacto = false;
          if (contacto && this.candidatoSeleccionado?.idPostulacion === candidato.idPostulacion) {
            const nombreCompleto =
              `${contacto.nombres ?? ''} ${contacto.apellidos ?? ''}`.trim() ||
              this.candidatoSeleccionado.nombreVisible;

            this.candidatoSeleccionado = {
              ...this.candidatoSeleccionado,
              nombreVisible: nombreCompleto,
              contactoDetalle: contacto
            };

            this.candidatos = this.candidatos.map(c =>
              c.idPostulacion === candidato.idPostulacion
                ? { ...c, nombreVisible: nombreCompleto, contactoDetalle: contacto }
                : c
            );
          }
          this.cdr.markForCheck();
        },
        error: () => {
          this.cargandoContacto = false;
          this.cdr.markForCheck();
        }
      });
  }

  actualizarEstado(candidato: CandidatoVista, nuevoEstado: EstadoPostulacion): void {
    if (this.actualizandoEstado || candidato.estado === nuevoEstado) {
      return;
    }

    const permitidos = this.transicionesPermitidas(candidato.estado);
    if (!permitidos.includes(nuevoEstado)) {
      this.mensajeEstado = `Transición no permitida desde ${this.formatearEstado(candidato.estado)}.`;
      return;
    }

    this.actualizandoEstado = true;
    this.mensajeEstado = '';

    this.postulacionesService
      .cambiarEstado(candidato.idPostulacion, nuevoEstado)
      .subscribe({
        next: (actualizada) => {
          this.actualizandoEstado = false;
          const estadoFinal = actualizada?.estado ?? nuevoEstado;

          this.candidatos = this.candidatos.map(c =>
            c.idPostulacion === candidato.idPostulacion
              ? { ...c, estado: estadoFinal }
              : c
          );

          if (this.candidatoSeleccionado?.idPostulacion === candidato.idPostulacion) {
            this.candidatoSeleccionado = {
              ...this.candidatoSeleccionado,
              estado: estadoFinal
            };
          }

          this.mensajeEstado = `Estado actualizado a «${this.formatearEstado(estadoFinal)}».`;
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.actualizandoEstado = false;
          this.mensajeEstado =
            e.error?.mensaje || 'No se pudo actualizar el estado de la postulación.';
          this.cdr.markForCheck();
        }
      });
  }

  descargarCV(candidato: CandidatoVista): void {
    if (this.descargandoCv) return;
    this.descargandoCv = true;
    this.mensajeEstado = '';

    this.http
      .get(`${API_URL}/cv/postulaciones/${candidato.idPostulacion}`, {
        responseType: 'blob'
      })
      .subscribe({
        next: (blob) => {
          this.descargandoCv = false;
          const url = URL.createObjectURL(blob);
          const enlace = document.createElement('a');
          enlace.href = url;
          enlace.download =
            candidato.cvEnviado || `CV_Postulacion_${candidato.idPostulacion}.pdf`;
          document.body.appendChild(enlace);
          enlace.click();
          enlace.remove();

          setTimeout(() => {
            URL.revokeObjectURL(url);
          }, 1000);

          this.mensajeEstado = 'Currículum descargado correctamente.';
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.descargandoCv = false;
          this.mensajeEstado =
            e.error?.mensaje || 'No se pudo descargar el CV del postulante.';
          this.cdr.markForCheck();
        }
      });
  }

  cerrarDetalle(): void {
    this.candidatoSeleccionado = null;
    this.tipoDetalle = null;
    this.mensajeEstado = '';
  }

  alternarMenu(): void {
    this.menuAbierto = !this.menuAbierto;
    if (this.menuAbierto) {
      this.cerrarNotificaciones();
    }
  }

  cerrarMenu(): void {
    this.menuAbierto = false;
  }

  alternarNotificaciones(): void {
    this.notificacionesAbiertas = !this.notificacionesAbiertas;
  }

  cerrarNotificaciones(): void {
    this.notificacionesAbiertas = false;
  }

  abrirNotificacion(notificacion: NotificacionCandidatura): void {
    notificacion.leida = true;
    this.idsNotificacionesLeidas.add(notificacion.idPostulacion);

    const candidato = this.candidatos.find(
      c => c.idPostulacion === notificacion.idPostulacion
    );
    if (candidato) {
      this.abrirPerfil(candidato);
    }
  }

  marcarTodasComoLeidas(): void {
    for (const n of this.notificaciones) {
      this.idsNotificacionesLeidas.add(n.idPostulacion);
    }
    this.notificaciones = this.notificaciones.map(n => ({ ...n, leida: true }));
  }

  abrirSeguridad(): void {
    this.seguridadAbierta = true;
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarDetalle();
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  cerrarSesion(): void {
    this.cerrarMenu();
    this.authService.cerrarSesion();
    this.router.navigate(['/login']);
  }

  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarSeguridad();
    this.cerrarDetalle();
  }
}