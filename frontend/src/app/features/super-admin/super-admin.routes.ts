import { Routes } from '@angular/router';
import { PortalShell } from '../../layouts/portal-shell';

export const superAdminRoutes: Routes = [
  { path: '', component: PortalShell, title: 'Super Admin portal | SportClubX', data: { portalKind: 'super-admin' } },
];
