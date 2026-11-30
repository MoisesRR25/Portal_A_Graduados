import { Component, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [RouterLink, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login {

  private auth = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  cargando = false;

  // Datos del formulario
  correo = '';
  contrasena = '';

  // Controles de la interfaz
  mostrarContrasena = false;
  mostrarRecuperacion = false;

  // Mensaje informativo de autenticación
  mensajeAcceso = '';

  alternarContrasena(): void {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  alternarRecuperacion(): void {
    this.mostrarRecuperacion = !this.mostrarRecuperacion;
    this.mensajeAcceso = '';
  }

  limpiarMensajeAcceso(): void {
    this.mensajeAcceso = '';
  }

  intentarIngresar(formulario: NgForm): void {

    this.mensajeAcceso = '';

    // Mostrar los errores de todos los campos.
    formulario.control.markAllAsTouched();

    if (formulario.invalid) {
      return;
    }

    // Normalizar el correo.
    const correoNormalizado = this.correo
      .trim()
      .toLowerCase();

    if (!correoNormalizado) {
      return;
    }

    this.correo = correoNormalizado;

    this.cargando = true;
    this.auth.login(correoNormalizado, this.contrasena).subscribe({
      next: r => {
        this.cargando = false;
        const rol = r.usuario.rol;
        if (rol === 'Graduado') this.router.navigate(['/dashboard']);
        else if (rol === 'Empresa') this.router.navigate(['/mis-ofertas-empresa']);
        else this.router.navigate(['/panel-general']);
      },
      error: e => {
        this.cargando = false;
        this.mensajeAcceso = e.error?.mensaje || 'No se pudo iniciar sesión.';
        this.cdr.markForCheck();
      }
    });
  }
}
