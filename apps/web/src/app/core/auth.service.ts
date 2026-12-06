import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom, tap } from 'rxjs';
import { API_BASE } from './env';

interface Session {
  token: string;
  email: string;
}

const KEY = 'lt.session';

function readSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    if (!s?.token) return null;
    const payload = JSON.parse(atob(s.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 > Date.now() ? s : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly session = signal<Session | null>(readSession());
  readonly loggedIn = computed(() => !!this.session());

  requestPin(email: string) {
    return firstValueFrom(this.http.post(`${API_BASE}/auth/pin`, { email }));
  }

  login(email: string, pin: string) {
    return firstValueFrom(
      this.http.post<Session>(`${API_BASE}/auth/login`, { email, pin }).pipe(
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
    this.router.navigateByUrl('/login');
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
