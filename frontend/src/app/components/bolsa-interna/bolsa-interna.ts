import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { Graduado } from '../../models/graduado.model';
import { Habilidad, Oferta } from '../../models/oferta.model';
import { Postulacion } from '../../models/postulacion.model';
import { AuthService } from '../../services/auth.service';
import { CvService } from '../../services/cv.service';
import { GraduadosService } from '../../services/graduados.service';
import { OfertasService } from '../../services/ofertas.service';
import { PostulacionesService } from '../../services/postulaciones.service';
import { ReportesService } from '../../services/reportes.service';

type OrdenOfertas = 'recientes' | 'compatibilidad';

export interface OfertaVista extends Oferta {
  iniciales: string;
  color: string;
  habilidades: Habilidad[];
  compatibilidad?: number;
}

@Component({
  selector: 'app-bolsa-interna',
  imports: [RouterLink, FormsModule],
  templateUrl: './bolsa-interna.html',
  styleUrl: './bolsa-interna.css'
})
export class BolsaInterna implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly ofertasService = inject(OfertasService);
  private readonly graduadosService = inject(GraduadosService);
  private readonly postulacionesService = inject(PostulacionesService);
  private readonly cvService = inject(CvService);
  private readonly reportesService = inject(ReportesService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  idGraduado = 0;
  graduado: Graduado | null = null;
  habilidadesGraduado = new Set<number>();

  // Estado de la interfaz
  menuAbierto = false;
  notificacionesAbiertas = false;
  seguridadAbierta = false;

  cargando = true;
  cargandoDetalle = false;
  enviandoPostulacion = false;
  enviandoReporte = false;

  ofertaSeleccionada: OfertaVista | null = null;
  mensajeAccion = '';
  errorGeneral = '';

  // Paginación y total en servidor
  pagina = 1;
  tamano = 20;
  totalOfertasServidor = 0;

  // Filtros de búsqueda
  textoBusqueda = '';
  busquedaAplicada = '';
  areaSeleccionada = '';
  ubicacionSeleccionada = '';
  modalidadesSeleccionadas: string[] = [];
  clasificacionesSeleccionadas: string[] = [];
  habilidadesSeleccionadas: number[] = [];
  ordenSeleccionado: OrdenOfertas = 'recientes';

  salarioMinimoFiltro: number | null = null;
  salarioMaximoFiltro: number | null = null;

  // Favoritos locales y postulaciones reales
  favoritos: number[] = [];
  postulacionesPorOferta = new Map<number, Postulacion>();

  // Archivo CV para postulación
  archivoCV: File | null = null;
  errorCV = '';
  readonly maximoBytesCV = 5 * 1024 * 1024;

  // Reporte de oferta
  reporteAbierto = false;
  motivoReporte = '';
  errorReporte = '';

  // Catálogos y datos cargados desde la API
  ofertas: OfertaVista[] = [];
  catalogoHabilidades: Habilidad[] = [];

  readonly modalidades = ['Presencial', 'Híbrido', 'Remoto'];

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

  cargarDatos(pagina = this.pagina, tamano = this.tamano): void {
    this.pagina = pagina;
    this.tamano = tamano;
    this.cargando = true;
    this.errorGeneral = '';

    forkJoin({
      perfil: this.graduadosService
        .obtener(this.idGraduado)
        .pipe(catchError(() => of(null))),
      ofertasResp: this.ofertasService.listar({
        pagina: this.pagina,
        tamano: this.tamano
      }),
      catalogoResp: this.ofertasService
        .catalogoHabilidades(1, 100)
        .pipe(catchError(() => of(null))),
      postulacionesResp: this.postulacionesService
        .listar({ idGraduado: this.idGraduado })
        .pipe(catchError(() => of(null)))
    })
      .pipe(
        switchMap(({ perfil, ofertasResp, catalogoResp, postulacionesResp }) => {
          if (perfil) {
            this.graduado = perfil.graduado;
            this.habilidadesGraduado = new Set(
              (perfil.habilidades ?? []).map(h => h.idHabilidad)
            );
          }

          this.catalogoHabilidades = Array.isArray(catalogoResp?.body)
            ? catalogoResp.body
            : [];

          const listaOfertas: Oferta[] = Array.isArray(ofertasResp?.body)
            ? ofertasResp.body
            : [];
          const headerTotal = Number(ofertasResp?.headers.get('X-Total-Count'));
          this.totalOfertasServidor =
            Number.isFinite(headerTotal) && headerTotal >= 0
              ? headerTotal
              : listaOfertas.length;

          const mapaPostulaciones = new Map<number, Postulacion>();
          for (const p of postulacionesResp?.body ?? []) {
            mapaPostulaciones.set(p.idOferta, p);
          }
          this.postulacionesPorOferta = mapaPostulaciones;

          const activas = listaOfertas.filter(
            o => o.estado === 'Publicada' || o.estado === 'Aprobada'
          );

          if (activas.length === 0) {
            return of([] as OfertaVista[]);
          }

          return forkJoin(
            activas.map((oferta: Oferta, indice: number) =>
              this.ofertasService.habilidades(oferta.idOferta).pipe(
                catchError(() => of([] as Habilidad[])),
                map(habs => this.mapearOfertaVista(oferta, habs, indice))
              )
            )
          );
        })
      )
      .subscribe({
        next: (ofertasConHabilidades: OfertaVista[]) => {
          this.ofertas = ofertasConHabilidades;
          this.cargando = false;
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.cargando = false;
          this.errorGeneral =
            e.error?.mensaje || 'No se pudieron cargar las ofertas de trabajo.';
          this.cdr.markForCheck();
        }
      });
  }

  private mapearOfertaVista(
    oferta: Oferta,
    habilidades: Habilidad[],
    indice: number
  ): OfertaVista {
    const palabras = oferta.nombreEmpresa.trim().split(/\s+/).filter(Boolean);
    const iniciales =
      palabras.length >= 2
        ? (palabras[0][0] + palabras[1][0]).toUpperCase()
        : (palabras[0]?.slice(0, 2) || 'EM').toUpperCase();

    let compatibilidad: number | undefined = undefined;
    if (habilidades.length > 0 && this.habilidadesGraduado.size > 0) {
      const coincidencias = habilidades.filter(h =>
        this.habilidadesGraduado.has(h.idHabilidad)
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

  get nombreVisible(): string {
    if (!this.graduado) return 'Graduado';
    const primerNombre = this.graduado.nombres.trim().split(/\s+/)[0] || '';
    const primerApellido = this.graduado.apellidos.trim().split(/\s+/)[0] || '';
    return `${primerNombre} ${primerApellido}`.trim() || 'Graduado';
  }

  get cvPerfilNombre(): string {
    const ruta = this.graduado?.cvAdjunto;
    if (!ruta) return '';
    return ruta.split(/[\\/]/).pop() || 'CV_Graduado.pdf';
  }

  get areas(): string[] {
    const base = [
      'Desarrollo de Software',
      'Bases de Datos',
      'QA y Testing',
      'Soporte Técnico'
    ];
    const deOfertas = this.ofertas.map(o => o.area).filter(Boolean);
    return Array.from(new Set([...base, ...deOfertas]));
  }

  get ubicaciones(): string[] {
    const base = [
      'San Salvador',
      'Antiguo Cuscatlán',
      'La Libertad',
      'Soyapango',
      'Santa Ana',
      'San Miguel'
    ];
    const deOfertas = this.ofertas.map(o => o.ubicacion).filter(Boolean);
    return Array.from(new Set([...base, ...deOfertas]));
  }

  get clasificaciones(): string[] {
    const base = ['Recién graduados', 'Sin experiencia', 'Pasantía'];
    const deOfertas = this.ofertas
      .map(o => o.clasificacionOportunidad)
      .filter(Boolean);
    return Array.from(new Set([...base, ...deOfertas]));
  }

  // Normalizar texto para comparaciones
  private normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es')
      .trim();
  }

  formatearModalidad(modalidad: string): string {
    return this.normalizar(modalidad) === 'hibrido' ? 'Híbrido' : modalidad;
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

  obtenerRangoSalarial(oferta: OfertaVista): string {
    return oferta.rangoSalarial?.trim() || 'No especificado';
  }

  // Validar filtros salariales
  get errorFiltroSalarial(): string {
    const valores = [this.salarioMinimoFiltro ?? null, this.salarioMaximoFiltro ?? null];

    for (const valor of valores) {
      if (valor === null) continue;
      if (!Number.isFinite(valor) || valor < 0) {
        return 'Ingresa salarios válidos, mayores o iguales a cero.';
      }
      if (Math.abs(valor - Math.round(valor * 100) / 100) > 0.00000001) {
        return 'Los salarios deben tener como máximo dos decimales.';
      }
    }

    if (
      this.salarioMinimoFiltro !== null &&
      this.salarioMaximoFiltro !== null &&
      this.salarioMinimoFiltro > this.salarioMaximoFiltro
    ) {
      return 'El salario mínimo no puede superar al máximo.';
    }

    return '';
  }

  private coincideSalario(oferta: OfertaVista): boolean {
    const minimo = this.salarioMinimoFiltro ?? null;
    const maximo = this.salarioMaximoFiltro ?? null;

    if (minimo === null && maximo === null) {
      return true;
    }

    if (!oferta.rangoSalarial) {
      return false;
    }

    const coincidencias = oferta.rangoSalarial.match(/\d+(?:[.,]\d+)?/g);
    if (!coincidencias || coincidencias.length === 0) {
      return false;
    }

    const numeros = coincidencias
      .map(n => Number(n.replace(',', '.')))
      .filter(n => Number.isFinite(n));

    if (numeros.length === 0) {
      return false;
    }

    const minOferta = numeros[0];
    const maxOferta = numeros.length >= 2 ? numeros[1] : numeros[0];

    const cumpleMinimo = minimo === null || maxOferta >= minimo;
    const cumpleMaximo = maximo === null || minOferta <= maximo;

    return cumpleMinimo && cumpleMaximo;
  }

  // Filtrar y ordenar ofertas
  get ofertasFiltradas(): OfertaVista[] {
    if (this.errorFiltroSalarial) {
      return [];
    }

    const busqueda = this.normalizar(this.busquedaAplicada);

    return this.ofertas
      .filter(oferta => {
        const contenido = this.normalizar(
          [
            oferta.cargo,
            oferta.nombreEmpresa,
            oferta.area,
            oferta.ubicacion,
            oferta.modalidad,
            oferta.descripcionCorta,
            ...oferta.habilidades.map(h => h.nombreHabilidad)
          ].join(' ')
        );

        const coincideTexto = !busqueda || contenido.includes(busqueda);

        const coincideArea =
          !this.areaSeleccionada ||
          this.normalizar(oferta.area) === this.normalizar(this.areaSeleccionada);

        const coincideUbicacion =
          !this.ubicacionSeleccionada ||
          this.normalizar(oferta.ubicacion) ===
            this.normalizar(this.ubicacionSeleccionada);

        const coincideModalidad =
          this.modalidadesSeleccionadas.length === 0 ||
          this.modalidadesSeleccionadas.some(
            m => this.normalizar(m) === this.normalizar(oferta.modalidad)
          );

        const coincideClasificacion =
          this.clasificacionesSeleccionadas.length === 0 ||
          this.clasificacionesSeleccionadas.some(
            c =>
              this.normalizar(c) ===
              this.normalizar(oferta.clasificacionOportunidad)
          );

        const coincideHabilidad =
          this.habilidadesSeleccionadas.length === 0 ||
          this.habilidadesSeleccionadas.every(idHab =>
            oferta.habilidades.some(h => h.idHabilidad === idHab)
          );

        return (
          coincideTexto &&
          coincideArea &&
          coincideUbicacion &&
          coincideModalidad &&
          coincideClasificacion &&
          coincideHabilidad &&
          this.coincideSalario(oferta)
        );
      })
      .sort((a, b) => {
        if (this.ordenSeleccionado === 'compatibilidad') {
          return (
            (b.compatibilidad ?? -1) - (a.compatibilidad ?? -1) ||
            b.idOferta - a.idOferta
          );
        }
        return (
          Date.parse(b.fechaPublicacion) - Date.parse(a.fechaPublicacion) ||
          b.idOferta - a.idOferta
        );
      });
  }

  buscar(): void {
    this.busquedaAplicada = this.textoBusqueda.trim();
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.busquedaAplicada = '';
    this.areaSeleccionada = '';
    this.ubicacionSeleccionada = '';
    this.modalidadesSeleccionadas = [];
    this.clasificacionesSeleccionadas = [];
    this.habilidadesSeleccionadas = [];
    this.ordenSeleccionado = 'recientes';
    this.salarioMinimoFiltro = null;
    this.salarioMaximoFiltro = null;
  }

  alternarModalidad(modalidad: string): void {
    this.modalidadesSeleccionadas = this.modalidadesSeleccionadas.includes(modalidad)
      ? this.modalidadesSeleccionadas.filter(v => v !== modalidad)
      : [...this.modalidadesSeleccionadas, modalidad];
  }

  alternarClasificacion(clasificacion: string): void {
    this.clasificacionesSeleccionadas = this.clasificacionesSeleccionadas.includes(
      clasificacion
    )
      ? this.clasificacionesSeleccionadas.filter(v => v !== clasificacion)
      : [...this.clasificacionesSeleccionadas, clasificacion];
  }

  alternarHabilidad(idHabilidad: number): void {
    this.habilidadesSeleccionadas = this.habilidadesSeleccionadas.includes(
      idHabilidad
    )
      ? this.habilidadesSeleccionadas.filter(id => id !== idHabilidad)
      : [...this.habilidadesSeleccionadas, idHabilidad];
  }

  contarModalidad(modalidad: string): number {
    return this.ofertas.filter(
      o => this.normalizar(o.modalidad) === this.normalizar(modalidad)
    ).length;
  }

  contarClasificacion(clasificacion: string): number {
    return this.ofertas.filter(
      o =>
        this.normalizar(o.clasificacionOportunidad) ===
        this.normalizar(clasificacion)
    ).length;
  }

  // Favoritos locales
  esFavorita(idOferta: number): boolean {
    return this.favoritos.includes(idOferta);
  }

  alternarFavorita(oferta: OfertaVista): void {
    if (this.esFavorita(oferta.idOferta)) {
      this.favoritos = this.favoritos.filter(id => id !== oferta.idOferta);
      this.mensajeAccion = `Quitaste «${oferta.cargo}» de tus favoritos.`;
    } else {
      this.favoritos = [...this.favoritos, oferta.idOferta];
      this.mensajeAccion = `Guardaste «${oferta.cargo}» como favorita.`;
    }
  }

  // Detalle de oferta
  abrirOferta(oferta: OfertaVista): void {
    this.quitarCV();
    this.reporteAbierto = false;
    this.motivoReporte = '';
    this.errorReporte = '';
    this.ofertaSeleccionada = oferta;
    this.notificacionesAbiertas = false;
    this.cargandoDetalle = true;

    this.ofertasService.detalle(oferta.idOferta).subscribe({
      next: (det) => {
        this.cargandoDetalle = false;
        if (this.ofertaSeleccionada?.idOferta === oferta.idOferta) {
          const indice = this.ofertas.findIndex(o => o.idOferta === oferta.idOferta);
          const actualizada = this.mapearOfertaVista(
            det.oferta,
            det.habilidades ?? oferta.habilidades,
            indice >= 0 ? indice : 0
          );
          this.ofertaSeleccionada = actualizada;
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.cargandoDetalle = false;
        this.cdr.markForCheck();
      }
    });
  }

  cerrarOferta(): void {
    this.ofertaSeleccionada = null;
    this.reporteAbierto = false;
    this.motivoReporte = '';
    this.errorReporte = '';
    this.quitarCV();
  }

  // Validación y selección de CV
  private validarCV(archivo: File): string {
    const extensionValida = archivo.name.toLowerCase().endsWith('.pdf');
    const tipoValido =
      archivo.type === 'application/pdf' ||
      archivo.type === '' ||
      archivo.type === 'application/octet-stream';

    if (!extensionValida || !tipoValido) {
      return 'Solo se permiten archivos en formato PDF.';
    }

    if (archivo.size === 0) {
      return 'El archivo seleccionado está vacío.';
    }

    if (archivo.size > this.maximoBytesCV) {
      return 'El CV no puede superar los 5 MB.';
    }

    return '';
  }

  seleccionarCV(evento: Event): void {
    this.errorCV = '';
    this.archivoCV = null;

    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;

    if (!archivo) return;

    const error = this.validarCV(archivo);
    if (error) {
      this.errorCV = error;
      input.value = '';
      return;
    }

    this.archivoCV = archivo;
  }

  quitarCV(): void {
    this.archivoCV = null;
    this.errorCV = '';
  }

  obtenerTamanoCV(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  // Postulaciones reales
  estaPostulada(idOferta: number): boolean {
    return this.postulacionesPorOferta.has(idOferta);
  }

  obtenerPostulacion(idOferta: number): Postulacion | undefined {
    return this.postulacionesPorOferta.get(idOferta);
  }

  get puedePostular(): boolean {
    if (!this.ofertaSeleccionada || this.enviandoPostulacion) return false;
    if (this.estaPostulada(this.ofertaSeleccionada.idOferta)) return false;
    if (this.errorCV) return false;
    return this.archivoCV !== null || Boolean(this.graduado?.cvAdjunto);
  }

  postularse(): void {
    if (!this.ofertaSeleccionada || this.enviandoPostulacion) return;

    const oferta = this.ofertaSeleccionada;
    if (this.estaPostulada(oferta.idOferta)) return;

    if (!this.archivoCV && !this.graduado?.cvAdjunto) {
      this.errorCV = 'Debes adjuntar tu CV en PDF antes de postularte.';
      return;
    }

    if (this.archivoCV) {
      const error = this.validarCV(this.archivoCV);
      if (error) {
        this.errorCV = error;
        return;
      }
    }

    this.enviandoPostulacion = true;
    this.errorCV = '';

    const flujoPostulacion = this.archivoCV
      ? this.cvService.subir(this.archivoCV).pipe(
          switchMap(resp => {
            if (this.graduado) {
              this.graduado = {
                ...this.graduado,
                cvAdjunto: resp.cvAdjunto
              };
            }
            return this.postulacionesService.crear({
              idGraduado: this.idGraduado,
              idOferta: oferta.idOferta,
              cvEnviado: resp.cvAdjunto
            });
          })
        )
      : this.postulacionesService.crear({
          idGraduado: this.idGraduado,
          idOferta: oferta.idOferta,
          cvEnviado: this.graduado?.cvAdjunto ?? null
        });

    flujoPostulacion.subscribe({
      next: (postulacionCreada) => {
        const nuevoMapa = new Map(this.postulacionesPorOferta);
        nuevoMapa.set(oferta.idOferta, postulacionCreada);
        this.postulacionesPorOferta = nuevoMapa;

        this.enviandoPostulacion = false;
        this.quitarCV();
        this.mensajeAccion = `Te postulaste correctamente a «${oferta.cargo}» en ${oferta.nombreEmpresa}.`;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.enviandoPostulacion = false;
        this.errorCV =
          e.error?.mensaje ||
          'No se pudo registrar la postulación. Verifica que tu cuenta esté verificada.';
        this.cdr.markForCheck();
      }
    });
  }

  // Reportar oferta
  enviarReporte(): void {
    if (!this.ofertaSeleccionada || this.enviandoReporte) return;

    const motivo = this.motivoReporte.trim();
    if (motivo.length < 10 || motivo.length > 1000) {
      this.errorReporte =
        'Escribe un motivo detallado entre 10 y 1,000 caracteres.';
      return;
    }

    this.enviandoReporte = true;
    this.errorReporte = '';

    this.reportesService
      .crear({
        idOferta: this.ofertaSeleccionada.idOferta,
        motivo
      })
      .subscribe({
        next: () => {
          this.enviandoReporte = false;
          this.reporteAbierto = false;
          this.motivoReporte = '';
          this.mensajeAccion =
            'Tu reporte fue enviado al administrador de la Escuela para su revisión.';
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.enviandoReporte = false;
          this.errorReporte =
            e.error?.mensaje || 'No se pudo enviar el reporte.';
          this.cdr.markForCheck();
        }
      });
  }

  limpiarMensaje(): void {
    this.mensajeAccion = '';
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
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarOferta();
    this.cerrarSeguridad();
  }
}