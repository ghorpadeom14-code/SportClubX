import { Routes } from '@angular/router';

import { RouteShell } from '../../shared/components/feedback/route-shell';

export const publicRoutes: Routes = [
  {
    path: '',
    component: RouteShell,
    title: 'SportClubX',
    data: {
      heading: 'SportClubX',
      description: 'Beyond the Game.',
    },
  },
];
