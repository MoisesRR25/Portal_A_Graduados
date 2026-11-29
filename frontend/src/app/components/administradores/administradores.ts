import {
  Component,
  OnInit,
  ChangeDetectorRef,
  inject
} from '@angular/core';

import { HttpClient } from '@angular/common/http';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { API_URL } from '../../services/api.config';

interface Administrador {
  idUsuario: number;
  correo: string;
  estadoCuenta: boolean;
  esAdministradorPrincipal: boolean;
}

@Component({
  selector: 'app-administradores',
  imports: [FormsModule, RouterLink],
  templateUrl: './administradores.html'
})
export class Administradores implements OnInit {

  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  administradores: Administrador[] = [];

  correo = '';
  contrasena = '';
  confirmarContrasena = '';

  cargando = true;
  guardando = false;
  autorizado = false;
  formularioAbierto = false;

  error = '';
  mensaje = '';

  ngOnInit(): void {
    this.cargarAdministradores();
  }

  cargarAdministradores(): void {

    this.cargando = true;

    this.http.get<Administrador[]>(
      `${API_URL}/administradores`
    ).subscribe({
      next: lista => {
        this.administradores = lista;
        this.autorizado = true;
        this.cargando = false;
        this.cdr.markForCheck();
      },
      error: e => {
        this.cargando = false;
        this.autorizado = false;
        this.administradores = [];

        this.error = e.status === 403
          ? 'Solo el administrador principal tiene acceso.'
          : 'No se pudieron cargar los administradores.';

        this.cdr.markForCheck();
      }
    });
  }

  abrirFormulario(): void {

    if (!this.autorizado || this.guardando) return;

    this.formularioAbierto = true;
    this.error = '';
    this.mensaje = '';
  }

  cancelarFormulario(): void {

    if (this.guardando) return;

    this.formularioAbierto = false;
    this.correo = '';
    this.contrasena = '';
    this.confirmarContrasena = '';
    this.error = '';
  }

  crearAdministrador(formulario: NgForm): void {

    if (!this.autorizado ||
        this.guardando ||
        this.cargando) return;

    this.error = '';
    this.mensaje = '';

    formulario.control.markAllAsTouched();

    if (formulario.invalid) {
      this.error = 'Completa correctamente los campos.';
      return;
    }

    if (this.contrasena.trim().length < 12) {
      this.error =
        'La contraseña debe tener al menos 12 caracteres.';
      return;
    }

    if (this.contrasena !== this.confirmarContrasena) {
      this.error = 'Las contraseñas no coinciden.';
      return;
    }

    this.guardando = true;

    this.http.post(
      `${API_URL}/administradores`,
      {
        correo: this.correo.trim().toLowerCase(),
        contrasena: this.contrasena
      }
    ).subscribe({
      next: () => {

        this.guardando = false;
        this.cancelarFormulario();

        this.mensaje =
          'Administrador secundario creado correctamente.';

        this.cargarAdministradores();
        this.cdr.markForCheck();
      },
      error: e => {

        this.guardando = false;

        this.error =
          e.error?.mensaje ||
          'No se pudo crear el administrador.';

        this.cdr.markForCheck();
      }
    });
  }

  cambiarEstado(admin: Administrador): void {

    if (!this.autorizado ||
        admin.esAdministradorPrincipal ||
        this.guardando ||
        this.cargando) return;

    const activo = !admin.estadoCuenta;

    const accion = activo
      ? 'habilitar'
      : 'deshabilitar';

    if (!window.confirm(
      `¿Confirmas ${accion} la cuenta ${admin.correo}?`
    )) return;

    this.guardando = true;
    this.error = '';
    this.mensaje = '';

    this.http.put(
      `${API_URL}/administradores/${admin.idUsuario}/estado`,
      { activo }
    ).subscribe({
      next: () => {

        this.guardando = false;

        this.mensaje = activo
          ? 'Administrador habilitado correctamente.'
          : 'Administrador deshabilitado correctamente.';

        this.cargarAdministradores();
        this.cdr.markForCheck();
      },
      error: e => {

        this.guardando = false;

        this.error =
          e.error?.mensaje ||
          'No se pudo modificar la cuenta.';

        this.cdr.markForCheck();
      }
    });
  }
}
