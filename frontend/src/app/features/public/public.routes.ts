import { Routes } from '@angular/router';
import { HomePage } from './home-page';
import { PublicLayout } from './public-layout';
import { directoryLabels, type DirectoryKind } from './directory-data';

const directoryKinds: readonly DirectoryKind[] = ['sports', 'facilities', 'coaches'];

export const publicRoutes: Routes = [
  {
    path: '', component: PublicLayout, children: [
      { path: '', pathMatch: 'full', component: HomePage, title: 'SportClubX | Beyond the Game' },
      { path: 'memberships', title: 'Memberships | SportClubX', loadComponent: () => import('./club-offerings').then(m => m.ClubOfferings) },
      { path: 'events', title: 'Events | SportClubX', loadComponent: () => import('./club-offerings').then(m => m.ClubOfferings) },
      { path: 'about', title: 'About | SportClubX', loadComponent: () => import('./club-information').then(m => m.ClubAbout) },
      { path: 'contact', title: 'Contact | SportClubX', loadComponent: () => import('./club-information').then(m => m.ClubContact) },
      ...directoryKinds.flatMap(kind => [
        {
          path: kind, data: { kind }, title: directoryLabels[kind].title + ' | SportClubX',
          loadComponent: () => import('./directory-page').then(directory => directory.DirectoryPage),
        },
        {
          path: kind + '/:slug', data: { kind }, title: directoryLabels[kind].singular + ' | SportClubX',
          loadComponent: () => import('./directory-detail').then(directory => directory.DirectoryDetail),
        },
      ]),
    ],
  },
];
