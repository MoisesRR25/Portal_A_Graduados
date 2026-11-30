import { crearBandejaNotificaciones } from '../../services/bandeja-notificaciones';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Habilidad } from '../../models/oferta.model';
import { AuthService } from '../../services/auth.service';
import { FiltrosGraduadosApi, GraduadosService } from '../../services/graduados.service';
import { OfertasService } from '../../services/ofertas.service';

export interface PerfilGraduadoBusqueda {
  idGraduado?: number;
  nombre: string;
  areaTrabajo: string;
  ubicacion: string;
  habilidades: string[];
  iniciales: string;
  color: 'pink' | 'blue' | 'purple' | 'green';
}

@Component({
  selector: 'app-buscar-perfiles',
  imports: [RouterLink, FormsModule],
  templateUrl: './buscar-perfiles.html',
  styleUrl: './buscar-perfiles.css'
})
export class BuscarPerfiles implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly graduadosService = inject(GraduadosService);
  private readonly ofertasService = inject(OfertasService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  correoEmpresa = '';

  menuAbierto = false;
  notificacionesAbiertas = false;
  readonly bandeja = crearBandejaNotificaciones();
  seguridadAbierta = false;

  cargando = true;
  errorGeneral = '';

  // Paginación y total en servidor
  pagina = 1;
  tamano = 20;
  totalPerfilesServidor = 0;

  // Filtros RF-10: busqueda, areaTrabajo, ubicacion, habilidad
  textoBusqueda = '';
  filtroArea = '';
  filtroUbicacion = '';
  filtroHabilidad = '';

  perfilSeleccionado: PerfilGraduadoBusqueda | null = null;
  perfiles: PerfilGraduadoBusqueda[] = [];
  catalogoHabilidades: Habilidad[] = [];

  readonly ubicaciones: string[] = [
    'Ahuachapán',
    'Santa Ana',
    'Sonsonate',
    'Chalatenango',
    'La Libertad',
    'San Salvador',
    'Cuscatlán',
    'La Paz',
    'Cabañas',
    'San Vicente',
    'Usulután',
    'San Miguel',
    'Morazán',
    'La Unión'
  ];

  private readonly coloresAvatar: Array<'pink' | 'blue' | 'purple' | 'green'> = [
    'pink',
    'blue',
    'purple',
    'green'
  ];

  ngOnInit(): void {
    this.bandeja.cargar();
    const sesion = this.authService.sesion();
    if (!sesion || !sesion.usuario.idEmpresa) {
      this.router.navigate(['/login']);
      return;
    }

    this.correoEmpresa = sesion.usuario.correo;
    this.cargarHabilidadesCatalogo();
    this.buscarPerfiles(this.pagina, this.tamano);
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.totalPerfilesServidor / this.tamano));
  }

  private cargarHabilidadesCatalogo(): void {
    this.ofertasService
      .catalogoHabilidades(1, 100)
      .pipe(catchError(() => of(null)))
      .subscribe({
        next: (resp) => {
          this.catalogoHabilidades = Array.isArray(resp?.body) ? resp.body : [];
          this.cdr.markForCheck();
        }
      });
  }

  buscarPerfiles(pagina = 1, tamano = this.tamano): void {
    this.pagina = pagina;
    this.tamano = tamano;
    this.cargando = true;
    this.errorGeneral = '';

    const filtros: FiltrosGraduadosApi = {
      pagina: this.pagina,
      tamano: this.tamano
    };

    if (this.textoBusqueda.trim()) {
      filtros['busqueda'] = this.textoBusqueda.trim();
    }
    if (this.filtroArea.trim()) {
      filtros['areaTrabajo'] = this.filtroArea.trim();
    }
    if (this.filtroUbicacion.trim()) {
      filtros['ubicacion'] = this.filtroUbicacion.trim();
    }
    if (this.filtroHabilidad.trim()) {
      filtros['habilidad'] = this.filtroHabilidad.trim();
    }

    this.graduadosService.buscar(filtros).subscribe({
      next: (resp) => {
        const lista = Array.isArray(resp?.body) ? resp.body : [];
        const headerTotal = Number(resp?.headers.get('X-Total-Count'));
        this.totalPerfilesServidor =
          Number.isFinite(headerTotal) && headerTotal >= 0
            ? headerTotal
            : lista.length;

        this.perfiles = lista.map((item, idx) => this.mapearPerfil(item, idx));
        this.cargando = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.cargando = false;
        this.errorGeneral =
          e.error?.mensaje || 'No se pudieron buscar los perfiles de graduados.';
        this.cdr.markForCheck();
      }
    });
  }

  irAPagina(nuevaPagina: number): void {
    if (nuevaPagina < 1 || nuevaPagina > this.totalPaginas || nuevaPagina === this.pagina) {
      return;
    }
    this.buscarPerfiles(nuevaPagina, this.tamano);
  }

  cambiarTamano(nuevoTamano: number): void {
    if (!Number.isFinite(nuevoTamano) || nuevoTamano <= 0 || nuevoTamano === this.tamano) {
      return;
    }
    this.buscarPerfiles(1, nuevoTamano);
  }

  private mapearPerfil(raw: unknown, indice: number): PerfilGraduadoBusqueda {
    const obj = (raw ?? {}) as Record<string, unknown>;

    const nombreCompuesto = `${String(obj['nombres'] ?? '')} ${String(obj['apellidos'] ?? '')}`.trim();
    const nombre =
      (typeof obj['nombre'] === 'string' && obj['nombre'].trim()) ||
      (typeof obj['nombreCompleto'] === 'string' && obj['nombreCompleto'].trim()) ||
      nombreCompuesto ||
      'Graduado';

    const partes = nombre.split(/\s+/).filter(Boolean);
    const iniciales =
      partes.length >= 2
        ? (partes[0][0] + partes[partes.length - 1][0]).toUpperCase()
        : (partes[0]?.slice(0, 2) || 'GR').toUpperCase();

    const areaTrabajo =
      (typeof obj['areaTrabajo'] === 'string' && obj['areaTrabajo'].trim()) ||
      (typeof obj['area'] === 'string' && obj['area'].trim()) ||
      'No especificada';

    const ubicacion =
      (typeof obj['ubicacion'] === 'string' && obj['ubicacion'].trim()) ||
      'No especificada';

    const habRaw = obj['habilidades'];
    const habilidades = Array.isArray(habRaw)
      ? habRaw
          .map(h =>
            typeof h === 'string'
              ? h.trim()
              : String((h as Record<string, unknown>)['nombreHabilidad'] ?? '').trim()
          )
          .filter(Boolean)
      : [];

    const idGraduado =
      typeof obj['idGraduado'] === 'number' ? obj['idGraduado'] : undefined;

    return {
      idGraduado,
      nombre,
      areaTrabajo,
      ubicacion,
      habilidades,
      iniciales,
      color: this.coloresAvatar[indice % this.coloresAvatar.length]
    };
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.filtroArea = '';
    this.filtroUbicacion = '';
    this.filtroHabilidad = '';
    this.buscarPerfiles(1, this.tamano);
  }

  verPerfil(perfil: PerfilGraduadoBusqueda): void {
    this.perfilSeleccionado = perfil;
    this.cerrarNotificaciones();
  }

  cerrarPerfil(): void {
    this.perfilSeleccionado = null;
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
    this.cerrarPerfil();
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
    this.cerrarPerfil();
  }
}