import { crearBandejaNotificaciones } from '../../services/bandeja-notificaciones';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import {
  Experiencia,
  ExperienciaDto,
  Graduado,
  GraduadoPerfilActualizar,
  Proyecto,
  ProyectoDto
} from '../../models/graduado.model';
import { Habilidad } from '../../models/oferta.model';
import { AuthService } from '../../services/auth.service';
import { CvService } from '../../services/cv.service';
import { GraduadosService } from '../../services/graduados.service';
import { OfertasService } from '../../services/ofertas.service';

type TipoRegistro = 'Experiencia' | 'Proyecto';

interface FormularioItem {
  id: number;
  tipo: TipoRegistro;
  // Campos de Experiencia
  cargo: string;
  empresa: string;
  fechaInicio: string;
  fechaFin: string;
  // Campos de Proyecto
  nombreProyecto: string;
  tecnologiasUtilizadas: string;
  urlProyecto: string;
  // Compartido
  descripcion: string;
}

@Component({
  selector: 'app-perfil-graduado',
  imports: [RouterLink, FormsModule],
  templateUrl: './perfil-graduado.html',
  styleUrl: './perfil-graduado.css'
})
export class PerfilGraduado implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly graduadosService = inject(GraduadosService);
  private readonly ofertasService = inject(OfertasService);
  private readonly cvService = inject(CvService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  idGraduado = 0;
  graduado: Graduado | null = null;

  menuAbierto = false;
  notificacionesAbiertas = false;
  readonly bandeja = crearBandejaNotificaciones();
  seguridadAbierta = false;

  cargando = true;
  guardandoPerfil = false;
  subiendoCv = false;
  descargandoCv = false;
  guardandoItem = false;
  guardandoHabilidad = false;

  cambiosPendientes = false;
  mensaje = '';
  errorFormulario = '';
  errorArchivo = '';

  anios: number[] = Array.from(
    { length: new Date().getFullYear() - 1950 + 1 },
    (_, i) => new Date().getFullYear() - i
  );
  readonly estadosAcademicos = ['Graduado', 'Egresado'];
  readonly estadosLaborales = [
    'Empleado en TI',
    'Fuera de TI',
    'Emprendedor',
    'Buscando empleo',
    'Estudiando',
    'Empleado',
    'Desempleado'
  ];

  perfil: GraduadoPerfilActualizar = {
    nombres: '',
    apellidos: '',
    telefono: '',
    anioGraduacion: 2024,
    estadoAcademico: 'Graduado',
    estadoLaboral: 'Buscando empleo',
    areaTrabajo: '',
    ubicacion: '',
    portafolioEnlace: ''
  };

  experiencias: Experiencia[] = [];
  proyectos: Proyecto[] = [];
  habilidades: Habilidad[] = [];
  catalogoHabilidades: Habilidad[] = [];

  editandoHabilidades = false;
  idHabilidadSeleccionada: number | null = null;
  errorHabilidad = '';

  modalItemAbierto = false;
  itemFormulario: FormularioItem = this.itemVacio();
  errorItem = '';
  confirmarEliminacion = false;

  ngOnInit(): void {
    this.bandeja.cargar();
    const sesion = this.authService.sesion();
    if (!sesion || !sesion.usuario.idGraduado) {
      this.router.navigate(['/login']);
      return;
    }

    this.idGraduado = sesion.usuario.idGraduado;
    this.cargarDatos();
  }

  private resolverMensajeError(e: unknown, fallback: string): string {
    const err = e as { error?: { mensaje?: string }; message?: string };
    return err?.error?.mensaje || err?.message || fallback;
  }

  cargarDatos(): void {
    this.cargando = true;
    this.errorFormulario = '';

    forkJoin({
      detalle: this.graduadosService.obtener(this.idGraduado),
      experiencias: this.graduadosService
        .listarExperiencias(this.idGraduado)
        .pipe(catchError(() => of([] as Experiencia[]))),
      proyectos: this.graduadosService
        .listarProyectos(this.idGraduado)
        .pipe(catchError(() => of([] as Proyecto[]))),
      catalogoResp: this.ofertasService
        .catalogoHabilidades(1, 100)
        .pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ detalle, experiencias, proyectos, catalogoResp }) => {
        const g = detalle.graduado;
        this.graduado = g;
        this.habilidades = detalle.habilidades ?? [];
        this.experiencias = experiencias;
        this.proyectos = proyectos;
        this.catalogoHabilidades = Array.isArray(catalogoResp?.body)
          ? catalogoResp.body
          : [];

        if (g.anioGraduacion && !this.anios.includes(g.anioGraduacion)) {
          this.anios = [g.anioGraduacion, ...this.anios].sort((a, b) => b - a);
        }

        this.perfil = {
          nombres: g.nombres ?? '',
          apellidos: g.apellidos ?? '',
          telefono: g.telefono ?? '',
          anioGraduacion: g.anioGraduacion ?? 2024,
          estadoAcademico: g.estadoAcademico ?? 'Graduado',
          estadoLaboral: g.estadoLaboral ?? 'Buscando empleo',
          areaTrabajo: g.areaTrabajo ?? '',
          ubicacion: g.ubicacion ?? '',
          portafolioEnlace: g.portafolioEnlace ?? ''
        };

        this.cambiosPendientes = false;
        this.cargando = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.cargando = false;
        this.errorFormulario = this.resolverMensajeError(
          e,
          'No se pudo cargar la información del perfil.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  get nombreVisible(): string {
    const primerNombre = this.perfil.nombres.trim().split(/\s+/)[0] || '';
    const primerApellido = this.perfil.apellidos.trim().split(/\s+/)[0] || '';
    const combinado = `${primerNombre} ${primerApellido}`.trim();
    return combinado || 'Graduado';
  }

  get iniciales(): string {
    const n = this.perfil.nombres.trim()[0] || '';
    const a = this.perfil.apellidos.trim()[0] || '';
    return (n + a).toUpperCase() || 'GR';
  }

  get cvNombreActual(): string {
    const ruta = this.graduado?.cvAdjunto;
    if (!ruta) return '';
    return ruta.split(/[\\/]/).pop() || 'CV_Graduado.pdf';
  }

  get habilidadesDisponibles(): Habilidad[] {
    const asignadas = new Set(this.habilidades.map(h => h.idHabilidad));
    return this.catalogoHabilidades.filter(h => !asignadas.has(h.idHabilidad));
  }

  get porcentajePerfil(): number {
    const campos = [
      this.perfil.nombres,
      this.perfil.apellidos,
      this.perfil.telefono,
      this.perfil.ubicacion,
      this.perfil.estadoAcademico,
      this.perfil.estadoLaboral,
      this.perfil.areaTrabajo,
      this.perfil.portafolioEnlace ?? '',
      this.graduado?.cvAdjunto ?? ''
    ];

    const completados = campos.filter(v => typeof v === 'string' && v.trim()).length;
    const extras =
      Number(this.experiencias.length > 0) +
      Number(this.proyectos.length > 0) +
      Number(this.habilidades.length > 0);

    return Math.round(((completados + extras) / (campos.length + 3)) * 100);
  }

  marcarPendiente(): void {
    this.cambiosPendientes = true;
    this.mensaje = '';
    this.errorFormulario = '';
  }

  guardarCambios(): void {
    if (this.guardandoPerfil || !this.idGraduado) return;

    const nombres = this.perfil.nombres.trim().replace(/\s+/g, ' ');
    const apellidos = this.perfil.apellidos.trim().replace(/\s+/g, ' ');
    const telefono = this.perfil.telefono.trim();
    const areaTrabajo = this.perfil.areaTrabajo.trim().replace(/\s+/g, ' ');
    const ubicacion = this.perfil.ubicacion.trim().replace(/\s+/g, ' ');
    const portafolio = (this.perfil.portafolioEnlace ?? '').trim();

    if (!nombres || !apellidos || !telefono || !areaTrabajo || !ubicacion) {
      this.errorFormulario =
        'Completa nombres, apellidos, teléfono, área de trabajo y ubicación.';
      return;
    }

    if (
      !/^[+\d\s()-]+$/.test(telefono) ||
      telefono.replace(/\D/g, '').length < 8
    ) {
      this.errorFormulario =
        'Escribe un número de teléfono válido (mínimo 8 dígitos).';
      return;
    }

    const payload: GraduadoPerfilActualizar = {
      nombres,
      apellidos,
      telefono,
      anioGraduacion: Number(this.perfil.anioGraduacion),
      estadoAcademico: this.perfil.estadoAcademico,
      estadoLaboral: this.perfil.estadoLaboral,
      areaTrabajo,
      ubicacion,
      portafolioEnlace: portafolio ? portafolio : null
    };

    this.guardandoPerfil = true;
    this.errorFormulario = '';
    this.mensaje = '';

    this.graduadosService.actualizar(this.idGraduado, payload).subscribe({
      next: (actualizado) => {
        this.graduado = actualizado;
        this.perfil = {
          ...payload,
          portafolioEnlace: actualizado.portafolioEnlace ?? ''
        };
        this.cambiosPendientes = false;
        this.guardandoPerfil = false;
        this.mensaje = 'Los cambios de tu perfil se guardaron correctamente.';
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.guardandoPerfil = false;
        this.errorFormulario = this.resolverMensajeError(
          e,
          'No se pudieron guardar los cambios en el perfil.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  // EXPERIENCIAS Y PROYECTOS
  private itemVacio(tipo: TipoRegistro = 'Experiencia'): FormularioItem {
    return {
      id: 0,
      tipo,
      cargo: '',
      empresa: '',
      fechaInicio: '',
      fechaFin: '',
      nombreProyecto: '',
      tecnologiasUtilizadas: '',
      urlProyecto: '',
      descripcion: ''
    };
  }

  agregarExperiencia(): void {
    this.itemFormulario = this.itemVacio('Experiencia');
    this.errorItem = '';
    this.confirmarEliminacion = false;
    this.modalItemAbierto = true;
  }

  editarExperiencia(exp: Experiencia): void {
    this.itemFormulario = {
      id: exp.idExperiencia,
      tipo: 'Experiencia',
      cargo: exp.cargo,
      empresa: exp.empresa,
      fechaInicio: exp.fechaInicio,
      fechaFin: exp.fechaFin ?? '',
      nombreProyecto: '',
      tecnologiasUtilizadas: '',
      urlProyecto: '',
      descripcion: exp.descripcion
    };
    this.errorItem = '';
    this.confirmarEliminacion = false;
    this.modalItemAbierto = true;
  }

  editarProyecto(proy: Proyecto): void {
    this.itemFormulario = {
      id: proy.idProyecto,
      tipo: 'Proyecto',
      cargo: '',
      empresa: '',
      fechaInicio: '',
      fechaFin: '',
      nombreProyecto: proy.nombreProyecto,
      tecnologiasUtilizadas: proy.tecnologiasUtilizadas,
      urlProyecto: proy.urlProyecto ?? '',
      descripcion: proy.descripcion
    };
    this.errorItem = '';
    this.confirmarEliminacion = false;
    this.modalItemAbierto = true;
  }

  guardarItem(): void {
    if (this.guardandoItem) return;
    this.errorItem = '';

    if (this.itemFormulario.tipo === 'Experiencia') {
      const cargo = this.itemFormulario.cargo.trim();
      const empresa = this.itemFormulario.empresa.trim();
      const fechaInicio = this.itemFormulario.fechaInicio.trim();
      const fechaFin = this.itemFormulario.fechaFin.trim();
      const descripcion = this.itemFormulario.descripcion.trim();

      if (!cargo || !empresa || !fechaInicio || !descripcion) {
        this.errorItem =
          'Completa el cargo, la empresa, la fecha de inicio y la descripción.';
        return;
      }

      const dto: ExperienciaDto = {
        cargo,
        empresa,
        fechaInicio,
        fechaFin: fechaFin ? fechaFin : null,
        descripcion
      };

      this.guardandoItem = true;
      const peticion =
        this.itemFormulario.id === 0
          ? this.graduadosService.crearExperiencia(this.idGraduado, dto)
          : this.graduadosService.actualizarExperiencia(
              this.idGraduado,
              this.itemFormulario.id,
              dto
            );

      peticion.subscribe({
        next: (guardada) => {
          if (this.itemFormulario.id === 0) {
            this.experiencias = [...this.experiencias, guardada];
          } else {
            this.experiencias = this.experiencias.map(e =>
              e.idExperiencia === guardada.idExperiencia ? guardada : e
            );
          }
          this.guardandoItem = false;
          this.mensaje = 'Experiencia guardada correctamente.';
          this.cerrarItem();
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.guardandoItem = false;
          this.errorItem = this.resolverMensajeError(
            e,
            'No se pudo guardar la experiencia.'
          );
          this.cdr.markForCheck();
        }
      });
    } else {
      const nombreProyecto = this.itemFormulario.nombreProyecto.trim();
      const tecnologiasUtilizadas = this.itemFormulario.tecnologiasUtilizadas.trim();
      const urlProyecto = this.itemFormulario.urlProyecto.trim();
      const descripcion = this.itemFormulario.descripcion.trim();

      if (!nombreProyecto || !tecnologiasUtilizadas || !descripcion) {
        this.errorItem =
          'Completa el nombre del proyecto, las tecnologías y la descripción.';
        return;
      }

      const dto: ProyectoDto = {
        nombreProyecto,
        tecnologiasUtilizadas,
        urlProyecto: urlProyecto ? urlProyecto : null,
        descripcion
      };

      this.guardandoItem = true;
      const peticion =
        this.itemFormulario.id === 0
          ? this.graduadosService.crearProyecto(this.idGraduado, dto)
          : this.graduadosService.actualizarProyecto(
              this.idGraduado,
              this.itemFormulario.id,
              dto
            );

      peticion.subscribe({
        next: (guardado) => {
          if (this.itemFormulario.id === 0) {
            this.proyectos = [...this.proyectos, guardado];
          } else {
            this.proyectos = this.proyectos.map(p =>
              p.idProyecto === guardado.idProyecto ? guardado : p
            );
          }
          this.guardandoItem = false;
          this.mensaje = 'Proyecto guardado correctamente.';
          this.cerrarItem();
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.guardandoItem = false;
          this.errorItem = this.resolverMensajeError(
            e,
            'No se pudo guardar el proyecto.'
          );
          this.cdr.markForCheck();
        }
      });
    }
  }

  eliminarItem(): void {
    if (this.itemFormulario.id === 0 || this.guardandoItem) return;

    if (!this.confirmarEliminacion) {
      this.confirmarEliminacion = true;
      return;
    }

    this.guardandoItem = true;
    const idEliminar = this.itemFormulario.id;

    if (this.itemFormulario.tipo === 'Experiencia') {
      this.graduadosService.eliminarExperiencia(this.idGraduado, idEliminar).subscribe({
        next: () => {
          this.experiencias = this.experiencias.filter(
            e => e.idExperiencia !== idEliminar
          );
          this.guardandoItem = false;
          this.mensaje = 'Experiencia eliminada.';
          this.cerrarItem();
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.guardandoItem = false;
          this.errorItem = this.resolverMensajeError(
            e,
            'No se pudo eliminar la experiencia.'
          );
          this.cdr.markForCheck();
        }
      });
    } else {
      this.graduadosService.eliminarProyecto(this.idGraduado, idEliminar).subscribe({
        next: () => {
          this.proyectos = this.proyectos.filter(p => p.idProyecto !== idEliminar);
          this.guardandoItem = false;
          this.mensaje = 'Proyecto eliminado.';
          this.cerrarItem();
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.guardandoItem = false;
          this.errorItem = this.resolverMensajeError(
            e,
            'No se pudo eliminar el proyecto.'
          );
          this.cdr.markForCheck();
        }
      });
    }
  }

  cerrarItem(): void {
    this.modalItemAbierto = false;
    this.confirmarEliminacion = false;
    this.errorItem = '';
  }

  // HABILIDADES
  agregarHabilidad(): void {
    if (this.guardandoHabilidad) return;
    const idHabilidad = Number(this.idHabilidadSeleccionada);

    if (!idHabilidad) {
      this.errorHabilidad = 'Selecciona una habilidad del catálogo.';
      return;
    }

    const habilidadObj = this.catalogoHabilidades.find(
      h => h.idHabilidad === idHabilidad
    );
    if (!habilidadObj) return;

    this.guardandoHabilidad = true;
    this.errorHabilidad = '';

    this.graduadosService.asignarHabilidad(this.idGraduado, idHabilidad).subscribe({
      next: () => {
        this.habilidades = [...this.habilidades, habilidadObj];
        this.idHabilidadSeleccionada = null;
        this.guardandoHabilidad = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.guardandoHabilidad = false;
        this.errorHabilidad = this.resolverMensajeError(
          e,
          'No se pudo asignar la habilidad.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  quitarHabilidad(habilidad: Habilidad): void {
    if (this.guardandoHabilidad) return;
    this.guardandoHabilidad = true;
    this.errorHabilidad = '';

    this.graduadosService
      .quitarHabilidad(this.idGraduado, habilidad.idHabilidad)
      .subscribe({
        next: () => {
          this.habilidades = this.habilidades.filter(
            h => h.idHabilidad !== habilidad.idHabilidad
          );
          this.guardandoHabilidad = false;
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.guardandoHabilidad = false;
          this.errorHabilidad = this.resolverMensajeError(
            e,
            'No se pudo quitar la habilidad.'
          );
          this.cdr.markForCheck();
        }
      });
  }

  // CURRÍCULUM EN PDF
  seleccionarCv(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';

    if (!archivo || this.subiendoCv) return;

    if (
      !(
        archivo.type === 'application/pdf' ||
        archivo.name.toLowerCase().endsWith('.pdf')
      ) ||
      archivo.size > 5 * 1024 * 1024
    ) {
      this.errorArchivo =
        'El CV debe estar en formato PDF y pesar como máximo 5 MB.';
      return;
    }

    this.subiendoCv = true;
    this.errorArchivo = '';
    this.mensaje = '';

    this.cvService.subir(archivo).subscribe({
      next: (resp) => {
        if (this.graduado) {
          this.graduado = {
            ...this.graduado,
            cvAdjunto: resp.cvAdjunto || archivo.name
          };
        }
        this.subiendoCv = false;
        this.mensaje =
          resp.mensaje || 'Tu currículum en PDF se subió correctamente.';
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.subiendoCv = false;
        this.errorArchivo = this.resolverMensajeError(
          e,
          'No se pudo subir el archivo PDF.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  descargarCv(): void {
    if (this.descargandoCv || !this.graduado?.cvAdjunto) return;
    this.descargandoCv = true;
    this.errorArchivo = '';

    this.cvService.descargarPropio().subscribe({
      next: (blob) => {
        this.cvService.guardarBlobComoArchivo(
          blob,
          this.cvNombreActual || 'cv.pdf'
        );
        this.descargandoCv = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.descargandoCv = false;
        this.errorArchivo = this.resolverMensajeError(
          e,
          'No se pudo descargar el currículum.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  // MENÚ, SESIÓN Y VENTANAS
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

    if (this.notificacionesAbiertas) {
      this.bandeja.cargar();
    }
  }

  abrirSeguridad(): void {
    this.seguridadAbierta = true;
    this.cerrarMenu();
    this.notificacionesAbiertas = false;
  }

  cerrarSeguridad(): void {
    this.seguridadAbierta = false;
  }

  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {
    this.cerrarMenu();
    this.notificacionesAbiertas = false;
    this.cerrarItem();
    this.cerrarSeguridad();
  }
}