import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { NotificacionesService } from './notificaciones.service';
import {
  Notificacion,
  resolverCantidadNoLeidas
} from '../models/notificacion.model';

export function crearBandejaNotificaciones() {

  const servicio = inject(NotificacionesService);
  const auth = inject(AuthService);
  const destroyRef = inject(DestroyRef);

  const lista = signal<Notificacion[]>([]);
  const noLeidas = signal(0);
  const cargando = signal(false);
  const procesando = signal(false);
  const error = signal('');

  const pagina = signal(1);
  const total = signal(0);
  const tamano = 5;

  function cargar(nuevaPagina = 1): void {

    if (!auth.sesion() || cargando() || procesando()) return;

    cargando.set(true);
    error.set('');

    forkJoin({
      notificaciones: servicio.listar({
        pagina: nuevaPagina,
        tamano
      }),
      pendientes: servicio.noLeidas()
    }).pipe(
      takeUntilDestroyed(destroyRef)
    ).subscribe({
      next: respuesta => {

        lista.set(respuesta.notificaciones.body ?? []);

        total.set(Number(
          respuesta.notificaciones.headers.get('X-Total-Count')
          ?? lista().length
        ));

        pagina.set(nuevaPagina);

        noLeidas.set(
          resolverCantidadNoLeidas(respuesta.pendientes)
        );

        cargando.set(false);
      },

      error: e => {
        cargando.set(false);

        error.set(
          e.status === 401
            ? 'Tu sesión ha vencido. Inicia sesión nuevamente.'
            : 'No se pudieron cargar las notificaciones.'
        );
      }
    });
  }

  function actualizar(peticion: Observable<unknown>): void {

    if (procesando() || cargando()) return;

    procesando.set(true);
    error.set('');

    peticion.pipe(
      takeUntilDestroyed(destroyRef)
    ).subscribe({

      next: () => {
        procesando.set(false);
        cargar(pagina());
      },

      error: () => {
        procesando.set(false);
        error.set('No se pudo actualizar la notificación.');
      }
    });
  }

  function marcar(n: Notificacion): void {
    if (n.leida) return;

    actualizar(
      servicio.marcarLeida(n.idNotificacion)
    );
  }

  function marcarTodas(): void {
    if (noLeidas() === 0) return;

    actualizar(
      servicio.marcarTodasLeidas()
    );
  }

  function totalPaginas(): number {
    return Math.max(1, Math.ceil(total() / tamano));
  }

  function irPagina(n: number): void {
    if (n >= 1 && n <= totalPaginas()) {
      cargar(n);
    }
  }

  function formatearFecha(n: Notificacion): string {

    const valor = n.fecha ?? n.fechaCreacion;

    if (!valor) return '';

    const iso = /(?:Z|[+-]\d{2}:\d{2})$/i.test(valor)
      ? valor
      : `${valor}Z`;

    const fecha = new Date(iso);

    return Number.isNaN(fecha.getTime())
      ? ''
      : fecha.toLocaleString('es-SV');
  }

  return {
    lista,
    noLeidas,
    cargando,
    procesando,
    error,
    pagina,
    totalPaginas,
    irPagina,
    cargar,
    marcar,
    marcarTodas,
    formatearFecha
  };
}