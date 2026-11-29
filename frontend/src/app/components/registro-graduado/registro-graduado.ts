import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Graduado, RegistroGraduadoDto } from '../../models/graduado.model';
import { GraduadosService } from '../../services/graduados.service';

@Component({
  selector: 'app-registro-graduado',
  imports: [RouterLink, FormsModule],
  templateUrl: './registro-graduado.html',
  styleUrl: './registro-graduado.css'
})
export class RegistroGraduado {
  private graduadosService = inject(GraduadosService);
  private cdr = inject(ChangeDetectorRef);

  readonly anioActual = new Date().getFullYear();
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

  // Campos del contrato RegistroGraduadoDto.
  nombres = '';
  apellidos = '';
  correo = '';
  contrasena = '';
  telefono = '';
  anioGraduacion: number | null = null;
  estadoAcademico = 'Graduado';
  estadoLaboral = 'Buscando empleo';
  areaTrabajo = '';
  ubicacion = '';
  portafolioEnlace = '';
  consentimiento = false;

  // Estado de la petición y respuesta.
  cargando = false;
  registroCompletado = false;
  graduadoRegistrado: Graduado | null = null;
  errorGeneral = '';

  registrarGraduado(formulario: NgForm): void {
    this.errorGeneral = '';
    formulario.control.markAllAsTouched();

    if (formulario.invalid || this.cargando) {
      return;
    }

    const nombresLimpios = this.nombres.trim().replace(/\s+/g, ' ');
    const apellidosLimpios = this.apellidos.trim().replace(/\s+/g, ' ');
    const correoLimpio = this.correo.trim().toLowerCase();
    const telefonoLimpio = this.telefono.trim();
    const areaLimpia = this.areaTrabajo.trim().replace(/\s+/g, ' ');
    const ubicacionLimpia = this.ubicacion.trim().replace(/\s+/g, ' ');
    const portafolioLimpio = this.portafolioEnlace.trim();
    const anioNumerico = Number(this.anioGraduacion);

    if (nombresLimpios.length < 2 || apellidosLimpios.length < 2) {
      this.errorGeneral = 'Ingresa tus nombres y apellidos completos.';
      return;
    }

    if (
      !/^[+\d\s()-]+$/.test(telefonoLimpio) ||
      telefonoLimpio.replace(/\D/g, '').length < 8
    ) {
      this.errorGeneral = 'Ingresa un número de teléfono válido (mínimo 8 dígitos).';
      return;
    }

    if (!Number.isInteger(anioNumerico) || anioNumerico < 1950 || anioNumerico > this.anioActual) {
      this.errorGeneral = 'Ingresa un año de graduación válido.';
      return;
    }

    const payload: RegistroGraduadoDto = {
      nombres: nombresLimpios,
      apellidos: apellidosLimpios,
      correo: correoLimpio,
      contrasena: this.contrasena,
      telefono: telefonoLimpio,
      anioGraduacion: anioNumerico,
      estadoAcademico: this.estadoAcademico,
      estadoLaboral: this.estadoLaboral,
      areaTrabajo: areaLimpia,
      ubicacion: ubicacionLimpia,
      consentimiento: this.consentimiento,
      portafolioEnlace: portafolioLimpio ? portafolioLimpio : null
    };

    this.cargando = true;

    this.graduadosService.registrar(payload).subscribe({
      next: (graduado) => {
        this.cargando = false;
        this.graduadoRegistrado = graduado;
        this.registroCompletado = true;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.cargando = false;
        this.errorGeneral =
          e.error?.mensaje ||
          'No se pudo completar el registro. Verifica tus datos e inténtalo de nuevo.';
        this.cdr.markForCheck();
      }
    });
  }
}