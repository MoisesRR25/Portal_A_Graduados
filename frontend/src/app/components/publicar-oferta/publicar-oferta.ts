import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, from, of } from 'rxjs';
import { Habilidad, ModalidadApi, Oferta, OfertaEdicion } from '../../models/oferta.model';
import { API_URL } from '../../services/api.config';
import { AuthService } from '../../services/auth.service';
import { OfertasService } from '../../services/ofertas.service';

@Component({
  selector: 'app-publicar-oferta',
  imports: [RouterLink, FormsModule],
  templateUrl: './publicar-oferta.html',
  styleUrl: './publicar-oferta.css'
})
export class PublicarOferta implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private ofertasService = inject(OfertasService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  idEmpresa = 0;
  correoEmpresa = '';

  // Menú lateral y paneles
  menuAbierto = false;
  notificacionesAbiertas = false;
  seguridadAbierta = false;

  // Vista previa y estados de envío
  vistaPreviaAbierta = false;
  cargandoCatalogo = true;
  publicando = false;

  // Catálogo real de habilidades
  catalogoHabilidades: Habilidad[] = [];
  habilidadSeleccionadaId: number | '' = '';
  habilidadesSeleccionadas: Habilidad[] = [];

  // Datos del formulario
  tituloOferta = '';
  areaOferta = '';
  tipoContrato = 'tiempo-completo';
  ubicacionOferta = '';
  modalidadOferta: ModalidadApi = 'Hibrido';

  // Rango salarial opcional
  salarioMinimo: number | null = null;
  salarioMaximo: number | null = null;

  descripcionOferta = '';
  requisitosOferta = '';

  // Fecha y plazas
  fechaLimite = '';
  plazasDisponibles: number | null = 1;

  // Clasificación
  recienGraduados = false;
  sinExperiencia = false;
  pasantia = false;

  // Mensajes
  errorGeneral = '';
  mensajeInformativo = '';

  readonly fechaMinima = this.obtenerFechaLocal();

  ngOnInit(): void {
    const sesion = this.authService.sesion();
    if (!sesion || !sesion.usuario.idEmpresa) {
      this.router.navigate(['/login']);
      return;
    }

    this.idEmpresa = sesion.usuario.idEmpresa;
    this.correoEmpresa = sesion.usuario.correo;
    this.cargarCatalogoHabilidades();
  }

  cargarCatalogoHabilidades(): void {
    this.cargandoCatalogo = true;

    this.http
      .get<Habilidad[]>(`${API_URL}/habilidades`)
      .pipe(catchError(() => of([] as Habilidad[])))
      .subscribe({
        next: (lista) => {
          this.catalogoHabilidades = Array.isArray(lista) ? lista : [];
          this.cargandoCatalogo = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.catalogoHabilidades = [];
          this.cargandoCatalogo = false;
          this.cdr.markForCheck();
        }
      });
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

  private obtenerFechaLocal(): string {
    const fecha = new Date();
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
  }

  private finDeDiaLocalIso(fechaInput: string): string {
    const [y, m, d] = fechaInput.split('-').map(Number);
    if (!y || !m || !d) return fechaInput;
    return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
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

  abrirSeguridad(): void {
    this.seguridadAbierta = true;
    this.cerrarMenu();
    this.cerrarNotificaciones();
    this.cerrarVistaPrevia();
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  agregarHabilidadSeleccionada(): void {
    this.errorGeneral = '';
    const id = Number(this.habilidadSeleccionadaId);
    if (!id) return;

    const hab = this.catalogoHabilidades.find(h => h.idHabilidad === id);
    if (!hab) return;

    if (this.habilidadesSeleccionadas.some(item => item.idHabilidad === hab.idHabilidad)) {
      this.errorGeneral = 'Esa habilidad ya está agregada.';
      return;
    }

    if (this.habilidadesSeleccionadas.length >= 15) {
      this.errorGeneral = 'Puedes agregar un máximo de 15 habilidades.';
      return;
    }

    this.habilidadesSeleccionadas = [...this.habilidadesSeleccionadas, hab];
    this.habilidadSeleccionadaId = '';
  }

  quitarHabilidad(idHabilidad: number): void {
    this.habilidadesSeleccionadas = this.habilidadesSeleccionadas.filter(
      item => item.idHabilidad !== idHabilidad
    );
  }

  get errorRangoSalarial(): string {
    const minimo = this.salarioMinimo;
    const maximo = this.salarioMaximo;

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

  get rangoSalarial(): string {
    if (this.errorRangoSalarial) {
      return 'Rango salarial inválido';
    }

    if (this.salarioMinimo === null || this.salarioMaximo === null) {
      return 'No especificado';
    }

    return `$${this.salarioMinimo.toFixed(2)} - $${this.salarioMaximo.toFixed(2)}`;
  }

  get requiereRevisionPorSalario(): boolean {
    return this.salarioMinimo === null && this.salarioMaximo === null;
  }

  get clasificaciones(): string[] {
    const seleccionadas: string[] = [];
    if (this.recienGraduados) seleccionadas.push('Recién graduados');
    if (this.sinExperiencia) seleccionadas.push('Sin experiencia');
    if (this.pasantia) seleccionadas.push('Pasantía');
    return seleccionadas;
  }

  get clasificacionNormalizada(): string {
    const base = this.clasificaciones[0] || this.nombreContrato;
    return base.slice(0, 30);
  }

  get nombreArea(): string {
    const areas: Record<string, string> = {
      desarrollo: 'Desarrollo de software',
      datos: 'Datos y analítica',
      infraestructura: 'Infraestructura y redes',
      soporte: 'Soporte técnico'
    };
    return areas[this.areaOferta] ?? this.areaOferta;
  }

  get nombreContrato(): string {
    const contratos: Record<string, string> = {
      'tiempo-completo': 'Tiempo completo',
      'medio-tiempo': 'Medio tiempo',
      pasantia: 'Pasantía',
      proyecto: 'Por proyecto'
    };
    return contratos[this.tipoContrato] ?? this.tipoContrato;
  }

  get nombreModalidad(): string {
    const modalidades: Record<string, string> = {
      Hibrido: 'Híbrido',
      Presencial: 'Presencial',
      Remoto: 'Remoto'
    };
    return modalidades[this.modalidadOferta] ?? this.modalidadOferta;
  }

  private construirPayloadOferta(): OfertaEdicion & { idEmpresa: number } {
    const rangoSalarial =
      this.salarioMinimo !== null && this.salarioMaximo !== null
        ? `$${this.salarioMinimo.toFixed(2)} - $${this.salarioMaximo.toFixed(2)}`
        : null;

    const detallesExtra: string[] = [];
    detallesExtra.push(`Tipo de contrato: ${this.nombreContrato}`);
    if (this.plazasDisponibles !== null) {
      detallesExtra.push(`Plazas disponibles: ${this.plazasDisponibles}`);
    }
    if (this.clasificaciones.length > 0) {
      detallesExtra.push(`Clasificación: ${this.clasificaciones.join(', ')}`);
    }

    const descripcionCompleta = `${this.descripcionOferta.trim()}\n\n${detallesExtra.join(' · ')}`.trim();
    const descripcionCorta = this.descripcionOferta.trim().slice(0, 240);

    return {
      idEmpresa: this.idEmpresa,
      cargo: this.tituloOferta.trim(),
      area: this.nombreArea,
      ubicacion: this.ubicacionOferta.trim(),
      descripcionCorta,
      descripcion: descripcionCompleta,
      requisitos: this.requisitosOferta.trim(),
      rangoSalarial,
      modalidad: this.modalidadOferta,
      clasificacionOportunidad: this.clasificacionNormalizada,
      fechaCierre: this.finDeDiaLocalIso(this.fechaLimite)
    };
  }

  revisarOferta(formulario: NgForm): void {
    this.errorGeneral = '';
    this.mensajeInformativo = '';

    formulario.control.markAllAsTouched();

    if (this.errorRangoSalarial) {
      this.errorGeneral = this.errorRangoSalarial;
      return;
    }

    if (formulario.invalid) {
      this.errorGeneral = 'Revisa los campos obligatorios del formulario.';
      return;
    }

    if (
      this.tituloOferta.trim().length < 5 ||
      this.ubicacionOferta.trim().length < 2 ||
      this.descripcionOferta.trim().length < 20 ||
      this.requisitosOferta.trim().length < 10
    ) {
      this.errorGeneral =
        'Completa el título, la ubicación, la descripción y los requisitos con información válida.';
      return;
    }

    if (!this.fechaLimite || this.fechaLimite < this.fechaMinima) {
      this.errorGeneral = 'Selecciona una fecha límite válida que no haya pasado.';
      return;
    }

    if (
      this.plazasDisponibles === null ||
      !Number.isInteger(this.plazasDisponibles) ||
      this.plazasDisponibles < 1 ||
      this.plazasDisponibles > 999
    ) {
      this.errorGeneral = 'Las plazas disponibles deben estar entre 1 y 999.';
      return;
    }

    this.vistaPreviaAbierta = true;
    this.cerrarNotificaciones();
  }

  cerrarVistaPrevia(): void {
    this.vistaPreviaAbierta = false;
  }

  confirmarPublicacion(): void {
    if (this.publicando) return;

    this.publicando = true;
    this.errorGeneral = '';

    const payload = this.construirPayloadOferta();

    this.ofertasService.crear(payload).subscribe({
      next: (ofertaCreada) => {
        const idOferta = ofertaCreada.idOferta;

        if (!idOferta || this.habilidadesSeleccionadas.length === 0) {
          this.finalizarPublicacion(ofertaCreada);
          return;
        }

        const peticionesHabilidades = this.habilidadesSeleccionadas.map(hab =>
          this.asociarHabilidadOferta(idOferta, hab.idHabilidad).pipe(
            catchError(() => of(null))
          )
        );

        forkJoin(peticionesHabilidades).subscribe({
          next: () => this.finalizarPublicacion(ofertaCreada),
          error: () => this.finalizarPublicacion(ofertaCreada)
        });
      },
      error: (e) => {
        this.publicando = false;
        this.vistaPreviaAbierta = false;
        this.errorGeneral =
          e.error?.mensaje || 'No se pudo publicar la oferta en el servidor.';
        this.cdr.markForCheck();
      }
    });
  }

  private asociarHabilidadOferta(idOferta: number, idHabilidad: number) {
    return from(
      this.asociarHabilidadPromise(idOferta, idHabilidad)
    );
  }

  private asociarHabilidadPromise(idOferta: number, idHabilidad: number): Promise<unknown> {
    return new Promise((resolve) => {
      this.http
        .put(`${API_URL}/ofertas/${idOferta}/habilidades/${idHabilidad}`, {})
        .pipe(catchError(() => of(null)))
        .subscribe((res) => resolve(res));
    });
  }

  private finalizarPublicacion(ofertaCreada: Oferta): void {
    this.publicando = false;
    this.vistaPreviaAbierta = false;
    const etiquetaEstado =
      ofertaCreada.estado === 'En revision'
        ? 'Pendiente de revisión'
        : ofertaCreada.estado === 'Publicada'
          ? 'Activa / Publicada'
          : ofertaCreada.estado;

    this.mensajeInformativo = `Oferta «${ofertaCreada.cargo}» registrada con estado: ${etiquetaEstado}.`;
    this.cdr.markForCheck();
    this.router.navigate(['/mis-ofertas-empresa']);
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
    this.cerrarVistaPrevia();
  }
}