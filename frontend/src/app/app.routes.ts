import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./features/public/public.routes').then((m) => m.publicRoutes),
  },
  {
    path: 'auth',
    loadChildren: () =>
      import('./features/authentication/authentication.routes').then((m) => m.authenticationRoutes),
  },
  {
    path: 'member',
    loadChildren: () => import('./features/member/member.routes').then((m) => m.memberRoutes),
  },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
  },
  {
    path: 'super-admin',
    loadChildren: () =>
      import('./features/super-admin/super-admin.routes').then((m) => m.superAdminRoutes),
  },
  {
    path: 'not-found',
    loadChildren: () => import('./features/errors/errors.routes').then((m) => m.errorRoutes),
  },
  { path: '**', redirectTo: 'not-found' },
];
