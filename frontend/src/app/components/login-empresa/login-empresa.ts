
import { Component, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';


@Component({
  selector: 'app-login-empresa',
  imports: [RouterLink, FormsModule],
  templateUrl: './login-empresa.html',
  styleUrl: './login-empresa.css'
})
export class LoginEmpresa {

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

  // Mensaje informativo del acceso
  mensajeAcceso = '';

  // Mostrar u ocultar contraseña
  alternarContrasena(): void {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  // Mostrar u ocultar aviso de recuperación
  alternarRecuperacion(): void {
    this.mostrarRecuperacion = !this.mostrarRecuperacion;
    this.mensajeAcceso = '';
  }

  limpiarMensajeAcceso(): void {
    this.mensajeAcceso = '';
  }

  // Validación inicial del formulario
  intentarIngresar(formulario: NgForm): void {

    this.mensajeAcceso = '';

    // Mostrar errores de los campos incompletos.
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
        if (r.usuario.rol !== 'Empresa') {
          this.auth.cerrarSesion();
          this.mensajeAcceso = 'Esta cuenta no es de empresa. Usa el acceso de Graduado.';
          this.cdr.markForCheck();
          return;
        }
        this.router.navigate(['/mis-ofertas-empresa']);
      },
      error: e => {
        this.cargando = false;
        this.mensajeAcceso = e.error?.mensaje || 'No se pudo iniciar sesión.';
        this.cdr.markForCheck();
      }
    });
  }
}
