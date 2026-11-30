import { crearBandejaNotificaciones } from '../../services/bandeja-notificaciones';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, of } from 'rxjs';
import { API_URL } from '../../services/api.config';
import { AuthService } from '../../services/auth.service';

interface IndicadorPanel {
  etiqueta: string;
  valor: number;
  icono: string;
  color: string;
}

interface ConteoItem {
  etiqueta: string;
  cantidad: number;
  color?: string;
}

interface PendienteAprobacion {
  titulo: string;
  descripcion: string;
  cantidad: number;
  icono: string;
  color: string;
}

type GrupoEstadistica =
  | 'estado-academico'
  | 'estado-laboral'
  | 'areas'
  | 'anios'
  | 'postulaciones'
  | 'ofertas-estado';

@Component({
  selector: 'app-panel-general',
  imports: [RouterLink, FormsModule],
  templateUrl: './panel-general.html',
  styleUrl: './panel-general.css'
})
export class PanelGeneral implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  correoAdmin = '';

  get esAdministradorPrincipal(): boolean {
    return this.authService.sesion()?.usuario
      .esAdministradorPrincipal === true;
  }

  menuAbierto = false;
  notificacionesAbiertas = false;
  readonly bandeja = crearBandejaNotificaciones();
  seguridadAbierta = false;

  cargando = true;
  errorGeneral = '';
  periodoSeleccionado = '6';
  mensajeExportacion = '';

  indicadores: IndicadorPanel[] = [
    { etiqueta: 'Graduados registrados', valor: 0, icono: '👥', color: 'icon-pink' },
    { etiqueta: 'Graduados verificados', valor: 0, icono: '💼', color: 'icon-green' },
    { etiqueta: 'Empresas registradas', valor: 0, icono: '🏢', color: 'icon-blue' },
    { etiqueta: 'Ofertas registradas', valor: 0, icono: '📄', color: 'icon-amber' }
  ];

  graduadosPorAnio: ConteoItem[] = [];
  estadosLaborales: ConteoItem[] = [];
  estadosAcademicos: ConteoItem[] = [];
  areasEmpleabilidad: ConteoItem[] = [];
  postulacionesPorEstado: ConteoItem[] = [];
  ofertasPorEstado: ConteoItem[] = [];

  graduadosPendientes = 0;
  reportesPendientes = 0;
  empresasPendientes = 0;
  ofertasPendientes = 0;

  private readonly coloresEstado = [
    'dot-red',
    'dot-blue',
    'dot-amber',
    'dot-purple',
    'dot-green'
  ];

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
    this.cargarEstadisticas();
  }

  private consultarGrupo(grupo: GrupoEstadistica): Observable<unknown> {
    return this.http
      .get<unknown>(`${API_URL}/estadisticas/${grupo}`)
      .pipe(catchError(() => of([] as unknown[])));
  }

  cargarEstadisticas(): void {
    this.cargando = true;
    this.errorGeneral = '';

    const grupos$: Observable<unknown>[] = [
      this.consultarGrupo('estado-academico'),
      this.consultarGrupo('estado-laboral'),
      this.consultarGrupo('areas'),
      this.consultarGrupo('anios'),
      this.consultarGrupo('postulaciones'),
      this.consultarGrupo('ofertas-estado')
    ];

    forkJoin({
      resumen: this.http.get<unknown>(
        `${API_URL}/estadisticas/resumen`
      ),
      listaGrupos: forkJoin(grupos$)
    }).subscribe({
      next: ({ resumen, listaGrupos }) => {

        const resObj = (resumen && typeof resumen === 'object'
          ? resumen
          : {}) as Record<string, unknown>;

        const [
          rawAcademico,
          rawLaboral,
          rawAreas,
          rawAnios,
          rawPostulaciones,
          rawOfertas
        ] = listaGrupos;

        this.estadosAcademicos = this.normalizarItems(rawAcademico, 'Estado académico');
        this.estadosLaborales = this.normalizarItems(rawLaboral, 'Estado laboral').map(
          (item, idx) => ({
            ...item,
            color: this.coloresEstado[idx % this.coloresEstado.length]
          })
        );
        this.areasEmpleabilidad = this.normalizarItems(rawAreas, 'Área');
        this.graduadosPorAnio = this.normalizarItems(rawAnios, 'Año');
        this.postulacionesPorEstado = this.normalizarItems(rawPostulaciones, 'Postulaciones');
        this.ofertasPorEstado = this.normalizarItems(rawOfertas, 'Ofertas');

        const totalGraduados =
          this.extraerNumero(resObj, ['totalGraduados']);

        const totalVerificados =
          this.extraerNumero(resObj, ['graduadosVerificados']);

        const totalEmpresas =
          this.extraerNumero(resObj, ['totalEmpresas']);

        const totalOfertas =
          this.extraerNumero(resObj, ['totalOfertas']);

        this.indicadores = [
          {
            etiqueta: 'Graduados registrados',
            valor: totalGraduados,
            icono: '👥',
            color: 'icon-pink'
          },
          {
            etiqueta: 'Graduados verificados',
            valor: totalVerificados,
            icono: '💼',
            color: 'icon-green'
          },
          {
            etiqueta: 'Empresas registradas',
            valor: totalEmpresas,
            icono: '🏢',
            color: 'icon-blue'
          },
          {
            etiqueta: 'Ofertas registradas',
            valor: totalOfertas,
            icono: '📄',
            color: 'icon-amber'
          }
        ];

        this.graduadosPendientes =
          this.extraerNumero(resObj, ['graduadosPendientes']);

        this.empresasPendientes =
          this.extraerNumero(resObj, ['empresasPendientes']);

        this.ofertasPendientes =
          this.extraerNumero(resObj, ['ofertasPendientes']);

        this.reportesPendientes =
          this.extraerNumero(resObj, ['reportesPendientes']);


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
            : 'Error al consultar las estadísticas del panel.';
        this.cdr.markForCheck();
      }
    });
  }

  private normalizarItems(raw: unknown, etiquetaDefecto: string): ConteoItem[] {
    if (Array.isArray(raw)) {
      return raw.map((item, idx) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const etiqueta = String(
          obj['etiqueta'] ??
            obj['nombre'] ??
            obj['estado'] ??
            obj['estadoAcademico'] ??
            obj['estadoLaboral'] ??
            obj['area'] ??
            obj['areaTrabajo'] ??
            obj['anio'] ??
            obj['clave'] ??
            `${etiquetaDefecto} ${idx + 1}`
        );
        const cantidad = Number(
          obj['cantidad'] ??
            obj['total'] ??
            obj['conteo'] ??
            obj['valor'] ??
            0
        );
        return {
          etiqueta,
          cantidad: Number.isFinite(cantidad) ? cantidad : 0
        };
      });
    }

    if (raw && typeof raw === 'object') {
      return Object.entries(raw as Record<string, unknown>).map(([clave, val]) => {
        const cantidad = Number(val ?? 0);
        return {
          etiqueta: clave,
          cantidad: Number.isFinite(cantidad) ? cantidad : 0
        };
      });
    }

    return [];
  }

  private extraerNumero(obj: Record<string, unknown>, claves: string[]): number {
    for (const clave of claves) {
      const val = obj[clave];
      if (typeof val === 'number' && Number.isFinite(val)) {
        return val;
      }
    }
    return 0;
  }

  private sumarCantidades(items: ConteoItem[]): number {
    return items.reduce((acc, item) => acc + item.cantidad, 0);
  }

  get graduadosVisibles(): ConteoItem[] {
    if (this.periodoSeleccionado === '3') {
      return this.graduadosPorAnio.slice(-3);
    }
    if (this.periodoSeleccionado === '6') {
      return this.graduadosPorAnio.slice(-6);
    }
    return this.graduadosPorAnio;
  }

  get maxCantidadAnios(): number {
    const max = Math.max(0, ...this.graduadosVisibles.map(r => r.cantidad));
    return max > 0 ? max : 1;
  }

  get maxCantidadAreas(): number {
    const max = Math.max(0, ...this.areasEmpleabilidad.map(a => a.cantidad));
    return max > 0 ? max : 1;
  }

  get totalGraduados(): number {
    return this.indicadores[0]?.valor ?? 0;
  }

  get totalPendientes(): number {
    return this.graduadosPendientes +
      this.empresasPendientes +
      this.ofertasPendientes +
      this.reportesPendientes;
  }

  get pendientes(): PendienteAprobacion[] {
    return [
      {
        titulo: `${this.graduadosPendientes} graduados`,
        descripcion: 'Pendientes de verificación',
        cantidad: this.graduadosPendientes,
        icono: '👥',
        color: 'icon-pink'
      },
      {
        titulo: `${this.reportesPendientes} reportes`,
        descripcion: 'Ofertas reportadas',
        cantidad: this.reportesPendientes,
        icono: '⚠️',
        color: 'icon-amber'
      },
      {
        titulo: `${this.empresasPendientes} empresas`,
        descripcion: 'Esperando verificación',
        cantidad: this.empresasPendientes,
        icono: '🏢',
        color: 'icon-amber'
      },
      {
        titulo: `${this.ofertasPendientes} ofertas laborales`,
        descripcion: 'Pendientes de revisión',
        cantidad: this.ofertasPendientes,
        icono: '💼',
        color: 'icon-blue'
      }
    ];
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

  alturaBarra(cantidad: number): number {
    const altura = (cantidad / this.maxCantidadAnios) * 100;
    return Math.max(0, Math.min(100, altura));
  }

  anchoBarraArea(cantidad: number): number {
    const ancho = (cantidad / this.maxCantidadAreas) * 100;
    return Math.max(0, Math.min(100, ancho));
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
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  exportarExcel(): void {
    const filas: string[][] = [
      ['REPORTE DEL PANEL GENERAL'],
      [],
      ['INDICADORES', 'CANTIDAD'],
      ...this.indicadores.map(ind => [ind.etiqueta, String(ind.valor)]),
      [],
      ['GRADUADOS POR AÑO', 'CANTIDAD'],
      ...this.graduadosVisibles.map(reg => [reg.etiqueta, String(reg.cantidad)]),
      [],
      ['ESTADO LABORAL', 'CANTIDAD'],
      ...this.estadosLaborales.map(est => [est.etiqueta, String(est.cantidad)]),
      [],
      ['ESTADO ACADÉMICO', 'CANTIDAD'],
      ...this.estadosAcademicos.map(est => [est.etiqueta, String(est.cantidad)]),
      [],
      ['ÁREAS', 'CANTIDAD'],
      ...this.areasEmpleabilidad.map(area => [area.etiqueta, String(area.cantidad)]),
      [],
      ['POSTULACIONES POR ESTADO', 'CANTIDAD'],
      ...this.postulacionesPorEstado.map(post => [post.etiqueta, String(post.cantidad)]),
      [],
      ['OFERTAS POR ESTADO', 'CANTIDAD'],
      ...this.ofertasPorEstado.map(ofe => [ofe.etiqueta, String(ofe.cantidad)]),
      [],
      ['APROBACIONES PENDIENTES', 'CANTIDAD'],
      ['Graduados', String(this.graduadosPendientes)],
      ['Reportes', String(this.reportesPendientes)],
      ['Empresas', String(this.empresasPendientes)],
      ['Ofertas laborales', String(this.ofertasPendientes)]
    ];

    const contenidoCSV =
      '\uFEFFsep=;\r\n' +
      filas
        .map(fila => fila.map(valor => `"${valor.replace(/"/g, '""')}"`).join(';'))
        .join('\r\n');

    try {
      const archivo = new Blob([contenidoCSV], {
        type: 'text/csv;charset=utf-8;'
      });
      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'panel_general.csv';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      URL.revokeObjectURL(url);

      this.mensajeExportacion =
        'Se descargó el archivo CSV con los datos actuales del panel.';
    } catch {
      this.mensajeExportacion =
        'No fue posible descargar el reporte. Revisa los permisos del navegador.';
    }
  }

  exportarPDF(): void {
    this.cerrarNotificaciones();
    this.cerrarMenu();
    this.mensajeExportacion =
      'Selecciona "Guardar como PDF" en la ventana de impresión del navegador.';
    window.print();
  }

  cerrarMensajeExportacion(): void {
    this.mensajeExportacion = '';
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
  }
}