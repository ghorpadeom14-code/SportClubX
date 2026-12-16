import { inject } from '@angular/core';
import { DemoSession } from '../../core/auth/demo-session';
import { Routes } from '@angular/router';
import { PortalShell } from '../../layouts/portal-shell';
import { ADMIN_SELF_PROFILE } from '../member/member-profile-store';

export const adminRoutes: Routes = [
  {
    path: '', pathMatch: 'full', title: 'Admin portal | SportClubX',
    canMatch: [() => inject(DemoSession).role() === 'admin'],
    loadComponent: () => import('./admin-demo-page').then(page => page.AdminDemoPage),
  },
  {
    path: '', component: PortalShell, title: 'Admin portal | SportClubX', data: { portalKind: 'admin' },
    providers: [{ provide: ADMIN_SELF_PROFILE, useValue: true }],
  },
];
