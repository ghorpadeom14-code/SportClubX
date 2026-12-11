import { Routes } from '@angular/router';

import { RouteShell } from '../../shared/components/feedback/route-shell';

export const adminRoutes: Routes = [
  {
    path: '',
    component: RouteShell,
    title: 'Admin portal | SportClubX',
    data: {
      heading: 'Admin portal',
      description: 'Development shell for future club operations.',
    },
  },
];
