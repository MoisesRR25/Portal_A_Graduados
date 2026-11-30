import { crearBandejaNotificaciones } from '../../services/bandeja-notificaciones';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  ChangeDetectorRef,
  Component,
  HostListener,
  OnInit,
  inject
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { readSheet } from 'read-excel-file/browser';
import writeExcelFile from 'write-excel-file/browser';
import { API_URL } from '../../services/api.config';
import { AuthService } from '../../services/auth.service';

interface RegistroGraduado {
  fila: number;
  nombre: string;
  correo: string;
  carnet: string;
  anio: string;
  estadoLaboral: string;
  errores: string[];
}

interface HistorialCarga {
  id: string;
  archivo: string;
  fecha: string;
  total: number;
  validos: number;
  rechazados: number;
  estado: string;
}

interface CargaRespuesta {
  idCarga: number;
  totalRegistros: number;
  totalCargados: number;
  totalRechazados: number;
  fechaCarga: string;
  resultados: {
    fila: number;
    errores: string[];
    idGraduado: number | null;
    estado: string;
  }[];
}

@Component({
  selector: 'app-carga-masiva',
  imports: [RouterLink],
  templateUrl: './carga-masiva.html',
  styleUrl: './carga-masiva.css'
})
export class CargaMasiva implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  correoAdmin = '';

  menuAbierto = false;
  notificacionesAbiertas = false;
  readonly bandeja = crearBandejaNotificaciones();
  seguridadAbierta = false;

  readonly tamanoMaximo = 10 * 1024 * 1024;
  readonly maxRegistros = 500;
  readonly anioActual = new Date().getFullYear();
  private readonly formatoCarnet = /^[A-Z]{2}\d{5}$/;

  procesandoArchivo = false;
  enviandoCarga = false;
  arrastrandoArchivo = false;
  archivoValidado = false;
  cargaCompletada = false;

  nombreArchivo = '';
  fechaAnalisis = '';

  errorArchivo = '';
  mensajeInformativo = '';

  registros: RegistroGraduado[] = [];
  historialCargas: HistorialCarga[] = [];

  pagina = 1;
  tamano = 10;
  totalHistorialServidor = 0;

  soloErrores = false;
  limiteVistaPrevia = 10;
  confirmacionAbierta = false;

  ngOnInit(): void {
    this.bandeja.cargar();
    const sesionRaw = this.authService.sesion() as unknown as Record<string, unknown> | null;
    const usuarioRaw = (sesionRaw?.['usuario'] ?? sesionRaw) as Record<string, unknown> | null;
    const rol = typeof usuarioRaw?.['rol'] === 'string'
      ? usuarioRaw['rol'].trim().toLowerCase()
      : '';
    const correo = typeof usuarioRaw?.['correo'] === 'string' ? usuarioRaw['correo'] : '';

    const esAdmin = rol === 'administrador' || rol === 'administrador de la escuela';
    if (!sesionRaw || !esAdmin) {
      this.router.navigate(['/login']);
      return;
    }

    this.correoAdmin = correo;
    this.cargarHistorial(this.pagina, this.tamano);
  }

  private resolverMensajeError(e: unknown, fallback: string): string {
    const err = e as { error?: { mensaje?: string }; message?: string };
    return err?.error?.mensaje || err?.message || fallback;
  }

  cargarHistorial(pagina = this.pagina, tamano = this.tamano): void {
    this.pagina = pagina;
    this.tamano = tamano;

    const params = new HttpParams()
      .set('pagina', String(this.pagina))
      .set('tamano', String(this.tamano));

    this.http
      .get<unknown>(`${API_URL}/carga-masiva`, {
        params,
        observe: 'response'
      })
      .subscribe({
        next: (resp) => {
          const items = this.normalizarHistorial(resp.body);
          const headerTotal = Number(resp.headers.get('X-Total-Count'));
          this.historialCargas = items;
          this.totalHistorialServidor =
            Number.isFinite(headerTotal) && headerTotal >= 0
              ? headerTotal
              : items.length;
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.errorArchivo = this.resolverMensajeError(
            e,
            'No se pudo cargar el historial de cargas masivas.'
          );
          this.cdr.markForCheck();
        }
      });
  }

  get totalPaginasHistorial(): number {
    return Math.max(1, Math.ceil(this.totalHistorialServidor / this.tamano));
  }

  irAPaginaHistorial(nuevaPagina: number): void {
    if (
      nuevaPagina < 1 ||
      nuevaPagina > this.totalPaginasHistorial ||
      nuevaPagina === this.pagina
    ) {
      return;
    }
    this.cargarHistorial(nuevaPagina, this.tamano);
  }

  cambiarTamanoHistorial(nuevoTamano: number): void {
    if (!Number.isFinite(nuevoTamano) || nuevoTamano <= 0 || nuevoTamano === this.tamano) {
      return;
    }
    this.cargarHistorial(1, nuevoTamano);
  }

  private extraerArreglo(raw: unknown): unknown[] {
    if (Array.isArray(raw)) {
      return raw;
    }
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      for (const clave of ['data', 'items', 'resultados', 'cargas']) {
        if (Array.isArray(obj[clave])) {
          return obj[clave] as unknown[];
        }
      }
    }
    return [];
  }

  private normalizarHistorial(raw: unknown): HistorialCarga[] {
    const lista = this.extraerArreglo(raw);

    return lista.map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const total = Number(obj['totalRegistros'] ?? obj['total'] ?? 0);
      const validos = Number(
        obj['totalCargados'] ?? obj['validos'] ?? obj['registrosValidos'] ?? obj['insertados'] ?? 0
      );
      const rechazados = Number(
        obj['totalRechazados'] ?? obj['rechazados'] ?? obj['registrosRechazados'] ?? obj['errores'] ?? 0
      );

      return {
        id: String(obj['idCarga'] ?? obj['id'] ?? idx + 1),
        archivo: String(obj['nombreArchivo'] ?? obj['archivo'] ?? `Carga #${obj['idCarga'] ?? idx + 1}`),
        fecha: String(obj['fechaCarga'] ?? obj['fecha'] ?? 'Reciente'),
        total: Number.isFinite(total) ? total : 0,
        validos: Number.isFinite(validos) ? validos : 0,
        rechazados: Number.isFinite(rechazados) ? rechazados : 0,
        estado: String(obj['estado'] ?? 'Procesada')
      };
    });
  }

  get ultimaCarga(): HistorialCarga | null {
    return this.historialCargas[0] ?? null;
  }

  get totalRegistrosActual(): number {
    return this.registros.length;
  }

  get totalValidosActual(): number {
    return this.registros.filter(registro => registro.errores.length === 0).length;
  }

  get totalErroresActual(): number {
    return this.registros.filter(registro => registro.errores.length > 0).length;
  }

  get totalResumen(): number {
    if (this.archivoValidado) {
      return this.totalRegistrosActual;
    }
    return this.ultimaCarga?.total ?? 0;
  }

  get validosResumen(): number {
    if (this.archivoValidado) {
      return this.totalValidosActual;
    }
    return this.ultimaCarga?.validos ?? 0;
  }

  get rechazadosResumen(): number {
    if (this.archivoValidado) {
      return this.totalErroresActual;
    }
    return this.ultimaCarga?.rechazados ?? 0;
  }

  get nombreResumen(): string {
    if (this.archivoValidado) {
      return this.nombreArchivo;
    }
    return this.ultimaCarga?.archivo ?? 'Sin cargas registradas';
  }

  get fechaResumen(): string {
    if (this.archivoValidado) {
      return this.fechaAnalisis;
    }
    return this.ultimaCarga?.fecha ?? '—';
  }

  get estadoResumen(): string {
    if (this.archivoValidado) {
      if (this.cargaCompletada) {
        return 'Enviada a la API';
      }
      if (this.totalErroresActual > 0) {
        return 'Validado con observaciones';
      }
      return 'Validado sin observaciones';
    }
    return this.ultimaCarga?.estado ?? 'Historial';
  }

  obtenerEstadoRegistro(registro: RegistroGraduado): string {
    if (registro.errores.length > 0) {
      return 'Rechazado';
    }
    if (this.cargaCompletada) {
      return 'Procesado';
    }
    return 'Apto para carga';
  }

  get registrosFiltrados(): RegistroGraduado[] {
    if (this.soloErrores) {
      return this.registros.filter(registro => registro.errores.length > 0);
    }
    return this.registros;
  }

  get registrosVistaPrevia(): RegistroGraduado[] {
    return this.registrosFiltrados.slice(0, this.limiteVistaPrevia);
  }

  get hayMasRegistros(): boolean {
    return this.registrosFiltrados.length > this.limiteVistaPrevia;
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

  alternarFiltroErrores(): void {
    this.soloErrores = !this.soloErrores;
    this.limiteVistaPrevia = 10;
  }

  mostrarMasRegistros(): void {
    this.limiteVistaPrevia += 50;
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
    this.cerrarConfirmacion();
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  async descargarPlantilla(): Promise<void> {
    this.errorArchivo = '';
    this.mensajeInformativo = '';

    try {
      const encabezados = [
        { type: String, value: 'Nombre completo' },
        { type: String, value: 'Correo' },
        { type: String, value: 'Carnet' },
        { type: String, value: 'Año de graduación' },
        { type: String, value: 'Estado laboral' }
      ];

      const columnas = [
        { width: 34 },
        { width: 32 },
        { width: 18 },
        { width: 22 },
        { width: 28 }
      ];

      const exportarExcel: any = writeExcelFile;
      await exportarExcel([encabezados], {
        sheet: 'Graduados',
        columns: columnas,
        stickyRowsCount: 1,
        fileName: 'plantilla_graduados.xlsx'
      });

      this.mensajeInformativo =
        'Se generó la plantilla Excel. Completa los datos debajo de los encabezados y conserva el formato .xlsx.';
    } catch {
      this.errorArchivo =
        'No se pudo generar la plantilla Excel. Comprueba que las bibliotecas estén instaladas.';
    } finally {
      this.cdr.markForCheck();
    }
  }

  async alSeleccionarArchivo(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.item(0);
    entrada.value = '';

    if (!archivo) {
      return;
    }

    await this.procesarArchivo(archivo);
  }

  permitirSoltar(evento: DragEvent): void {
    evento.preventDefault();
    if (this.procesandoArchivo || this.enviandoCarga) {
      return;
    }
    this.arrastrandoArchivo = true;
  }

  salirArrastre(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastrandoArchivo = false;
  }

  async alSoltarArchivo(evento: DragEvent): Promise<void> {
    evento.preventDefault();
    this.arrastrandoArchivo = false;

    if (this.procesandoArchivo || this.enviandoCarga) {
      return;
    }

    const archivos = evento.dataTransfer?.files;
    if (!archivos || archivos.length === 0) {
      return;
    }

    if (archivos.length > 1) {
      this.errorArchivo = 'Selecciona únicamente un archivo Excel a la vez.';
      return;
    }

    await this.procesarArchivo(archivos[0]);
  }

  private normalizarEncabezado(valor: unknown): string {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  private valorCelda(valor: unknown): string {
    if (valor === null || valor === undefined) {
      return '';
    }
    return String(valor).trim();
  }

  async procesarArchivo(archivo: File): Promise<void> {
    if (this.procesandoArchivo || this.enviandoCarga) {
      return;
    }

    this.errorArchivo = '';
    this.mensajeInformativo = '';
    this.nombreArchivo = '';
    this.fechaAnalisis = '';
    this.archivoValidado = false;
    this.cargaCompletada = false;

    this.registros = [];
    this.soloErrores = false;
    this.limiteVistaPrevia = 10;
    this.cerrarConfirmacion();

    if (!archivo.name.toLowerCase().endsWith('.xlsx')) {
      this.errorArchivo =
        'Formato no permitido. Selecciona un archivo Excel con extensión .xlsx.';
      return;
    }

    if (archivo.size === 0) {
      this.errorArchivo = 'El archivo está vacío. Selecciona otro archivo.';
      return;
    }

    if (archivo.size > this.tamanoMaximo) {
      this.errorArchivo = 'El archivo supera el tamaño máximo de 10 MB.';
      return;
    }

    this.procesandoArchivo = true;
    this.cdr.markForCheck();

    let temporizadorLectura: ReturnType<typeof setTimeout> | undefined;

    try {
      const filas = await Promise.race([
        readSheet(archivo),
        new Promise<never>((_, reject) => {
          temporizadorLectura = setTimeout(() => {
            reject(new Error('Tiempo máximo de lectura superado (15 segundos).'));
          }, 15000);
        })
      ]);

      if (filas.length < 2) {
        this.errorArchivo =
          'El archivo debe contener los encabezados y al menos una fila con datos.';
        return;
      }

      const encabezados = filas[0].map(valor => this.normalizarEncabezado(valor));
      const columnasRequeridas = [
        'nombre completo',
        'correo',
        'carnet',
        'ano de graduacion',
        'estado laboral'
      ];

      const posiciones = columnasRequeridas.map(nombre => encabezados.indexOf(nombre));

      if (posiciones.some(posicion => posicion === -1)) {
        this.errorArchivo =
          'El archivo no contiene las cinco columnas requeridas: Nombre completo, Correo, Carnet, Año de graduación y Estado laboral.';
        return;
      }

      const encabezadosRepetidos = columnasRequeridas.some(
        nombre => encabezados.filter(encabezado => encabezado === nombre).length > 1
      );

      if (encabezadosRepetidos) {
        this.errorArchivo =
          'El archivo contiene encabezados duplicados. Cada columna requerida debe aparecer una sola vez.';
        return;
      }

      const correosEncontrados = new Set<string>();
      const carnetsEncontrados = new Set<string>();
      const resultados: RegistroGraduado[] = [];

      for (let indice = 1; indice < filas.length; indice++) {
        const fila = filas[indice];
        if (!fila) {
          continue;
        }

        const nombre = this.valorCelda(fila[posiciones[0]]);
        const correo = this.valorCelda(fila[posiciones[1]]);
        const carnet = this.valorCelda(fila[posiciones[2]]).toUpperCase();
        const anio = this.valorCelda(fila[posiciones[3]]);
        const estadoLaboral = this.valorCelda(fila[posiciones[4]]);

        if (!nombre && !correo && !carnet && !anio && !estadoLaboral) {
          continue;
        }

        const errores: string[] = [];

        if (nombre.length < 3) {
          errores.push('Nombre completo obligatorio (mínimo 3 caracteres)');
        }

        const correoNormalizado = correo.toLowerCase();
        const formatoCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!formatoCorreo.test(correo)) {
          errores.push('Correo electrónico inválido');
        }

        if (correoNormalizado) {
          if (correosEncontrados.has(correoNormalizado)) {
            errores.push('Correo duplicado dentro del archivo');
          } else {
            correosEncontrados.add(correoNormalizado);
          }
        }

        if (!carnet) {
          errores.push('Carnet obligatorio');
        } else if (!this.formatoCarnet.test(carnet)) {
          errores.push(
            'Carnet inválido: debe contener dos letras y cinco números. Ejemplo: RR23015'
          );
        }

        if (carnet) {
          if (carnetsEncontrados.has(carnet)) {
            errores.push('Carnet duplicado dentro del archivo');
          } else {
            carnetsEncontrados.add(carnet);
          }
        }

        const formatoAnio = /^\d{4}$/;
        const numeroAnio = Number(anio);

        if (
          !formatoAnio.test(anio) ||
          !Number.isInteger(numeroAnio) ||
          numeroAnio < 1950 ||
          numeroAnio > this.anioActual
        ) {
          errores.push(
            `Año de graduación inválido: debe estar entre 1950 y ${this.anioActual}`
          );
        }

        if (!estadoLaboral) {
          errores.push('Estado laboral obligatorio');
        } else if (estadoLaboral.length > 30) {
          errores.push('Estado laboral demasiado largo (máximo 30 caracteres)');
        } else if (![
          'empleado en ti',
          'fuera de ti',
          'emprendedor',
          'buscando empleo',
          'estudiando',
          'empleado',
          'desempleado'
        ].includes(estadoLaboral.trim().toLowerCase())) {
          errores.push('Estado laboral no válido');
        }

        resultados.push({
          fila: indice + 1,
          nombre,
          correo,
          carnet,
          anio,
          estadoLaboral,
          errores
        });
      }

      if (resultados.length > this.maxRegistros) {
        this.errorArchivo =
          `El archivo supera el máximo de ${this.maxRegistros} registros por carga.`;
        return;
      }

      if (resultados.length === 0) {
        this.errorArchivo = 'El archivo no contiene registros de graduados.';
        return;
      }

      this.registros = resultados;
      this.nombreArchivo = archivo.name;
      this.fechaAnalisis = new Date().toLocaleDateString('es-SV', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
      this.archivoValidado = true;

      const validos = this.totalValidosActual;
      const rechazados = this.totalErroresActual;

      this.mensajeInformativo = `Archivo leído y validado: ${validos} ${
        validos === 1 ? 'registro válido' : 'registros válidos'
      } y ${rechazados} ${
        rechazados === 1 ? 'registro rechazado' : 'registros rechazados'
      }.`;
    } catch (error) {
      this.errorArchivo =
        'No fue posible leer el archivo Excel. Comprueba que sea un .xlsx válido y no esté protegido.' +
        (error instanceof Error ? ` Detalle: ${error.message}` : '');
    } finally {
      if (temporizadorLectura !== undefined) {
        clearTimeout(temporizadorLectura);
      }
      this.procesandoArchivo = false;
      this.cdr.markForCheck();
    }
  }

  descargarReporteErrores(): void {
    this.errorArchivo = '';

    if (!this.archivoValidado) {
      this.errorArchivo = 'Selecciona y valida primero un archivo Excel.';
      return;
    }

    const rechazados = this.registros.filter(registro => registro.errores.length > 0);
    if (rechazados.length === 0) {
      this.mensajeInformativo = 'No se encontraron errores en el archivo seleccionado.';
      return;
    }

    const filas: string[][] = [
      [
        'Fila',
        'Nombre completo',
        'Correo',
        'Carnet',
        'Año de graduación',
        'Estado laboral',
        'Errores'
      ],
      ...rechazados.map(registro => [
        String(registro.fila),
        registro.nombre,
        registro.correo,
        registro.carnet,
        registro.anio,
        registro.estadoLaboral,
        registro.errores.join(' | ')
      ])
    ];

    this.generarCSV(filas, 'reporte_errores_graduados.csv');
    this.mensajeInformativo =
      'Se generó el reporte de errores en formato CSV compatible con Excel.';
  }

  descargarReporteResultados(): void {
    this.errorArchivo = '';

    if (!this.archivoValidado) {
      this.errorArchivo = 'Selecciona y valida primero un archivo Excel.';
      return;
    }

    const filas: string[][] = [
      [
        'Fila',
        'Nombre completo',
        'Correo',
        'Carnet',
        'Año de graduación',
        'Estado laboral',
        'Resultado de validación',
        'Estado de carga',
        'Errores'
      ],
      ...this.registros.map(registro => [
        String(registro.fila),
        registro.nombre,
        registro.correo,
        registro.carnet,
        registro.anio,
        registro.estadoLaboral,
        registro.errores.length === 0 ? 'Válido' : 'Rechazado',
        this.obtenerEstadoRegistro(registro),
        registro.errores.length === 0 ? 'Sin errores' : registro.errores.join(' | ')
      ])
    ];

    this.generarCSV(filas, 'reporte_resultados_graduados.csv');
    this.mensajeInformativo =
      'Se generó el reporte completo de registros válidos y rechazados.';
  }

  private generarCSV(filas: string[][], nombre: string): void {
    const contenido =
      '\uFEFFsep=;\r\n' +
      filas.map(fila => fila.map(celda => this.escaparCSV(celda)).join(';')).join('\r\n');

    const archivo = new Blob([contenido], {
      type: 'text/csv;charset=utf-8;'
    });
    this.descargarBlob(archivo, nombre);
  }

  private escaparCSV(valor: string): string {
    const contenido = /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : valor;
    return `"${contenido.replace(/"/g, '""')}"`;
  }

  private descargarBlob(archivo: Blob, nombre: string): void {
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  abrirConfirmacion(): void {
    if (
      !this.archivoValidado ||
      this.totalValidosActual === 0 ||
      this.cargaCompletada ||
      this.procesandoArchivo ||
      this.enviandoCarga
    ) {
      return;
    }
    this.confirmacionAbierta = true;
  }

  cerrarConfirmacion(): void {
    this.confirmacionAbierta = false;
  }

  confirmarCarga(): void {
    if (
      !this.archivoValidado ||
      this.totalValidosActual === 0 ||
      this.cargaCompletada ||
      this.enviandoCarga
    ) {
      this.cerrarConfirmacion();
      return;
    }

    const filas = this.registros.map(r => ({
      fila: r.fila,
      nombre: r.nombre,
      correo: r.correo,
      carnet: r.carnet,
      anio: r.anio,
      estadoLaboral: r.estadoLaboral
    }));

    if (filas.length > this.maxRegistros) {
      this.errorArchivo =
        `El archivo supera el máximo de ${this.maxRegistros} registros por carga.`;
      this.cerrarConfirmacion();
      return;
    }

    this.enviandoCarga = true;
    this.errorArchivo = '';
    this.cdr.markForCheck();

    this.http
      .post<CargaRespuesta>(`${API_URL}/carga-masiva`, { registros: filas })
      .subscribe({
        next: r => {
          this.enviandoCarga = false;
          this.cargaCompletada = true;

          for (const res of r.resultados ?? []) {
            const reg = this.registros.find(g => g.fila === res.fila);
            if (reg && res.errores?.length) {
              reg.errores = Array.from(new Set([...reg.errores, ...res.errores]));
            }
          }

          this.mensajeInformativo =
            `Carga procesada por el servidor: ${r.totalCargados} cargados y ${r.totalRechazados} rechazados.`;
          this.cerrarConfirmacion();
          this.cargarHistorial(1, this.tamano);
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.enviandoCarga = false;
          this.errorArchivo = this.resolverMensajeError(
            e,
            'No se pudo enviar la carga masiva al servidor.'
          );
          this.cerrarConfirmacion();
          this.cdr.markForCheck();
        }
      });
  }

  limpiarAnalisis(): void {
    if (this.procesandoArchivo || this.enviandoCarga) {
      return;
    }

    this.registros = [];
    this.archivoValidado = false;
    this.cargaCompletada = false;
    this.procesandoArchivo = false;
    this.arrastrandoArchivo = false;

    this.nombreArchivo = '';
    this.fechaAnalisis = '';
    this.errorArchivo = '';
    this.mensajeInformativo = '';

    this.soloErrores = false;
    this.limiteVistaPrevia = 10;
    this.cerrarConfirmacion();
  }

  cerrarMensajes(): void {
    this.errorArchivo = '';
    this.mensajeInformativo = '';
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
    this.cerrarConfirmacion();
  }
}