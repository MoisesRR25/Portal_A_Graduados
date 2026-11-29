import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Notificacion, resolverCantidadNoLeidas } from '../../models/notificacion.model';
import { NotificacionesService } from '../../services/notificaciones.service';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { EstadoOferta, ModalidadApi, Oferta, OfertaEdicion } from '../../models/oferta.model';
import { AuthService } from '../../services/auth.service';
import { FiltrosOfertas, OfertasService } from '../../services/ofertas.service';
import { PostulacionesService } from '../../services/postulaciones.service';

type FiltroOferta =
  | 'Todas'
  | 'Publicada'
  | 'En revision'
  | 'Aprobada'
  | 'Rechazada'
  | 'Cerrada';

type AccionOferta = 'ver' | 'editar' | 'cerrar' | null;

export interface OfertaEmpresaVista extends Oferta {
  postulantesCount: number;
}

@Component({
  selector: 'app-mis-ofertas-empresa',
  imports: [RouterLink, FormsModule],
  templateUrl: './mis-ofertas-empresa.html',
  styleUrl: './mis-ofertas-empresa.css'
})
export class MisOfertasEmpresa implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly ofertasService = inject(OfertasService);
  private readonly postulacionesService = inject(PostulacionesService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly notificacionesService = inject(NotificacionesService);

  notificaciones: Notificacion[] = [];
  totalNoLeidas = 0;
  cargandoNotificaciones = false;
  procesandoNotificacion = false;
  errorNotificaciones = '';

  idEmpresa = 0;
  correoEmpresa = '';

  menuAbierto = false;
  vistaSeguridad = false;
  notificacionesAbiertas = false;
  estadoVerificacionAbierto = false;

  cargando = true;
  cargandoDetalle = false;
  guardandoEdicion = false;
  cerrandoOferta = false;

  pagina = 1;
  tamano = 20;
  totalOfertasServidor = 0;

  filtroActual: FiltroOferta = 'Todas';

  accionActual: AccionOferta = null;
  ofertaSeleccionada: OfertaEmpresaVista | null = null;

  // Campos completos de OfertaEdicion
  cargoEdicion = '';
  areaEdicion = '';
  ubicacionEdicion = '';
  descripcionCortaEdicion = '';
  descripcionEdicion = '';
  requisitosEdicion = '';
  modalidadEdicion: ModalidadApi = 'Presencial';
  clasificacionEdicion = '';
  fechaCierreEdicion = '';

  salarioMinimoEdicion: number | null = null;
  salarioMaximoEdicion: number | null = null;

  mensajeAccion = '';
  errorGeneral = '';
  errorEdicion = '';

  ofertas: OfertaEmpresaVista[] = [];
  totalPostulaciones = 0;

  ngOnInit(): void {
    const sesion = this.authService.sesion();
    if (!sesion || !sesion.usuario.idEmpresa) {
      this.router.navigate(['/login']);
      return;
    }

    this.idEmpresa = sesion.usuario.idEmpresa;
    this.correoEmpresa = sesion.usuario.correo;
    this.cargarOfertas(this.pagina, this.tamano);
    this.cargarNotificaciones();
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.totalOfertasServidor / this.tamano));
  }

  cargarOfertas(pagina = this.pagina, tamano = this.tamano): void {
    this.pagina = pagina;
    this.tamano = tamano;
    this.cargando = true;
    this.errorGeneral = '';

    const filtros: FiltrosOfertas = {
      idEmpresa: this.idEmpresa,
      pagina: this.pagina,
      tamano: this.tamano
    };

    if (this.filtroActual !== 'Todas') {
      filtros['estado'] = this.filtroActual;
    }

    forkJoin({
      ofertasResp: this.ofertasService.listar(filtros),
      postulacionesResp: this.postulacionesService
        .listar()
        .pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ ofertasResp, postulacionesResp }) => {
        const listaBody = Array.isArray(ofertasResp?.body) ? ofertasResp.body : [];
        const propias = listaBody.filter(o => o.idEmpresa === this.idEmpresa);

        const headerTotal = Number(ofertasResp?.headers.get('X-Total-Count'));
        this.totalOfertasServidor =
          Number.isFinite(headerTotal) && headerTotal >= 0 ? headerTotal : propias.length;

        const conteoPorOferta = new Map<number, number>();
        const postulaciones = postulacionesResp?.body ?? [];
        const idsPropias = new Set(propias.map(o => o.idOferta));

        let totalDeEmpresa = 0;
        for (const p of postulaciones) {
          if (idsPropias.has(p.idOferta)) {
            totalDeEmpresa++;
            conteoPorOferta.set(
              p.idOferta,
              (conteoPorOferta.get(p.idOferta) ?? 0) + 1
            );
          }
        }

        this.totalPostulaciones = totalDeEmpresa;
        this.ofertas = propias
          .map(o => ({
            ...o,
            postulantesCount: conteoPorOferta.get(o.idOferta) ?? 0
          }))
          .sort(
            (a, b) =>
              Date.parse(b.fechaPublicacion) - Date.parse(a.fechaPublicacion) ||
              b.idOferta - a.idOferta
          );

        this.cargando = false;
        this.cdr.markForCheck();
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
    this.cargarOfertas(nuevaPagina, this.tamano);
  }

  cambiarTamano(nuevoTamano: number): void {
    if (!Number.isFinite(nuevoTamano) || nuevoTamano <= 0 || nuevoTamano === this.tamano) {
      return;
    }
    this.cargarOfertas(1, nuevoTamano);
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

  get totalOfertas(): number {
    return this.totalOfertasServidor;
  }

  get ofertasPublicadas(): number {
    return this.ofertas.filter(o => o.estado === 'Publicada').length;
  }

  get ofertasEnRevision(): number {
    return this.ofertas.filter(o => o.estado === 'En revision').length;
  }

  get ofertasAprobadas(): number {
    return this.ofertas.filter(o => o.estado === 'Aprobada').length;
  }

  get ofertasRechazadas(): number {
    return this.ofertas.filter(o => o.estado === 'Rechazada').length;
  }

  get ofertasCerradas(): number {
    return this.ofertas.filter(o => o.estado === 'Cerrada').length;
  }

  get ofertasVisibles(): OfertaEmpresaVista[] {
    return this.ofertas;
  }

  cambiarFiltro(filtro: FiltroOferta): void {
    this.filtroActual = filtro;
    this.mensajeAccion = '';
    this.cargarOfertas(1, this.tamano);
  }

  formatearEstado(estado: EstadoOferta): string {
    switch (estado) {
      case 'Publicada':
        return 'Activa / Publicada';
      case 'En revision':
        return 'Pendiente de revisión';
      case 'Aprobada':
        return 'Aprobada';
      case 'Rechazada':
        return 'Rechazada';
      case 'Cerrada':
        return 'Cerrada';
      default:
        return estado;
    }
  }

  formatearModalidad(modalidad: string): string {
    const norm = modalidad
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (norm === 'hibrido') return 'Híbrido';
    if (norm === 'remoto') return 'Remoto';
    return 'Presencial';
  }

  private normalizarModalidadApi(modalidad: string): ModalidadApi {
    const norm = modalidad
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (norm === 'hibrido') return 'Hibrido';
    if (norm === 'remoto') return 'Remoto';
    return 'Presencial';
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

  private fechaIsoParaInput(fechaIso: string): string {
    if (!fechaIso) return '';
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return fechaIso.slice(0, 10);
    const yyyy = fecha.getFullYear();
    const mm = String(fecha.getMonth() + 1).padStart(2, '0');
    const dd = String(fecha.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private finDeDiaLocalIso(fechaInput: string): string {
    const [y, m, d] = fechaInput.split('-').map(Number);
    if (!y || !m || !d) return fechaInput;
    return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
  }

  obtenerRangoSalarial(oferta: OfertaEmpresaVista): string {
    return oferta.rangoSalarial?.trim() || 'No especificado';
  }

  private parsearSalariosDesdeTexto(rango: string | null): {
    min: number | null;
    max: number | null;
  } {
    if (!rango) return { min: null, max: null };
    const nums = rango.match(/\d+(?:[.,]\d+)?/g);
    if (!nums || nums.length === 0) return { min: null, max: null };
    const min = Number(nums[0].replace(',', '.'));
    const max = nums.length >= 2 ? Number(nums[1].replace(',', '.')) : min;
    return {
      min: Number.isFinite(min) ? min : null,
      max: Number.isFinite(max) ? max : null
    };
  }

  get errorRangoSalarial(): string {
    const minimo = this.salarioMinimoEdicion ?? null;
    const maximo = this.salarioMaximoEdicion ?? null;

    if (minimo === null && maximo === null) {
      return '';
    }

    if (minimo === null || maximo === null) {
      return 'Completa ambos salarios o deja ambos campos vacíos.';
    }

    if (
      !Number.isFinite(minimo) ||
      !Number.isFinite(maximo) ||
      minimo < 0.01 ||
      maximo < 0.01
    ) {
      return 'Los salarios deben ser iguales o mayores que $0.01.';
    }

    if (minimo > maximo) {
      return 'El salario mínimo no puede superar al salario máximo.';
    }

    if (
      Math.abs(minimo - Math.round(minimo * 100) / 100) > 0.00000001 ||
      Math.abs(maximo - Math.round(maximo * 100) / 100) > 0.00000001
    ) {
      return 'Los salarios deben tener como máximo dos decimales.';
    }

    return '';
  }

  get requiereRevisionPorSalario(): boolean {
    const minimo = this.salarioMinimoEdicion ?? null;
    const maximo = this.salarioMaximoEdicion ?? null;
    return (
      this.ofertaSeleccionada?.estado === 'Publicada' &&
      minimo === null &&
      maximo === null
    );
  }

  private cargarCamposEdicion(oferta: Oferta): void {
    this.cargoEdicion = oferta.cargo ?? '';
    this.areaEdicion = oferta.area ?? '';
    this.ubicacionEdicion = oferta.ubicacion ?? '';
    this.descripcionCortaEdicion = oferta.descripcionCorta ?? '';
    this.descripcionEdicion = oferta.descripcion ?? '';
    this.requisitosEdicion = oferta.requisitos ?? '';
    this.modalidadEdicion = this.normalizarModalidadApi(oferta.modalidad);
    this.clasificacionEdicion = oferta.clasificacionOportunidad ?? '';
    this.fechaCierreEdicion = this.fechaIsoParaInput(oferta.fechaCierre);

    const parsed = this.parsearSalariosDesdeTexto(oferta.rangoSalarial);
    this.salarioMinimoEdicion = parsed.min;
    this.salarioMaximoEdicion = parsed.max;
  }

  verOferta(oferta: OfertaEmpresaVista): void {
    this.ofertaSeleccionada = oferta;
    this.accionActual = 'ver';
    this.errorEdicion = '';
    this.cargandoDetalle = true;

    this.ofertasService.detalle(oferta.idOferta).subscribe({
      next: (det) => {
        this.cargandoDetalle = false;
        if (this.ofertaSeleccionada?.idOferta === oferta.idOferta) {
          this.ofertaSeleccionada = {
            ...det.oferta,
            postulantesCount: oferta.postulantesCount
          };
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.cargandoDetalle = false;
        this.cdr.markForCheck();
      }
    });
  }

  editarOferta(oferta: OfertaEmpresaVista): void {
    if (oferta.estado === 'Rechazada') return;

    this.ofertaSeleccionada = oferta;
    this.accionActual = 'editar';
    this.errorEdicion = '';
    this.cargarCamposEdicion(oferta);
    this.cargandoDetalle = true;

    this.ofertasService.detalle(oferta.idOferta).subscribe({
      next: (det) => {
        this.cargandoDetalle = false;
        if (
          this.ofertaSeleccionada?.idOferta === oferta.idOferta &&
          this.accionActual === 'editar'
        ) {
          const completa: OfertaEmpresaVista = {
            ...det.oferta,
            postulantesCount: oferta.postulantesCount
          };
          this.ofertaSeleccionada = completa;
          this.cargarCamposEdicion(completa);
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.cargandoDetalle = false;
        this.cdr.markForCheck();
      }
    });
  }

  guardarEdicion(): void {
    if (
      this.accionActual !== 'editar' ||
      !this.ofertaSeleccionada ||
      this.guardandoEdicion
    ) {
      return;
    }

    this.errorEdicion = '';

    const cargo = this.cargoEdicion.trim();
    const area = this.areaEdicion.trim();
    const ubicacion = this.ubicacionEdicion.trim();
    const descripcionCorta = this.descripcionCortaEdicion.trim();
    const descripcion = this.descripcionEdicion.trim();
    const requisitos = this.requisitosEdicion.trim();
    const clasificacion = this.clasificacionEdicion.trim();

    if (cargo.length < 3 || ubicacion.length < 2 || area.length < 2) {
      this.errorEdicion =
        'Completa correctamente el puesto, el área y la ubicación.';
      return;
    }

    if (!descripcionCorta || !descripcion || !requisitos) {
      this.errorEdicion =
        'Completa la descripción corta, la descripción completa y los requisitos.';
      return;
    }

    if (!clasificacion || clasificacion.length > 30) {
      this.errorEdicion =
        'Indica una clasificación válida (máximo 30 caracteres).';
      return;
    }

    if (!this.fechaCierreEdicion) {
      this.errorEdicion = 'Selecciona una fecha de cierre.';
      return;
    }

    if (this.errorRangoSalarial) {
      this.errorEdicion = this.errorRangoSalarial;
      return;
    }

    const minimo = this.salarioMinimoEdicion ?? null;
    const maximo = this.salarioMaximoEdicion ?? null;
    const rangoSalarial =
      minimo !== null && maximo !== null
        ? `$${minimo.toFixed(2)} - $${maximo.toFixed(2)}`
        : null;

    const payload: OfertaEdicion = {
      cargo,
      area,
      ubicacion,
      descripcionCorta,
      descripcion,
      requisitos,
      rangoSalarial,
      modalidad: this.normalizarModalidadApi(this.modalidadEdicion),
      clasificacionOportunidad: clasificacion,
      fechaCierre: this.finDeDiaLocalIso(this.fechaCierreEdicion)
    };

    const idOferta = this.ofertaSeleccionada.idOferta;
    this.guardandoEdicion = true;

    this.ofertasService.editar(idOferta, payload).subscribe({
      next: () => {
        this.guardandoEdicion = false;
        this.cerrarVentana();
        this.mensajeAccion = 'Oferta actualizada correctamente.';
        this.cargarOfertas(this.pagina, this.tamano);
      },
      error: (e) => {
        this.guardandoEdicion = false;
        this.errorEdicion =
          e.error?.mensaje || 'No se pudieron guardar los cambios de la oferta.';
        this.cdr.markForCheck();
      }
    });
  }

  solicitarCierre(oferta: OfertaEmpresaVista): void {
    if (oferta.estado === 'Cerrada') return;
    this.ofertaSeleccionada = oferta;
    this.accionActual = 'cerrar';
    this.errorEdicion = '';
  }

  confirmarCierre(): void {
    if (
      this.accionActual !== 'cerrar' ||
      !this.ofertaSeleccionada ||
      this.cerrandoOferta
    ) {
      return;
    }

    const idOferta = this.ofertaSeleccionada.idOferta;
    this.cerrandoOferta = true;
    this.errorEdicion = '';

    this.ofertasService.cerrar(idOferta).subscribe({
      next: () => {
        this.cerrandoOferta = false;
        this.cerrarVentana();
        this.mensajeAccion = 'La oferta se cerró correctamente.';
        this.cargarOfertas(this.pagina, this.tamano);
      },
      error: (e) => {
        this.cerrandoOferta = false;
        this.errorEdicion =
          e.error?.mensaje || 'No se pudo cerrar la oferta.';
        this.cdr.markForCheck();
      }
    });
  }

  cerrarVentana(): void {
    this.accionActual = null;
    this.ofertaSeleccionada = null;
    this.errorEdicion = '';
    this.salarioMinimoEdicion = null;
    this.salarioMaximoEdicion = null;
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

    if (this.notificacionesAbiertas) {
      this.cargarNotificaciones();
    }
  }

  cargarNotificaciones(): void {
    if (this.cargandoNotificaciones) return;

    this.cargandoNotificaciones = true;
    this.errorNotificaciones = '';

    forkJoin({
      lista: this.notificacionesService.listar({
        pagina: 1,
        tamano: 20
      }),
      pendientes: this.notificacionesService.noLeidas()
    }).subscribe({
      next: ({ lista, pendientes }) => {
        this.notificaciones = lista.body ?? [];
        this.totalNoLeidas =
          resolverCantidadNoLeidas(pendientes);

        this.cargandoNotificaciones = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.cargandoNotificaciones = false;
        this.errorNotificaciones =
          'No se pudieron cargar las notificaciones.';
        this.cdr.markForCheck();
      }
    });
  }

  seleccionarNotificacion(noti: Notificacion): void {
    if (noti.leida ||
        this.procesandoNotificacion ||
        this.cargandoNotificaciones) return;

    this.procesandoNotificacion = true;
    this.errorNotificaciones = '';

    this.notificacionesService
      .marcarLeida(noti.idNotificacion)
      .subscribe({
        next: () => {
          this.procesandoNotificacion = false;
          this.cargarNotificaciones();
          this.cdr.markForCheck();
        },
        error: () => {
          this.procesandoNotificacion = false;
          this.errorNotificaciones =
            'No se pudo marcar la notificacion.';
          this.cdr.markForCheck();
        }
      });
  }

  marcarTodasLeidas(): void {
    if (this.totalNoLeidas === 0 ||
        this.procesandoNotificacion ||
        this.cargandoNotificaciones) return;

    this.procesandoNotificacion = true;
    this.errorNotificaciones = '';

    this.notificacionesService
      .marcarTodasLeidas()
      .subscribe({
        next: () => {
          this.procesandoNotificacion = false;
          this.cargarNotificaciones();
          this.cdr.markForCheck();
        },
        error: () => {
          this.procesandoNotificacion = false;
          this.errorNotificaciones =
            'No se pudieron marcar las notificaciones.';
          this.cdr.markForCheck();
        }
      });
  }

  cerrarNotificaciones(): void {
    this.notificacionesAbiertas = false;
  }

  mostrarSeguridad(): void {
    this.vistaSeguridad = true;
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarVentana();
  }

  mostrarOfertas(): void {
    this.vistaSeguridad = false;
    this.cerrarMenu();
    this.cerrarNotificaciones();
  }

  alternarEstadoVerificacion(): void {
    this.estadoVerificacionAbierto = !this.estadoVerificacionAbierto;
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
    this.cerrarVentana();
  }
}