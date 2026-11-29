import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { Graduado } from '../../models/graduado.model';
import { Oferta } from '../../models/oferta.model';
import { EstadoPostulacion, Postulacion } from '../../models/postulacion.model';
import { AuthService } from '../../services/auth.service';
import { CvService } from '../../services/cv.service';
import { GraduadosService } from '../../services/graduados.service';
import { FiltrosPostulacionesApi, PostulacionesService } from '../../services/postulaciones.service';
import { OfertasService } from '../../services/ofertas.service';

type FiltroPostulaciones = 'todas' | 'activas' | 'finalizadas';

export interface PostulacionVista extends Postulacion {
  puesto: string;
  empresa: string;
  iniciales: string;
  color: string;
  modalidad: string;
  ubicacion: string;
}

@Component({
  selector: 'app-mis-postulaciones',
  imports: [RouterLink, FormsModule],
  templateUrl: './mis-postulaciones.html',
  styleUrl: './mis-postulaciones.css'
})
export class MisPostulaciones implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly graduadosService = inject(GraduadosService);
  private readonly postulacionesService = inject(PostulacionesService);
  private readonly ofertasService = inject(OfertasService);
  private readonly cvService = inject(CvService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  idGraduado = 0;
  graduado: Graduado | null = null;

  // Navegación y ventanas
  menuAbierto = false;
  notificacionesAbiertas = false;
  seguridadAbierta = false;

  cargando = true;
  descargandoCv = false;
  retirando = false;
  confirmarRetiro = false;

  mensajeAccion = '';
  errorGeneral = '';
  errorModal = '';

  postulacionSeleccionada: PostulacionVista | null = null;

  // Paginación y total en servidor
  pagina = 1;
  tamano = 20;
  totalPostulacionesServidor = 0;
  totalOfertasServidor = 0;

  // Búsqueda y filtros
  busqueda = '';
  filtroSeleccionado: FiltroPostulaciones = 'todas';

  postulaciones: PostulacionVista[] = [];

  private readonly coloresAvatar = ['as', 'ba', 'el', 'tt', 'ha', 'se'];

  ngOnInit(): void {
    const sesion = this.authService.sesion();
    if (!sesion || !sesion.usuario.idGraduado) {
      this.router.navigate(['/login']);
      return;
    }

    this.idGraduado = sesion.usuario.idGraduado;
    this.cargarDatos(this.pagina, this.tamano);
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.totalPostulacionesServidor / this.tamano));
  }

  private obtenerParametrosFiltro(): FiltrosPostulacionesApi {
    const filtros: FiltrosPostulacionesApi = {
      idGraduado: this.idGraduado,
      pagina: this.pagina,
      tamano: this.tamano
    };

    const termino = this.busqueda.trim();
    if (termino) {
      filtros['busqueda'] = termino;
    }

    if (this.filtroSeleccionado === 'activas') {
      filtros['grupo'] = 'activas';
    } else if (this.filtroSeleccionado === 'finalizadas') {
      filtros['grupo'] = 'finalizadas';
    }

    return filtros;
  }

  cargarDatos(pagina = this.pagina, tamano = this.tamano): void {
    this.pagina = pagina;
    this.tamano = tamano;
    this.cargando = true;
    this.errorGeneral = '';

    forkJoin({
      perfil: this.graduadosService
        .obtener(this.idGraduado)
        .pipe(catchError(() => of(null))),
      postulacionesResp: this.postulacionesService.listar(
        this.obtenerParametrosFiltro()
      ),
      ofertasResp: this.ofertasService
        .listar({ pagina: 1, tamano: 100 })
        .pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ perfil, postulacionesResp, ofertasResp }) => {
        if (perfil) {
          this.graduado = perfil.graduado;
        }

        const listaOfertas: Oferta[] = Array.isArray(ofertasResp?.body)
          ? ofertasResp.body
          : [];
        const totalOfertasHeader = Number(ofertasResp?.headers.get('X-Total-Count'));
        this.totalOfertasServidor =
          Number.isFinite(totalOfertasHeader) && totalOfertasHeader >= 0
            ? totalOfertasHeader
            : listaOfertas.length;

        const mapaOfertas = new Map<number, Oferta>();
        for (const oferta of listaOfertas) {
          mapaOfertas.set(oferta.idOferta, oferta);
        }

        const lista = Array.isArray(postulacionesResp?.body)
          ? postulacionesResp.body
          : [];
        const totalPostulacionesHeader = Number(
          postulacionesResp?.headers.get('X-Total-Count')
        );
        this.totalPostulacionesServidor =
          Number.isFinite(totalPostulacionesHeader) && totalPostulacionesHeader >= 0
            ? totalPostulacionesHeader
            : lista.length;

        this.postulaciones = lista.map((p, indice) =>
          this.mapearPostulacionVista(p, mapaOfertas.get(p.idOferta), indice)
        );

        this.cargando = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.cargando = false;
        this.errorGeneral =
          e.error?.mensaje || 'No se pudieron cargar tus postulaciones.';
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

  private mapearPostulacionVista(
    p: Postulacion,
    oferta: Oferta | undefined,
    indice: number
  ): PostulacionVista {
    const empresa = p.nombreEmpresa || oferta?.nombreEmpresa || 'Empresa';
    const puesto = p.cargo || oferta?.cargo || `Oferta #${p.idOferta}`;
    const palabras = empresa.trim().split(/\s+/).filter(Boolean);
    const iniciales =
      palabras.length >= 2
        ? (palabras[0][0] + palabras[1][0]).toUpperCase()
        : (palabras[0]?.slice(0, 2) || 'EM').toUpperCase();

    return {
      ...p,
      puesto,
      empresa,
      iniciales,
      color: this.coloresAvatar[indice % this.coloresAvatar.length],
      modalidad: oferta ? this.formatearModalidad(oferta.modalidad) : 'No especificada',
      ubicacion: oferta?.ubicacion || ''
    };
  }

  get nombreGraduado(): string {
    if (!this.graduado) return 'Graduado';
    const primerNombre = this.graduado.nombres.trim().split(/\s+/)[0] || '';
    const primerApellido = this.graduado.apellidos.trim().split(/\s+/)[0] || '';
    return `${primerNombre} ${primerApellido}`.trim() || 'Graduado';
  }

  // Totales del servidor y conteos de la página cargada
  get totalPostulaciones(): number {
    return this.totalPostulacionesServidor;
  }

  get totalRevision(): number {
    return this.postulaciones.filter(
      p => p.estado === 'Pendiente' || p.estado === 'En revision'
    ).length;
  }

  get totalAceptadas(): number {
    return this.postulaciones.filter(p => p.estado === 'Aceptada').length;
  }

  get totalRechazadas(): number {
    return this.postulaciones.filter(p => p.estado === 'Rechazada').length;
  }

  get totalActivas(): number {
    return this.totalRevision;
  }

  get totalFinalizadas(): number {
    return this.totalAceptadas +
      this.totalRechazadas +
      this.postulaciones.filter(p => p.estado === 'Retirada').length;
  }

  // Normalizar texto
  private normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  formatearModalidad(modalidad: string): string {
    return this.normalizar(modalidad) === 'hibrido' ? 'Híbrido' : modalidad;
  }

  formatearEstado(estado: EstadoPostulacion): string {
    return estado === 'En revision' ? 'En revisión' : estado;
  }

  nombreArchivoCv(ruta: string | null | undefined): string {
    if (!ruta) return 'CV del perfil';
    return ruta.split(/[\\/]/).pop() || 'CV_Graduado.pdf';
  }

  // Búsqueda y orden sobre la página actual
  get postulacionesFiltradas(): PostulacionVista[] {
    const texto = this.normalizar(this.busqueda);

    return this.postulaciones
      .filter(postulacion => {
        const contenido = this.normalizar(
          [
            postulacion.empresa,
            postulacion.puesto,
            postulacion.modalidad,
            this.formatearEstado(postulacion.estado)
          ].join(' ')
        );

        return !texto || contenido.includes(texto);
      })
      .sort(
        (a, b) =>
          Date.parse(b.fechaPostulacion) - Date.parse(a.fechaPostulacion) ||
          b.idPostulacion - a.idPostulacion
      );
  }

  seleccionarFiltro(filtro: FiltroPostulaciones): void {
    this.filtroSeleccionado = filtro;
    this.cargarDatos(1, this.tamano);
  }

  buscarEnServidor(): void {
    this.cargarDatos(1, this.tamano);
  }

  limpiarFiltros(): void {
    this.busqueda = '';
    this.filtroSeleccionado = 'todas';
    this.cargarDatos(1, this.tamano);
  }

  formatearFecha(fecha: string): string {
    if (!fecha) return 'Fecha no disponible';
    const valor = fecha.includes('T') ? fecha : `${fecha}T00:00:00`;
    const fechaConvertida = new Date(valor);

    if (Number.isNaN(fechaConvertida.getTime())) {
      return fecha;
    }

    return fechaConvertida.toLocaleDateString('es-SV', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  obtenerDescripcionEstado(estado: EstadoPostulacion): string {
    switch (estado) {
      case 'Pendiente':
        return 'Tu solicitud fue recibida y está pendiente de revisión por parte de la empresa.';
      case 'En revision':
        return 'La empresa está revisando tu perfil profesional y el currículum enviado.';
      case 'Aceptada':
        return '¡Felicidades! La empresa aceptó tu candidatura para continuar con el proceso.';
      case 'Rechazada':
        return 'Tu candidatura no continuará en este proceso de selección. El registro permanece en tu historial.';
      case 'Retirada':
        return 'Retiraste esta solicitud. El registro se conserva en tu historial.';
      default:
        return 'Estado no disponible.';
    }
  }

  puedeRetirar(postulacion: PostulacionVista): boolean {
    return postulacion.estado === 'Pendiente';
  }

  // Detalle de postulación
  verDetalle(postulacion: PostulacionVista): void {
    this.errorModal = '';
    this.confirmarRetiro = false;
    this.postulacionSeleccionada = postulacion;
    this.cerrarNotificaciones();
    this.cerrarSeguridad();

    // Si la modalidad aún no estaba cargada (por ejemplo, oferta cerrada), consultar detalle
    if (postulacion.modalidad === 'No especificada') {
      this.ofertasService.detalle(postulacion.idOferta).subscribe({
        next: (det) => {
          const modalidad = this.formatearModalidad(det.oferta.modalidad);
          const ubicacion = det.oferta.ubicacion || '';
          this.postulaciones = this.postulaciones.map(item =>
            item.idPostulacion === postulacion.idPostulacion
              ? { ...item, modalidad, ubicacion }
              : item
          );
          if (
            this.postulacionSeleccionada?.idPostulacion ===
            postulacion.idPostulacion
          ) {
            this.postulacionSeleccionada = {
              ...this.postulacionSeleccionada,
              modalidad,
              ubicacion
            };
          }
          this.cdr.markForCheck();
        },
        error: () => {}
      });
    }
  }

  cerrarDetalle(): void {
    this.postulacionSeleccionada = null;
    this.confirmarRetiro = false;
    this.errorModal = '';
  }

  descargarCvPostulacion(postulacion: PostulacionVista): void {
    if (this.descargandoCv) return;
    this.descargandoCv = true;
    this.errorModal = '';

    this.cvService.descargar(postulacion.idPostulacion).subscribe({
      next: (blob) => {
        this.cvService.guardarBlobComoArchivo(
          blob,
          this.nombreArchivoCv(postulacion.cvEnviado)
        );
        this.descargandoCv = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.descargandoCv = false;
        this.errorModal =
          e.error?.mensaje || 'No se pudo descargar el currículum asociado.';
        this.cdr.markForCheck();
      }
    });
  }

  retirarPostulacion(): void {
    if (!this.postulacionSeleccionada || this.retirando) return;

    if (!this.confirmarRetiro) {
      this.confirmarRetiro = true;
      return;
    }

    const objetivo = this.postulacionSeleccionada;
    this.retirando = true;
    this.errorModal = '';

    this.postulacionesService.retirar(objetivo.idPostulacion).subscribe({
      next: () => {
        this.postulaciones = this.postulaciones.map(p =>
          p.idPostulacion === objetivo.idPostulacion
            ? { ...p, estado: 'Retirada' }
            : p
        );
        this.retirando = false;
        this.mensajeAccion = `Retiraste tu postulación a «${objetivo.puesto}» en ${objetivo.empresa}. Se conservó en tu historial.`;
        this.cerrarDetalle();
        this.cargarDatos(1, this.tamano);
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.retirando = false;
        this.errorModal =
          e.error?.mensaje || 'No se pudo retirar la postulación.';
        this.cdr.markForCheck();
      }
    });
  }

  cerrarSesion(): void {
    this.cerrarMenu();
    this.authService.cerrarSesion();
    this.router.navigate(['/login']);
  }

  alternarMenu(): void {
    this.menuAbierto = !this.menuAbierto;
    this.notificacionesAbiertas = false;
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

  abrirSeguridad(): void {
    this.seguridadAbierta = true;
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarDetalle();
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarDetalle();
    this.cerrarSeguridad();
  }
}