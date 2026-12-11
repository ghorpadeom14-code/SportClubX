import { Routes } from '@angular/router';
import { HomePage } from './home-page';
import { PublicLayout } from './public-layout';

export const publicRoutes: Routes = [
  {
    path: '', component: PublicLayout, children: [
      { path: '', component: HomePage, title: 'SportClubX | Beyond the Game' },
    ],
  },
];
