import { Routes } from '@angular/router';
import { PortalShell } from '../../layouts/portal-shell';

export const adminRoutes: Routes = [
  { path: '', component: PortalShell, title: 'Admin portal | SportClubX', data: { portalKind: 'admin' } },
];
