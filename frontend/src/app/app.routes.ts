import { Routes } from '@angular/router';
import { Inicio } from './components/inicio/inicio';
import { BolsaTrabajo } from './components/bolsa-trabajo/bolsa-trabajo';
import { Login } from './components/login/login';
import { LoginEmpresa } from './components/login-empresa/login-empresa';
import { RegistroGraduado } from './components/registro-graduado/registro-graduado';
import { RegistroEmpresa } from './components/registro-empresa/registro-empresa';
import { Dashboard } from './components/dashboard/dashboard';
import { PerfilGraduado } from './components/perfil-graduado/perfil-graduado';
import { BolsaInterna } from './components/bolsa-interna/bolsa-interna';
import { MisPostulaciones } from './components/mis-postulaciones/mis-postulaciones';
import { MisOfertasEmpresa } from './components/mis-ofertas-empresa/mis-ofertas-empresa';
import { PublicarOferta } from './components/publicar-oferta/publicar-oferta';
import { Candidatos } from './components/candidatos/candidatos';
import { BuscarPerfiles } from './components/buscar-perfiles/buscar-perfiles';
import { PanelGeneral } from './components/panel-general/panel-general';
import { Aprobaciones } from './components/aprobaciones/aprobaciones';
import { CargaMasiva } from './components/carga-masiva/carga-masiva';
import { authGuard } from './guards/auth.guard';

import { ActivacionGraduado } from './components/activacion-graduado/activacion-graduado';

import { Administradores } from './components/administradores/administradores';

export const routes: Routes = [
  {
    path: 'administradores',
    component: Administradores,
    canActivate: [authGuard],
    data: { roles: ['Administrador de la Escuela'] }
  },
  { path: 'activacion-graduado', component: ActivacionGraduado },
  { path: '', component: Inicio },
  { path: 'bolsa-trabajo', component: BolsaTrabajo },
  { path: 'login', component: Login },
  { path: 'login-empresa', component: LoginEmpresa },
  { path: 'registro-graduado', component: RegistroGraduado },
  { path: 'registro-empresa', component: RegistroEmpresa },

  // Graduado
  { path: 'dashboard', component: Dashboard,
    canActivate: [authGuard], data: { roles: ['Graduado'] } },
  { path: 'perfil-graduado', component: PerfilGraduado,
    canActivate: [authGuard], data: { roles: ['Graduado'] } },
  { path: 'bolsa-interna', component: BolsaInterna,
    canActivate: [authGuard], data: { roles: ['Graduado'] } },
  { path: 'mis-postulaciones', component: MisPostulaciones,
    canActivate: [authGuard], data: { roles: ['Graduado'] } },

  // Empresa
  { path: 'mis-ofertas-empresa', component: MisOfertasEmpresa,
    canActivate: [authGuard], data: { roles: ['Empresa'] } },
  { path: 'publicar-oferta', component: PublicarOferta,
    canActivate: [authGuard], data: { roles: ['Empresa'] } },
  { path: 'candidatos', component: Candidatos,
    canActivate: [authGuard], data: { roles: ['Empresa'] } },
  { path: 'buscar-perfiles', component: BuscarPerfiles,
    canActivate: [authGuard], data: { roles: ['Empresa'] } },

  // Administrador
  { path: 'panel-general', component: PanelGeneral,
    canActivate: [authGuard], data: { roles: ['Administrador de la Escuela'] } },
  { path: 'aprobaciones', component: Aprobaciones,
    canActivate: [authGuard], data: { roles: ['Administrador de la Escuela'] } },
  { path: 'carga-masiva', component: CargaMasiva,
    canActivate: [authGuard], data: { roles: ['Administrador de la Escuela'] } },

  { path: '**', redirectTo: '' }
];