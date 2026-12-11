import { Routes } from '@angular/router';

import { RouteShell } from '../../shared/components/feedback/route-shell';

export const superAdminRoutes: Routes = [
  {
    path: '',
    component: RouteShell,
    title: 'Super admin portal | SportClubX',
    data: {
      heading: 'Super admin portal',
      description: 'Development shell for future administration and oversight.',
    },
  },
];
