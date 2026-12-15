import { Routes } from '@angular/router';
import { AuthPage } from './auth-page';

export const authenticationRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'sign-in' },
  { path: 'sign-in', component: AuthPage, title: 'Sign in | SportClubX', data: { authMode: 'sign-in' } },
  { path: 'register', component: AuthPage, title: 'Create your account | SportClubX', data: { authMode: 'register' } },
  { path: 'sign-up', component: AuthPage, title: 'Create your account | SportClubX', data: { authMode: 'register' } },
  { path: 'forgot-password', component: AuthPage, title: 'Reset your password | SportClubX', data: { authMode: 'recovery' } },
];
