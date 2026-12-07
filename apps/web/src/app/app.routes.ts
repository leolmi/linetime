import { Route } from '@angular/router';
import { authGuard } from './core/auth.service';
import { BACKEND } from './core/env';

/** Login solo con i dati sul server: nell'app desktop i dati sono dell'utente del PC. */
const withLogin = BACKEND === 'api';

/** Le pagine con modifiche non salvate chiedono conferma prima di uscire. */
const unsaved = (page: { canLeave?: () => Promise<boolean> }) => page.canLeave?.() ?? true;

export const appRoutes: Route[] = [
  ...(withLogin ? [{ path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage) }] : []),
  {
    path: '',
    canActivate: withLogin ? [authGuard] : [],
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      { path: 'home', loadComponent: () => import('./pages/home').then((m) => m.HomePage) },
      { path: 'help', loadComponent: () => import('./pages/help').then((m) => m.HelpPage) },
      { path: 'assembly', canDeactivate: [unsaved], loadComponent: () => import('./pages/assembly').then((m) => m.AssemblyPage) },
      { path: 'assembly/:id', canDeactivate: [unsaved], loadComponent: () => import('./pages/assembly').then((m) => m.AssemblyPage) },
      {
        path: 'registry',
        loadComponent: () => import('./pages/registry').then((m) => m.RegistryPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'products' },
          { path: 'products', canDeactivate: [unsaved], loadComponent: () => import('./pages/products').then((m) => m.ProductsPage) },
          { path: 'parts', canDeactivate: [unsaved], loadComponent: () => import('./pages/parts').then((m) => m.PartsPage) },
          { path: 'labs', loadComponent: () => import('./pages/labs').then((m) => m.LabsPage) },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
