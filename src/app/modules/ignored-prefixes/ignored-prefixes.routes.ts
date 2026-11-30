import { Routes } from '@angular/router';

export const IGNORED_PREFIXES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./ignored-prefixes').then((m) => m.IgnoredPrefixes),
  },
];
