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
  nit = '';
  correo = '';
  contrasena = '';
  terminos = false;

  enviando = false;
  solicitudPreparada = false;
  errorGeneral = '';

  registrarEmpresa(formulario: NgForm): void {
    this.errorGeneral = '';

    if (this.enviando) {
      return;
    }

    if (formulario.invalid) {
      formulario.control.markAllAsTouched();
      return;
    }

    const nombreNormalizado = this.nombreEmpresa.trim();
    const nitNormalizado = this.nit.trim();
    const correoNormalizado = this.correo.trim().toLowerCase();

    if (!nombreNormalizado) {
      this.errorGeneral = 'Ingresa el nombre de la empresa.';
      return;
    }

    this.nombreEmpresa = nombreNormalizado;
    this.nit = nitNormalizado;
    this.correo = correoNormalizado;
    this.enviando = true;
    this.cdr.markForCheck();

    this.http
      .post(`${API_URL}/empresas`, {
        nombreComercial: nombreNormalizado,
        razonSocial: nombreNormalizado,
        nit: nitNormalizado,
        correo: correoNormalizado,
        contrasena: this.contrasena,
        aceptaTerminos: this.terminos
      })
      .subscribe({
        next: () => {
          this.enviando = false;
          this.solicitudPreparada = true;
          this.contrasena = '';
          this.cdr.markForCheck();
        },
        error: (e: unknown) => {
          const errObj = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
          const errBody = (errObj['error'] && typeof errObj['error'] === 'object'
            ? errObj['error']
            : {}) as Record<string, unknown>;

          this.enviando = false;
          this.errorGeneral =
            typeof errBody['mensaje'] === 'string'
              ? errBody['mensaje']
              : typeof errBody['message'] === 'string'
                ? errBody['message']
                : 'No se pudo registrar la empresa en el servidor.';
          this.cdr.markForCheck();
        }
      });
  }

  volverAEditar(): void {
    this.solicitudPreparada = false;
    this.errorGeneral = '';
  }
}
