import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { Rol } from '../models/auth.model';

export const authGuard: CanActivateFn = route => {
  const s = inject(AuthService).sesion();
  const router = inject(Router);
  const roles = route.data['roles'] as Rol[] | undefined;
  return s && (!roles || roles.includes(s.usuario.rol))
    ? true : router.createUrlTree(['/login']);
};