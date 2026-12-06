import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { appRoutes } from './app.routes';
import { authInterceptor } from './core/auth.service';
import { ApiCatalogStore, CatalogStore, LocalCatalogStore } from './core/catalog.store';
import { BACKEND } from './core/env';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // hash: la finestra desktop serve solo index.html, un percorso ricaricato non esisterebbe
    provideRouter(appRoutes, withComponentInputBinding(), withHashLocation()),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: CatalogStore, useClass: BACKEND === 'api' ? ApiCatalogStore : LocalCatalogStore },
  ],
};
