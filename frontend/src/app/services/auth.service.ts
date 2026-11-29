import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import { API_URL } from './api.config';
import { LoginRespuesta, UsuarioAuth } from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private key = 'portal.session';

  login(correo: string, contrasena: string) {
    return this.http.post<LoginRespuesta>(`${API_URL}/auth/login`,
      { correo, contrasena }).pipe(tap(r => {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(this.key, JSON.stringify(r));
        }
      }));
  }

  sesion(): LoginRespuesta | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(this.key);
      const s: LoginRespuesta | null = raw ? JSON.parse(raw) : null;
      if (!s || !s.token || !(Date.parse(s.expiracion) > Date.now())) {
        this.cerrarSesion(); return null;
      }
      return s;
    } catch { this.cerrarSesion(); return null; }
  }

  me() { return this.http.get<UsuarioAuth>(`${API_URL}/auth/me`); }

  cerrarSesion() {
    if (typeof window !== 'undefined') sessionStorage.removeItem(this.key);
  }
}