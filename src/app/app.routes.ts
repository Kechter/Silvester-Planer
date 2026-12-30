import { Routes } from '@angular/router';
import { authGuard } from './auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.component').then((m) => m.LoginComponent)
  },
  {
    path: 'plan',
    loadComponent: () => import('./features/plan/plan.component').then((m) => m.PlanComponent),
    canActivate: [authGuard]
  },
  {
    path: 'einkaufen',
    loadComponent: () =>
      import('./features/einkaufen/einkaufen.component').then((m) => m.EinkaufenComponent),
    canActivate: [authGuard]
  },
  {
    path: 'einkaufen/mitbringen',
    loadComponent: () =>
      import('./features/mitbringen/mitbringen.component').then((m) => m.MitbringenComponent),
    canActivate: [authGuard]
  },
  { path: 'mitbringen', redirectTo: 'einkaufen/mitbringen', pathMatch: 'full' },
  {
    path: 'programm',
    loadComponent: () =>
      import('./features/programm/programm.component').then((m) => m.ProgrammComponent),
    canActivate: [authGuard]
  },
  {
    path: 'orga',
    loadComponent: () => import('./features/orga/orga.component').then((m) => m.OrgaComponent),
    canActivate: [authGuard]
  },
  {
    path: 'kosten',
    loadComponent: () =>
      import('./features/kosten/kosten.component').then((m) => m.KostenComponent),
    canActivate: [authGuard]
  },
  {
    path: 'profil',
    loadComponent: () =>
      import('./features/profil/profil.component').then((m) => m.ProfilComponent),
    canActivate: [authGuard]
  },
  { path: '', redirectTo: 'plan', pathMatch: 'full' },
  { path: '**', redirectTo: 'plan' }
];
