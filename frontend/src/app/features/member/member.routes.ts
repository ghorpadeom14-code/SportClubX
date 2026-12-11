import { Routes } from '@angular/router';
import { PortalShell } from '../../layouts/portal-shell';

export const memberRoutes: Routes = [
  { path: '', component: PortalShell, title: 'Member portal | SportClubX', data: { portalKind: 'member' } },
];
