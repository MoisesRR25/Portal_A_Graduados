
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { API_URL } from '../../services/api.config';

@Component({
  selector: 'app-registro-empresa',
  imports: [RouterLink, FormsModule],
  templateUrl: './registro-empresa.html',
  styleUrl: './registro-empresa.css'
})
export class RegistroEmpresa {
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  nombreEmpresa = '';
  razonSocial = '';
  telefonoContacto = '';
  correo = '';
  contrasena = '';
  terminos = false;

  enviando = false;
  solicitudPreparada = false;
  errorGeneral = '';

  registrarEmpresa(formulario: NgForm): void {
    this.errorGeneral = '';
    formulario.control.markAllAsTouched();

    if (this.enviando || formulario.invalid) {
      return;
    }

    if (!this.terminos) {
      this.errorGeneral = 'Debes aceptar los términos de uso.';
      return;
    }

    const nombre = this.nombreEmpresa.trim();
    const razon = this.razonSocial.trim();
    const telefono = this.telefonoContacto.trim();
    const correo = this.correo.trim().toLowerCase();

    if (nombre.length < 2 || razon.length < 2) {
      this.errorGeneral = 'Ingresa el nombre y la razón social.';
      return;
    }

    if (
      !/^[+\d\s()-]+$/.test(telefono) ||
      telefono.replace(/\D/g, '').length < 8
    ) {
      this.errorGeneral = 'Ingresa un teléfono válido.';
      return;
    }

    this.nombreEmpresa = nombre;
    this.correo = correo;
    this.enviando = true;

    this.http.post(`${API_URL}/empresas/solicitud`, {
      nombreComercial: nombre,
      razonSocial: razon,
      telefonoContacto: telefono,
      correo,
      contrasena: this.contrasena,
      aceptaTerminos: this.terminos
    }).subscribe({
      next: () => {
        this.enviando = false;
        this.solicitudPreparada = true;
        this.contrasena = '';
        this.cdr.markForCheck();
      },
      error: e => {
        this.enviando = false;

        const errores = e.error?.errors;

        this.errorGeneral =
          e.error?.mensaje ||
          (errores
            ? Object.values(errores).flat().join(' ')
            : '') ||
          (e.status === 429
            ? 'Demasiadas solicitudes. Intenta más tarde.'
            : 'No se pudo registrar la empresa.');

        this.cdr.markForCheck();
      }
    });
  }

  volverAEditar(): void {
    this.nombreEmpresa = '';
    this.razonSocial = '';
    this.telefonoContacto = '';
    this.correo = '';
    this.contrasena = '';
    this.terminos = false;
    this.solicitudPreparada = false;
    this.errorGeneral = '';
  }
}
