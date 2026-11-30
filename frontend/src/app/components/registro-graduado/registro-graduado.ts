import { HttpClient } from '@angular/common/http';
import { API_URL } from '../../services/api.config';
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

  private readonly httpCorreo = inject(HttpClient);

  codigoCorreo = '';
  correoCodigoEnviado = '';
  declaracionVeracidad = false;

  enviandoCodigo = false;
  mensajeCorreo = '';
  errorCorreo = '';

  solicitarCodigo(): void {

    if (this.enviandoCodigo || this.cargando) return;

    const correo = this.correo.trim().toLowerCase();

    this.errorCorreo = '';
    this.mensajeCorreo = '';

    if (!correo || correo.length > 150 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {

      this.errorCorreo = 'Introduce un correo electrónico válido.';
      return;
    }

    this.enviandoCodigo = true;

    this.httpCorreo.post<{ mensaje: string }>(
      `${API_URL}/verificacion-correo/solicitar`,
      { correo }
    ).subscribe({

      next: () => {
        this.enviandoCodigo = false;
        this.correoCodigoEnviado = correo;
        this.codigoCorreo = '';

        this.mensajeCorreo =
          'Revisa tu correo e introduce el código recibido. Vence en 15 minutos.';

        this.cdr.markForCheck();
      },

      error: e => {
        this.enviandoCodigo = false;

        this.errorCorreo =
          e.error?.mensaje || 'No se pudo enviar el código.';

        this.cdr.markForCheck();
      }
    });
  }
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

    if (this.correoCodigoEnviado !== correoLimpio ||
        !/^[A-Fa-f0-9]{32}$/.test(this.codigoCorreo.trim())) {

      this.errorGeneral =
        'Solicita e introduce el código de verificación del correo.';

      return;
    }

    if (!this.consentimiento || !this.declaracionVeracidad) {
      this.errorGeneral = 'Debes aceptar ambas declaraciones.';
      return;
    }

    const payload: RegistroGraduadoDto = {
      codigoCorreo: this.codigoCorreo.trim().toUpperCase(),
      declaracionVeracidad: this.declaracionVeracidad,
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
        this.contrasena = '';
        this.codigoCorreo = '';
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