import {
  Component,
  HostListener,
  OnInit,
  OnDestroy,
  ChangeDetectorRef,
  inject
} from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { API_URL } from '../../services/api.config';

type Modalidad = 'Presencial' | 'Híbrido' | 'Remoto';

interface OfertaPublicaApi {
  id: number;
  empresa: string;
  puesto: string;
  area: string;
  ubicacion: string;
  modalidad: string;
  habilidades: string[];
  fechaPublicacion: string;
}

interface OfertaPublica extends OfertaPublicaApi {
  iniciales: string;
  color: string;
  tiempoPublicado: string;
}

interface RespuestaOfertas {
  total: number;
  totalGeneral: number;
  pagina: number;
  tamano: number;
  areas: string[];
  ofertas: OfertaPublicaApi[];
}

@Component({
  selector: 'app-bolsa-trabajo',
  imports: [RouterLink, FormsModule],
  templateUrl: './bolsa-trabajo.html',
  styleUrl: './bolsa-trabajo.css'
})
export class BolsaTrabajo implements OnInit, OnDestroy {

  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  private consulta?: Subscription;

  ofertas: OfertaPublica[] = [];
  areas: string[] = [];

  cargando = true;
  errorGeneral = '';

  pagina = 1;
  tamano = 20;
  totalOfertas = 0;
  totalEncontradas = 0;

  textoBusqueda = '';
  busquedaAplicada = '';
  areaSeleccionada = '';

  modalidadesSeleccionadas: Modalidad[] = [];

  readonly modalidades: Modalidad[] = [
    'Presencial',
    'Híbrido',
    'Remoto'
  ];

  ofertaSeleccionada: OfertaPublica | null = null;

  ngOnInit(): void {
    this.cargarOfertas();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
  }

  get totalPaginas(): number {
    return Math.max(
      1,
      Math.ceil(this.totalEncontradas / this.tamano)
    );
  }

  get ofertasFiltradas(): OfertaPublica[] {
    return this.ofertas;
  }

  get hayFiltrosActivos(): boolean {
    return Boolean(
      this.busquedaAplicada ||
      this.areaSeleccionada ||
      this.modalidadesSeleccionadas.length
    );
  }

  cargarOfertas(pagina = 1): void {

    this.consulta?.unsubscribe();

    this.pagina = pagina;
    this.cargando = true;
    this.errorGeneral = '';
    this.ofertas = [];

    let params = new HttpParams()
      .set('pagina', String(this.pagina))
      .set('tamano', String(this.tamano));

    if (this.busquedaAplicada) {
      params = params.set(
        'busqueda',
        this.busquedaAplicada
      );
    }

    if (this.areaSeleccionada) {
      params = params.set(
        'area',
        this.areaSeleccionada
      );
    }

    if (this.modalidadesSeleccionadas.length) {
      params = params.set(
        'modalidades',
        this.modalidadesSeleccionadas
          .map(m => m === 'Híbrido' ? 'Hibrido' : m)
          .join(',')
      );
    }

    this.consulta = this.http
      .get<RespuestaOfertas>(
        `${API_URL}/ofertas/publicas`,
        { params }
      )
      .subscribe({

        next: respuesta => {

          this.areas = respuesta.areas;
          this.totalOfertas = respuesta.totalGeneral;
          this.totalEncontradas = respuesta.total;

          this.ofertas = respuesta.ofertas.map(o => ({
            ...o,

            modalidad: o.modalidad === 'Hibrido'
              ? 'Híbrido'
              : o.modalidad,

            iniciales: o.empresa
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map(p => p.charAt(0))
              .join('')
              .toUpperCase() || 'EM',

            color: o.id % 2 === 0 ? 'as' : 'ba',

            tiempoPublicado: this.formatearFecha(
              o.fechaPublicacion
            )
          }));

          this.cargando = false;
          this.cdr.markForCheck();
        },

        error: e => {
          this.cargando = false;
          this.totalOfertas = 0;
          this.totalEncontradas = 0;

          this.errorGeneral =
            e.error?.mensaje ||
            'No se pudieron cargar las oportunidades.';

          this.cdr.markForCheck();
        }
      });
  }

  private formatearFecha(fecha: string): string {

    const normalizada = /(?:Z|[+-]\d{2}:\d{2})$/i.test(fecha)
      ? fecha
      : `${fecha}Z`;

    const valor = new Date(normalizada);

    if (Number.isNaN(valor.getTime())) {
      return 'Publicación reciente';
    }

    const dias = Math.max(
      0,
      Math.floor(
        (Date.now() - valor.getTime()) / 86400000
      )
    );

    if (dias === 0) return 'Publicado hoy';
    if (dias === 1) return 'Hace 1 día';

    return `Hace ${dias} días`;
  }

  buscarOfertas(): void {
    this.busquedaAplicada = this.textoBusqueda.trim();
    this.cargarOfertas(1);
  }

  alternarModalidad(modalidad: Modalidad): void {

    this.modalidadesSeleccionadas =
      this.modalidadesSeleccionadas.includes(modalidad)
        ? this.modalidadesSeleccionadas.filter(
            m => m !== modalidad
          )
        : [...this.modalidadesSeleccionadas, modalidad];

    this.cargarOfertas(1);
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.busquedaAplicada = '';
    this.areaSeleccionada = '';
    this.modalidadesSeleccionadas = [];

    this.cargarOfertas(1);
  }

  irAPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas) return;

    this.cargarOfertas(pagina);
  }

  verOferta(oferta: OfertaPublica): void {
    this.ofertaSeleccionada = oferta;
  }

  cerrarOferta(): void {
    this.ofertaSeleccionada = null;
  }

  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {
    this.cerrarOferta();
  }
}