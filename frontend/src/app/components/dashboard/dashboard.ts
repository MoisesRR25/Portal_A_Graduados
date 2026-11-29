import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { Experiencia, Graduado, Proyecto } from '../../models/graduado.model';
import { Notificacion } from '../../models/notificacion.model';
import { Habilidad, Oferta } from '../../models/oferta.model';
import { Postulacion } from '../../models/postulacion.model';
import { AuthService } from '../../services/auth.service';
import { GraduadosService } from '../../services/graduados.service';
import { NotificacionesService } from '../../services/notificaciones.service';
import { OfertasService } from '../../services/ofertas.service';
import { PostulacionesService } from '../../services/postulaciones.service';

export interface OfertaRecomendada extends Oferta {
  iniciales: string;
  color: string;
  habilidades: Habilidad[];
  compatibilidad?: number;
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})
export class Dashboard implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly graduadosService = inject(GraduadosService);
  private readonly postulacionesService = inject(PostulacionesService);
  private readonly ofertasService = inject(OfertasService);
  private readonly notificacionesService = inject(NotificacionesService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  idGraduado = 0;
  graduado: Graduado | null = null;
  experiencias: Experiencia[] = [];
  proyectos: Proyecto[] = [];
  habilidades: Habilidad[] = [];

  postulaciones: Postulacion[] = [];

  resumenPostulaciones = {
    total: 0,
    pendientes: 0,
    enRevision: 0,
    aceptadas: 0,
    rechazadas: 0,
    retiradas: 0,
    activas: 0,
    finalizadas: 0,
    porOferta: [] as { idOferta: number; total: number }[]
  };
  ofertasRecomendadas: OfertaRecomendada[] = [];
  totalOfertasServidor = 0;

  notificaciones: Notificacion[] = [];
  totalNoLeidas = 0;

  cargando = true;
  errorGeneral = '';

  // Menú lateral para teléfonos
  menuAbierto = false;

  // Panel de notificaciones
  notificacionesAbiertas = false;

  // Vista local de acceso y seguridad
  vistaSeguridad = false;

  private readonly coloresAvatar = ['as', 'ba', 'el', 'tt', 'ha', 'se'];

  ngOnInit(): void {
    const sesion = this.authService.sesion();
    if (!sesion || !sesion.usuario.idGraduado) {
      this.router.navigate(['/login']);
      return;
    }

    this.idGraduado = sesion.usuario.idGraduado;
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.cargando = true;
    this.errorGeneral = '';

    forkJoin({
      perfil: this.graduadosService.obtener(this.idGraduado),
      experiencias: this.graduadosService
        .listarExperiencias(this.idGraduado)
        .pipe(catchError(() => of([] as Experiencia[]))),
      proyectos: this.graduadosService
        .listarProyectos(this.idGraduado)
        .pipe(catchError(() => of([] as Proyecto[]))),
      resumenPostulaciones: this.postulacionesService.resumen(),
      postulacionesResp: this.postulacionesService
        .listar({ idGraduado: this.idGraduado })
        .pipe(catchError(() => of(null))),
      ofertasResp: this.ofertasService
        .listar({ pagina: 1, tamano: 20 })
        .pipe(catchError(() => of(null))),

      ofertasAfinesResp: this.ofertasService
        .listar({
          pagina: 1,
          tamano: 100,
          afines: true
        }),
      notificacionesResp: this.notificacionesService
        .listar()
        .pipe(catchError(() => of(null))),
      noLeidasResp: this.notificacionesService
        .noLeidas()
        .pipe(catchError(() => of(null)))
    })
      .pipe(
        switchMap(
          ({
            perfil,
            experiencias,
            proyectos,
            postulacionesResp,
            resumenPostulaciones,
            ofertasResp,
            ofertasAfinesResp,
            notificacionesResp,
            noLeidasResp
          }) => {
            this.graduado = perfil.graduado;
            this.habilidades = perfil.habilidades ?? [];
            this.experiencias = experiencias;
            this.proyectos = proyectos;
            this.postulaciones = postulacionesResp?.body ?? [];
            this.resumenPostulaciones = resumenPostulaciones;

            const listaOfertas: Oferta[] = Array.isArray(ofertasResp?.body)
              ? ofertasResp.body
              : [];
            const headerTotal = Number(ofertasResp?.headers.get('X-Total-Count'));
            this.totalOfertasServidor =
              Number.isFinite(headerTotal) && headerTotal >= 0
                ? headerTotal
                : listaOfertas.length;

            this.notificaciones = notificacionesResp?.body ?? [];
            const noLeidasApi =
              noLeidasResp?.noLeidas ??
              noLeidasResp?.cantidad ??
              noLeidasResp?.total;
            this.totalNoLeidas =
              typeof noLeidasApi === 'number'
                ? noLeidasApi
                : this.notificaciones.filter(n => !n.leida).length;

            const activas: Oferta[] =
              ofertasAfinesResp.body ?? [];

            if (activas.length === 0) {
              return of([] as OfertaRecomendada[]);
            }

            const idsHabilidadesGraduado = new Set(
              this.habilidades.map(h => h.idHabilidad)
            );

            return forkJoin(
              activas.map((oferta: Oferta, indice: number) =>
                this.ofertasService.habilidades(oferta.idOferta).pipe(
                  catchError(() => of([] as Habilidad[])),
                  map(habs =>
                    this.mapearOfertaRecomendada(
                      oferta,
                      habs,
                      idsHabilidadesGraduado,
                      indice
                    )
                  )
                )
              )
            );
          }
        )
      )
      .subscribe({
        next: (recomendadas: OfertaRecomendada[]) => {
          this.ofertasRecomendadas = [...recomendadas]
            .sort(
              (a, b) =>
                (b.compatibilidad ?? -1) - (a.compatibilidad ?? -1) ||
                Date.parse(b.fechaPublicacion) - Date.parse(a.fechaPublicacion) ||
                b.idOferta - a.idOferta
            )
            .slice(0, 3);

          this.cargando = false;
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.cargando = false;
          this.errorGeneral =
            e.error?.mensaje || 'No se pudo cargar el resumen de tu portal.';
          this.cdr.markForCheck();
        }
      });
  }

  private mapearOfertaRecomendada(
    oferta: Oferta,
    habilidades: Habilidad[],
    idsHabilidadesGraduado: Set<number>,
    indice: number
  ): OfertaRecomendada {
    const palabras = oferta.nombreEmpresa.trim().split(/\s+/).filter(Boolean);
    const iniciales =
      palabras.length >= 2
        ? (palabras[0][0] + palabras[1][0]).toUpperCase()
        : (palabras[0]?.slice(0, 2) || 'EM').toUpperCase();

    let compatibilidad: number | undefined = undefined;
    if (habilidades.length > 0 && idsHabilidadesGraduado.size > 0) {
      const coincidencias = habilidades.filter(h =>
        idsHabilidadesGraduado.has(h.idHabilidad)
      ).length;
      compatibilidad = Math.round((coincidencias / habilidades.length) * 100);
    }

    return {
      ...oferta,
      iniciales,
      color: this.coloresAvatar[indice % this.coloresAvatar.length],
      habilidades,
      compatibilidad
    };
  }

  get primerNombre(): string {
    if (!this.graduado) return 'Graduado';
    return this.graduado.nombres.trim().split(/\s+/)[0] || 'Graduado';
  }

  get nombreVisible(): string {
    if (!this.graduado) return 'Graduado';
    const nombre = this.graduado.nombres.trim().split(/\s+/)[0] || '';
    const apellido = this.graduado.apellidos.trim().split(/\s+/)[0] || '';
    return `${nombre} ${apellido}`.trim() || 'Graduado';
  }

  get nombreCompleto(): string {
    if (!this.graduado) return 'Graduado';
    return `${this.graduado.nombres} ${this.graduado.apellidos}`.trim();
  }

  // Checklist y porcentaje del perfil
  get tieneDatosPersonales(): boolean {
    if (!this.graduado) return false;
    return Boolean(
      this.graduado.nombres?.trim() &&
        this.graduado.apellidos?.trim() &&
        this.graduado.telefono?.trim() &&
        this.graduado.ubicacion?.trim()
    );
  }

  get tieneDatosAcademicos(): boolean {
    if (!this.graduado) return false;
    return Boolean(
      this.graduado.estadoAcademico?.trim() &&
        this.graduado.estadoLaboral?.trim() &&
        this.graduado.areaTrabajo?.trim()
    );
  }

  get tieneExperienciaOProyecto(): boolean {
    return this.experiencias.length > 0 || this.proyectos.length > 0;
  }

  get tieneCv(): boolean {
    return Boolean(this.graduado?.cvAdjunto?.trim());
  }

  get porcentajePerfil(): number {
    if (!this.graduado) return 0;

    const campos = [
      this.graduado.nombres,
      this.graduado.apellidos,
      this.graduado.telefono,
      this.graduado.ubicacion,
      this.graduado.estadoAcademico,
      this.graduado.estadoLaboral,
      this.graduado.areaTrabajo,
      this.graduado.portafolioEnlace ?? '',
      this.graduado.cvAdjunto ?? ''
    ];

    const completados = campos.filter(
      v => typeof v === 'string' && v.trim().length > 0
    ).length;

    const extras =
      Number(this.experiencias.length > 0) +
      Number(this.proyectos.length > 0) +
      Number(this.habilidades.length > 0);

    return Math.round(((completados + extras) / (campos.length + 3)) * 100);
  }

  // Métricas de postulaciones
  get totalPostulaciones(): number {
    return this.resumenPostulaciones.total;
  }

  get totalEnRevision(): number {
    return this.resumenPostulaciones.enRevision;
  }

  get totalAceptadas(): number {
    return this.resumenPostulaciones.aceptadas;
  }

  formatearModalidad(modalidad: string): string {
    return modalidad
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase() === 'hibrido'
      ? 'Híbrido'
      : modalidad;
  }

  formatearFecha(fechaIso: string): string {
    if (!fechaIso) return 'Reciente';
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return fechaIso;
    return fecha.toLocaleDateString('es-SV', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  // Notificaciones
  alternarNotificaciones(): void {
    this.notificacionesAbiertas = !this.notificacionesAbiertas;
  }

  cerrarNotificaciones(): void {
    this.notificacionesAbiertas = false;
  }

  seleccionarNotificacion(notificacion: Notificacion): void {
    if (!notificacion.leida) {
      this.notificacionesService
        .marcarLeida(notificacion.idNotificacion)
        .subscribe({
          next: () => {
            this.notificaciones = this.notificaciones.map(n =>
              n.idNotificacion === notificacion.idNotificacion
                ? { ...n, leida: true }
                : n
            );
            this.totalNoLeidas = Math.max(0, this.totalNoLeidas - 1);
            this.cdr.markForCheck();
          },
          error: () => {}
        });
    }

    if (notificacion.enlace && notificacion.enlace.startsWith('/')) {
      this.cerrarNotificaciones();
      this.router.navigateByUrl(notificacion.enlace);
    }
  }

  marcarTodasLeidas(): void {
    if (this.totalNoLeidas === 0) return;

    this.notificacionesService.marcarTodasLeidas().subscribe({
      next: () => {
        this.notificaciones = this.notificaciones.map(n => ({
          ...n,
          leida: true
        }));
        this.totalNoLeidas = 0;
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  // Navegación interna y sesión
  alternarMenu(): void {
    this.menuAbierto = !this.menuAbierto;

    if (this.menuAbierto) {
      this.cerrarNotificaciones();
    }
  }

  cerrarMenu(): void {
    this.menuAbierto = false;
  }

  mostrarSeguridad(): void {
    this.vistaSeguridad = true;
    this.cerrarMenu();
    this.cerrarNotificaciones();
  }

  mostrarResumen(): void {
    this.vistaSeguridad = false;
    this.cerrarMenu();
    this.cerrarNotificaciones();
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
  }
}