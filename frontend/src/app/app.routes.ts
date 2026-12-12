import { Routes } from '@angular/router';
import { requirePortal } from './core/auth/portal-access';

export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () =>
      import('./features/authentication/authentication.routes').then((m) => m.authenticationRoutes),
  },
  {
    path: 'member',
    canActivate: [requirePortal('member')],
    loadChildren: () => import('./features/member/member.routes').then((m) => m.memberRoutes),
  },
  {
    path: 'admin',
    canActivate: [requirePortal('admin')],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
  },
  {
    path: 'super-admin',
    redirectTo: 'not-found',
  },
  {
    path: 'not-found',
    loadChildren: () => import('./features/errors/errors.routes').then((m) => m.errorRoutes),
  },
  {
    path: '',
    loadChildren: () => import('./features/public/public.routes').then((m) => m.publicRoutes),
  },
  { path: '**', redirectTo: 'not-found' },
];
