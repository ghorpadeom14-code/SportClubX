import { Routes } from '@angular/router';

import { RouteShell } from '../../shared/components/feedback/route-shell';

export const memberRoutes: Routes = [
  {
    path: '',
    component: RouteShell,
    title: 'Member portal | SportClubX',
    data: {
      heading: 'Member portal',
      description: 'Development shell for future member services.',
    },
  },
];
