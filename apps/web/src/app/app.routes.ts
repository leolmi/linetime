import { Route } from '@angular/router';
import { authGuard } from './core/auth.service';
import { BACKEND } from './core/env';

/** Login solo con i dati sul server: nell'app desktop i dati sono dell'utente del PC. */
const withLogin = BACKEND === 'api';

export const appRoutes: Route[] = [
  ...(withLogin ? [{ path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage) }] : []),
  {
    path: '',
    canActivate: withLogin ? [authGuard] : [],
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'repertoire' },
      { path: 'repertoire', loadComponent: () => import('./pages/repertoire').then((m) => m.RepertoirePage) },
      { path: 'repertoire/:id', loadComponent: () => import('./pages/finished-editor').then((m) => m.FinishedEditorPage) },
      { path: 'products', loadComponent: () => import('./pages/products').then((m) => m.ProductsPage) },
      { path: 'accessories', loadComponent: () => import('./pages/accessories').then((m) => m.AccessoriesPage) },
      { path: 'associations', loadComponent: () => import('./pages/associations').then((m) => m.AssociationsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
