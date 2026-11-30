import { crearBandejaNotificaciones } from '../../services/bandeja-notificaciones';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { API_URL } from '../../services/api.config';
import { AuthService } from '../../services/auth.service';

type TipoSolicitud = 'Empresa' | 'Oferta' | 'Graduado' | 'Reporte';

type PestanaAprobacion = 'Pendiente' | 'Aprobada' | 'Rechazada';

type AccionSolicitud = 'Aprobar' | 'Rechazar';

interface SolicitudAprobacion {
  clave: string;
  id: number;
  tipo: TipoSolicitud;
  titulo: string;
  dato: string;
  fecha: string;
  estado: PestanaAprobacion;
  motivoRechazo: string;
  requiereActivacion?: boolean;
  idOferta?: number;
  administrador?: string;
  idHistorial?: number;
}

@Component({
  selector: 'app-aprobaciones',
  imports: [RouterLink, FormsModule],
  templateUrl: './aprobaciones.html',
  styleUrl: './aprobaciones.css'
})
export class Aprobaciones implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  correoAdmin = '';

  menuAbierto = false;
  notificacionesAbiertas = false;
  readonly bandeja = crearBandejaNotificaciones();
  seguridadAbierta = false;

  cargando = true;
  enviandoAccion = false;
  errorGeneral = '';

  pagina = 1;
  tamano = 20;
  totalPendientesServidor = 0;

  pestanaActual: PestanaAprobacion = 'Pendiente';

  solicitudDetalle: SolicitudAprobacion | null = null;
  solicitudAccion: SolicitudAprobacion | null = null;
  accionActual: AccionSolicitud | null = null;

  motivoRechazo = '';

  identidadVerificada = false;

  codigoActivacion: {
    correo: string;
    codigo: string;
    horasValidez: number;
  } | null = null;
  errorMotivo = '';
  mensajeResultado = '';

  solicitudesPendientes: SolicitudAprobacion[] = [];
  historialResueltas: SolicitudAprobacion[] = [];

  totalAprobadasServidor = 0;
  totalRechazadasServidor = 0;

  paginaHistorial = 1;
  totalHistorial = 0;
  cargandoHistorial = false;
  errorHistorial = '';

  private numeroConsultaHistorial = 0;

  get paginasHistorial(): number {
    return Math.max(1, Math.ceil(this.totalHistorial / 20));
  }

  cargarHistorial(pagina = 1): void {

    const consulta = ++this.numeroConsultaHistorial;

    this.paginaHistorial = pagina;
    this.cargandoHistorial = true;
    this.errorHistorial = '';

    const estado = this.pestanaActual === 'Rechazada'
      ? 'Rechazada'
      : 'Aprobada';

    this.http.get<{
      aprobadas: number;
      rechazadas: number;
      total: number;
      registros: SolicitudAprobacion[];
    }>(
      `${API_URL}/aprobaciones/historial`,
      {
        params: {
          estado,
          pagina: String(pagina),
          tamano: '20'
        }
      }
    ).subscribe({
      next: respuesta => {

        if (consulta !== this.numeroConsultaHistorial) return;

        this.totalAprobadasServidor = respuesta.aprobadas;
        this.totalRechazadasServidor = respuesta.rechazadas;
        this.totalHistorial = respuesta.total;

        this.historialResueltas = respuesta.registros.map(r => ({
          ...r,
          clave: `Historial-${r.idHistorial}`,
          fecha: new Date(r.fecha).toLocaleString('es-SV')
        }));

        this.cargandoHistorial = false;
        this.cdr.markForCheck();
      },

      error: e => {

        if (consulta !== this.numeroConsultaHistorial) return;

        this.cargandoHistorial = false;
        this.errorHistorial =
          e.error?.mensaje || 'No se pudo cargar el historial.';

        this.cdr.markForCheck();
      }
    });
  }

  irPaginaHistorial(pagina: number): void {
    if (pagina < 1 || pagina > this.paginasHistorial) return;
    this.cargarHistorial(pagina);
  }

  ngOnInit(): void {
    this.bandeja.cargar();
    const sesionRaw = this.authService.sesion() as unknown as Record<string, unknown> | null;
    const usuarioRaw = (sesionRaw?.['usuario'] ?? sesionRaw) as Record<string, unknown> | null;
    const rol = typeof usuarioRaw?.['rol'] === 'string' ? usuarioRaw['rol'] : '';
    const correo = typeof usuarioRaw?.['correo'] === 'string' ? usuarioRaw['correo'] : '';

    if (!sesionRaw || rol !== 'Administrador de la Escuela') {
      this.router.navigate(['/login']);
      return;
    }

    this.correoAdmin = correo;
    this.cargarPendientes(this.pagina, this.tamano);
  }

  private crearParams(extras: Record<string, string>): HttpParams {
    let params = new HttpParams()
      .set('pagina', String(this.pagina))
      .set('tamano', String(this.tamano));

    for (const [clave, valor] of Object.entries(extras)) {
      params = params.set(clave, valor);
    }

    return params;
  }

  private leerTotalHeader(headers: { get(name: string): string | null }, fallback: number): number {
    const rawTotal = headers.get('X-Total-Count');
    if (rawTotal === null) return fallback;

    const parsed = Number(rawTotal);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  }

  cargarPendientes(pagina = this.pagina, tamano = this.tamano): void {
    this.cargarHistorial(1);
    this.pagina = pagina;
    this.tamano = tamano;
    this.cargando = true;
    this.errorGeneral = '';

    forkJoin({
      empresas: this.http
        .get<unknown>(`${API_URL}/empresas`, {
          params: this.crearParams({ aprobada: 'false', soloPendientes: 'true' }),
          observe: 'response'
        })
        .pipe(catchError(() => of(null))),
      ofertas: this.http
        .get<unknown>(`${API_URL}/ofertas`, {
          params: this.crearParams({ estado: 'En revision' }),
          observe: 'response'
        })
        .pipe(catchError(() => of(null))),
      graduados: this.http
        .get<unknown>(`${API_URL}/graduados`, {
          params: this.crearParams({ verificado: 'false', soloPendientes: 'true' }),
          observe: 'response'
        })
        .pipe(catchError(() => of(null))),
      reportes: this.http
        .get<unknown>(`${API_URL}/reportes`, {
          params: this.crearParams({ soloPendientes: 'true' }),
          observe: 'response'
        })
        .pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ empresas, ofertas, graduados, reportes }) => {
        const listaEmpresas = this.mapearEmpresas(empresas?.body);
        const listaOfertas = this.mapearOfertas(ofertas?.body);
        const listaGraduados = this.mapearGraduados(graduados?.body);
        const listaReportes = this.mapearReportes(reportes?.body);

        const combinadas = [
          ...listaEmpresas,
          ...listaOfertas,
          ...listaGraduados,
          ...listaReportes
        ];

        const totalEmpresas = empresas
          ? this.leerTotalHeader(empresas.headers, listaEmpresas.length)
          : 0;
        const totalOfertas = ofertas
          ? this.leerTotalHeader(ofertas.headers, listaOfertas.length)
          : 0;
        const totalGraduados = graduados
          ? this.leerTotalHeader(graduados.headers, listaGraduados.length)
          : 0;
        const totalReportes = reportes
          ? this.leerTotalHeader(reportes.headers, listaReportes.length)
          : 0;

        this.solicitudesPendientes = combinadas;
        this.totalPendientesServidor =
          totalEmpresas + totalOfertas + totalGraduados + totalReportes;

        this.cargando = false;
        this.cdr.markForCheck();
      },
      error: (e: unknown) => {
        const errObj = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
        const errBody = (errObj['error'] && typeof errObj['error'] === 'object'
          ? errObj['error']
          : {}) as Record<string, unknown>;

        this.cargando = false;
        this.errorGeneral =
          typeof errBody['mensaje'] === 'string'
            ? errBody['mensaje']
            : 'No se pudieron cargar las solicitudes pendientes desde la API.';
        this.cdr.markForCheck();
      }
    });
  }

  private extraerArreglo(raw: unknown, claves: string[]): unknown[] {
    if (Array.isArray(raw)) {
      return raw;
    }
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      for (const clave of claves) {
        if (Array.isArray(obj[clave])) {
          return obj[clave] as unknown[];
        }
      }
    }
    return [];
  }

  private resolverId(obj: Record<string, unknown>, candidatos: string[], fallback: number): number {
    for (const campo of candidatos) {
      const val = Number(obj[campo]);
      if (Number.isFinite(val) && val > 0) {
        return val;
      }
    }
    return fallback;
  }

  private mapearEmpresas(raw: unknown): SolicitudAprobacion[] {
    const items = this.extraerArreglo(raw, ['data', 'empresas', 'items', 'resultados']);
    return items.map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = this.resolverId(obj, ['idEmpresa', 'id'], idx + 1);
      const nombre = String(
        obj['nombreComercial'] ?? obj['razonSocial'] ?? obj['nombre'] ?? `Empresa #${id}`
      );
      const nit = String(obj['nit'] ?? obj['correoContacto'] ?? 'Sin dato adicional');
      const fecha = String(obj['fechaRegistro'] ?? obj['fechaCreacion'] ?? 'Pendiente');

      return {
        clave: `Empresa-${id}`,
        id,
        tipo: 'Empresa',
        titulo: nombre,
        dato: nit,
        fecha,
        estado: 'Pendiente',
        motivoRechazo: ''
      };
    });
  }

  private mapearOfertas(raw: unknown): SolicitudAprobacion[] {
    const items = this.extraerArreglo(raw, ['data', 'ofertas', 'items', 'resultados']);
    return items.map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = this.resolverId(obj, ['idOferta', 'id'], idx + 1);
      const cargo = String(obj['cargo'] ?? obj['titulo'] ?? `Oferta #${id}`);
      const empresa = String(
        obj['nombreEmpresa'] ?? obj['empresa'] ?? obj['modalidad'] ?? 'Empresa'
      );
      const fecha = String(obj['fechaPublicacion'] ?? obj['fechaCreacion'] ?? 'Pendiente');

      return {
        clave: `Oferta-${id}`,
        id,
        tipo: 'Oferta',
        titulo: cargo,
        dato: empresa,
        fecha,
        estado: 'Pendiente',
        motivoRechazo: ''
      };
    });
  }

  private mapearGraduados(raw: unknown): SolicitudAprobacion[] {
    const items = this.extraerArreglo(raw, ['data', 'graduados', 'items', 'resultados']);
    return items.map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = this.resolverId(obj, ['idGraduado', 'id'], idx + 1);
      const nombreCompuesto = `${String(obj['nombres'] ?? '')} ${String(obj['apellidos'] ?? '')}`.trim();
      const nombre = String(
        obj['nombre'] ?? obj['nombreCompleto'] ?? (nombreCompuesto || `Graduado #${id}`)
      );
      const correo = String(obj['correo'] ?? obj['carnet'] ?? 'Sin verificación');
      const fecha = String(obj['fechaRegistro'] ?? obj['fechaCreacion'] ?? 'Pendiente');

      return {
        clave: `Graduado-${id}`,
        requiereActivacion: obj['consentimiento'] === false,
        id,
        tipo: 'Graduado',
        titulo: nombre,
        dato: correo,
        fecha,
        estado: 'Pendiente',
        motivoRechazo: ''
      };
    });
  }

  private mapearReportes(raw: unknown): SolicitudAprobacion[] {
    const items = this.extraerArreglo(raw, ['data', 'reportes', 'items', 'resultados']);
    return items.map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = this.resolverId(obj, ['idReporte', 'id'], idx + 1);
      const motivo = String(obj['motivo'] ?? obj['tipoReporte'] ?? `Reporte #${id}`);
      const detalle = `${obj['cargo'] ?? 'Oferta'} - ${obj['empresa'] ?? 'Empresa'}`;
      const fecha = String(obj['fechaReporte'] ?? obj['fechaCreacion'] ?? 'Pendiente');

      return {
        clave: `Reporte-${id}`,
        id,
        idOferta: Number(obj['idOferta'] ?? 0),
        tipo: 'Reporte',
        titulo: motivo,
        dato: detalle,
        fecha,
        estado: 'Pendiente',
        motivoRechazo: ''
      };
    });
  }

  get totalPendientes(): number {
    return this.totalPendientesServidor;
  }

  get totalAprobadas(): number {
    return this.totalAprobadasServidor;
  }

  get totalRechazadas(): number {
    return this.totalRechazadasServidor;
  }

  get solicitudesVisibles(): SolicitudAprobacion[] {
    if (this.pestanaActual === 'Pendiente') {
      return this.solicitudesPendientes;
    }
    return this.historialResueltas.filter(s => s.estado === this.pestanaActual);
  }

  get nombreAdminVisible(): string {
    const base = this.correoAdmin.split('@')[0] || 'Administrador';
    return base.replace(/[._-]+/g, ' ').trim() || 'Administrador';
  }

  get inicialesAdmin(): string {
    const partes = this.nombreAdminVisible.split(/\s+/).filter(Boolean);
    if (partes.length >= 2) {
      return (partes[0][0] + partes[1][0]).toUpperCase();
    }
    return (partes[0]?.slice(0, 2) || 'AD').toUpperCase();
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
      this.bandeja.cargar();
    }
  }

  cerrarNotificaciones(): void {
    this.notificacionesAbiertas = false;
  }

  abrirSeguridad(): void {
    this.seguridadAbierta = true;
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarRevision();
    this.cancelarAccion();
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  seleccionarPestana(pestana: PestanaAprobacion): void {
    this.pestanaActual = pestana;
    this.mensajeResultado = '';
    this.cargarHistorial(1);
  }

  revisarSolicitud(solicitud: SolicitudAprobacion): void {
    this.solicitudDetalle = solicitud;
    this.cerrarNotificaciones();
    this.mensajeResultado = '';
  }

  cerrarRevision(): void {
    this.solicitudDetalle = null;
  }

  solicitarAccion(solicitud: SolicitudAprobacion, accion: AccionSolicitud): void {
    if (solicitud.estado !== 'Pendiente') {
      return;
    }

    this.identidadVerificada = false;
    this.codigoActivacion = null;
    this.solicitudAccion = solicitud;
    this.accionActual = accion;
    this.motivoRechazo = '';
    this.errorMotivo = '';

    this.cerrarRevision();
    this.cerrarNotificaciones();
    this.mensajeResultado = '';
  }

  cancelarAccion(): void {
    if (this.enviandoAccion &&
        this.solicitudAccion?.requiereActivacion &&
        this.accionActual === 'Aprobar') return;

    this.identidadVerificada = false;
    this.codigoActivacion = null;
    this.solicitudAccion = null;
    this.accionActual = null;
    this.motivoRechazo = '';
    this.errorMotivo = '';
    this.enviandoAccion = false;
  }

  confirmarAccion(): void {
    if (!this.solicitudAccion || !this.accionActual || this.enviandoAccion) {
      return;
    }

    const solicitud = this.solicitudAccion;
    const accion = this.accionActual;
    const motivo = this.motivoRechazo.trim();

    if (accion === 'Rechazar') {
      if (motivo.length < 10) {
        this.errorMotivo = 'Escribe un motivo de al menos 10 caracteres.';
        return;
      }
      if (motivo.length > 500) {
        this.errorMotivo = 'El motivo no puede superar 500 caracteres.';
        return;
      }
    }

    const aprobada = accion === 'Aprobar';

    if (solicitud.tipo === 'Empresa') {
      this.enviandoAccion = true;
      this.http
        .put(`${API_URL}/empresas/${solicitud.id}/aprobacion`, {
          aprobada,
          motivoRechazo: aprobada ? null : motivo
        })
        .subscribe({
          next: () => this.finalizarAccion(solicitud, accion, motivo),
          error: (e: unknown) => this.manejarErrorAccion(e)
        });
      return;
    }

    if (solicitud.tipo === 'Reporte') {

      if (!solicitud.idOferta) {
        this.errorMotivo = 'No se encontro la oferta reportada.';
        return;
      }

      this.enviandoAccion = true;

      this.http.put(
        `${API_URL}/ofertas/${solicitud.idOferta}/revision`,
        {
          aprobada,
          motivo: aprobada ? null : motivo
        }
      ).subscribe({
        next: () => this.finalizarAccion(
          solicitud, accion, motivo
        ),
        error: e => this.manejarErrorAccion(e)
      });

      return;
    }

    if (solicitud.tipo === 'Oferta') {
      this.enviandoAccion = true;
      this.http
        .put(`${API_URL}/ofertas/${solicitud.id}/revision`, {
          aprobada: aprobada,
          motivo: aprobada ? null : motivo
        })
        .subscribe({
          next: () => this.finalizarAccion(solicitud, accion, motivo),
          error: (e: unknown) => this.manejarErrorAccion(e)
        });
      return;
    }

    if (solicitud.tipo === 'Graduado') {

      if (solicitud.requiereActivacion && aprobada) {

        if (this.codigoActivacion) return;

        if (!this.identidadVerificada) {
          this.errorMotivo =
            'Debes verificar primero la identidad del graduado.';
          return;
        }

        this.enviandoAccion = true;
        this.errorMotivo = '';

        this.http.post<{
          correo: string;
          codigo: string;
          horasValidez: number;
        }>(
          `${API_URL}/activacion/emitir/${solicitud.id}`,
          {
            identidadVerificada: true
          }
        ).subscribe({
          next: respuesta => {
            this.codigoActivacion = respuesta;
            this.enviandoAccion = false;
            this.cdr.markForCheck();
          },
          error: e => this.manejarErrorAccion(e)
        });

        return;
      }
      this.enviandoAccion = true;
      this.http
        .put(`${API_URL}/graduados/${solicitud.id}/verificacion`, {
          verificado: aprobada,
          motivoRechazo: aprobada ? null : motivo
        })
        .subscribe({
          next: () => this.finalizarAccion(solicitud, accion, motivo),
          error: (e: unknown) => this.manejarErrorAccion(e)
        });
      return;
    }

    this.errorMotivo = 'Los reportes requieren una revision en el servidor.';
  }

  private finalizarAccion(
    solicitud: SolicitudAprobacion,
    accion: AccionSolicitud,
    motivo: string
  ): void {


    this.mensajeResultado =
      solicitud.tipo === 'Reporte'
        ? accion === 'Aprobar'
          ? 'Reporte descartado. La oferta fue aprobada.'
          : 'Reporte aceptado. La oferta fue rechazada.'
        : accion === 'Aprobar'
        ? `La solicitud "${solicitud.titulo}" fue aprobada correctamente.`
        : `La solicitud "${solicitud.titulo}" fue rechazada correctamente.`;

    this.cancelarAccion();
    this.cargarPendientes(this.pagina, this.tamano);
  }

  private manejarErrorAccion(e: unknown): void {
    const errObj = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
    const errBody = (errObj['error'] && typeof errObj['error'] === 'object'
      ? errObj['error']
      : {}) as Record<string, unknown>;

    this.enviandoAccion = false;
    this.errorMotivo =
      typeof errBody['mensaje'] === 'string'
        ? errBody['mensaje']
        : 'No se pudo procesar la acción en el servidor.';
    this.cdr.markForCheck();
  }

  cerrarMensajeResultado(): void {
    this.mensajeResultado = '';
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
    this.cerrarRevision();
    this.cancelarAccion();
  }
}