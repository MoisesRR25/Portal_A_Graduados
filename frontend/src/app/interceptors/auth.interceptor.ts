import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { API_URL } from '../services/api.config';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const s = inject(AuthService).sesion();
  if (s && req.url.startsWith(`${API_URL}/`) &&
      req.url !== `${API_URL}/auth/login`) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${s.token}` } });
  }
  return next(req);
};