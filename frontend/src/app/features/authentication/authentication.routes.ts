import { Routes } from '@angular/router';

import { RouteShell } from '../../shared/components/feedback/route-shell';

export const authenticationRoutes: Routes = [
  {
    path: '',
    component: RouteShell,
    title: 'Authentication | SportClubX',
    data: {
      heading: 'Authentication',
      description: 'Development shell for future sign-in and account recovery.',
    },
  },
];
