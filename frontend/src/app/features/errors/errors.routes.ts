import { Routes } from '@angular/router';

import { RouteShell } from '../../shared/components/feedback/route-shell';

export const errorRoutes: Routes = [
  {
    path: '',
    component: RouteShell,
    title: 'Page not found | SportClubX',
    data: {
      heading: 'Page not found',
      description: 'Use the navigation to return to an available route.',
    },
  },
];
