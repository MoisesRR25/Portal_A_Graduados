import { Component, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { API_URL } from '../../services/api.config';

@Component({
  selector: 'app-activacion-graduado',
  imports: [FormsModule, RouterLink],
  templateUrl: './activacion-graduado.html'
})
export class ActivacionGraduado {

  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  correo = '';
  codigo = '';
  contrasena = '';
  confirmarContrasena = '';

  consentimiento = false;
  declaracionVeracidad = false;

  cargando = false;
  completado = false;
  error = '';

  activar(formulario: NgForm): void {

    if (this.cargando || this.completado) return;

    this.error = '';

    formulario.control.markAllAsTouched();

    if (formulario.invalid) {
      this.error = 'Completa correctamente todos los campos.';
      return;
    }

    if (this.contrasena.trim().length < 8) {
      this.error = 'Introduce una contraseña válida.';
      return;
    }

    if (this.contrasena !== this.confirmarContrasena) {
      this.error = 'Las contraseñas no coinciden.';
      return;
    }

    if (!this.consentimiento || !this.declaracionVeracidad) {
      this.error = 'Debes aceptar ambas declaraciones.';
      return;
    }

    this.cargando = true;

    this.http.post<{ mensaje: string }>(
      `${API_URL}/activacion/confirmar`,
      {
        correo: this.correo.trim().toLowerCase(),
        codigo: this.codigo.trim().toUpperCase(),
        contrasena: this.contrasena,
        consentimiento: this.consentimiento,
        declaracionVeracidad: this.declaracionVeracidad
      }
    ).subscribe({
      next: () => {
        this.cargando = false;
        this.completado = true;
        this.codigo = '';
        this.contrasena = '';
        this.confirmarContrasena = '';
        this.cdr.markForCheck();
      },
      error: e => {
        this.cargando = false;
        this.error =
          e.error?.mensaje ||
          'No se pudo activar la cuenta. Revisa tus datos.';
        this.cdr.markForCheck();
      }
    });
  }
}
