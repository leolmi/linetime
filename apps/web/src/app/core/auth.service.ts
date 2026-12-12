import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom, tap } from 'rxjs';
import { API_BASE } from './env';

export type Provider = 'google' | 'facebook' | 'instagram';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  picture: string;
}

interface Session {
  token: string;
  user: SessionUser;
}

const KEY = 'lt.session';

function readSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    if (!s?.token || !s.user) return null;
    const payload = JSON.parse(atob(s.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/** Accesso alla versione web: Google, Facebook o Instagram, gestiti dal server (apps/api). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly session = signal<Session | null>(readSession());
  readonly loggedIn = computed(() => !!this.session());
  readonly user = computed(() => this.session()?.user ?? null);

  /** Provider configurati sul server. */
  providers() {
    return firstValueFrom(this.http.get<Provider[]>(`${API_BASE}/auth/providers`));
  }

  /** Indirizzo che avvia l'accesso col provider (navigazione di pagina, non XHR). */
  startUrl(provider: Provider) {
    return `${API_BASE}/auth/${provider}`;
  }

  /** Scambia il codice monouso ricevuto al ritorno dal provider con la sessione. */
  exchange(code: string) {
    return firstValueFrom(
      this.http.post<Session>(`${API_BASE}/auth/exchange`, { code }).pipe(
        tap((s) => {
          localStorage.setItem(KEY, JSON.stringify(s));
          this.session.set(s);
        }),
      ),
    );
  }

  logout() {
    localStorage.removeItem(KEY);
    this.session.set(null);
    // ricarica: niente dati dell'utente precedente in memoria
    void this.router.navigateByUrl('/login').then(() => location.reload());
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.session()?.token;
  const out = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(out).pipe(
    tap({
      error: (err) => {
        if (err?.status === 401 && token) auth.logout();
      },
    }),
  );
};

export const authGuard: CanActivateFn = () =>
  inject(AuthService).loggedIn() || inject(Router).parseUrl('/login');
