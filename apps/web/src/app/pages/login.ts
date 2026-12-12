import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService, Provider } from '../core/auth.service';
import { I18n, Lang, TKey, TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { Icon } from '../ui/ui';

const NAMES: Record<Provider, string> = { google: 'Google', facebook: 'Facebook', instagram: 'Instagram' };

@Component({
  selector: 'lt-login',
  imports: [TPipe, Icon],
  template: `
    <div class="card stack">
      <h1 class="row gap"><lt-icon name="timer" [size]="28" />{{ 'app.title' | t }}</h1>
      <h2>{{ 'login.title' | t }}</h2>
      @for (p of providers(); track p) {
        <a class="lt-btn" [class.primary]="$first" [class.disabled]="busy()" [href]="auth.startUrl(p)" (click)="busy.set(true)">
          <lt-icon name="login" />{{ 'login.with' | t: names[p] }}
        </a>
      }
      @if (providers().includes('instagram')) { <p class="muted small">{{ 'login.igNote' | t }}</p> }
      @if (ready() && !providers().length) { <p class="muted">{{ 'login.none' | t }}</p> }
      @if (error()) { <p class="err">{{ error() }}</p> }
      <div class="row gap end small">
        @for (l of langs; track l) {
          <button type="button" class="lt-btn icon" [class.on]="prefs.lang() === l" (click)="prefs.lang.set(l)">{{ l.toUpperCase() }}</button>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: grid; place-items: center; min-height: 100vh; padding: 1rem; }
    .card { width: min(380px, 100%); display: flex; flex-direction: column; }
    h1 { color: var(--primary); }
    a.lt-btn { justify-content: center; text-decoration: none; }
    a.disabled { pointer-events: none; opacity: .6; }
    .err { color: var(--danger); margin: 0; }
    .on { color: var(--primary); font-weight: 700; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18n);
  protected readonly prefs = inject(PrefsService);
  protected readonly langs: Lang[] = ['it', 'en'];
  protected readonly names = NAMES;

  protected readonly providers = signal<Provider[]>([]);
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async ngOnInit() {
    const query = this.route.snapshot.queryParamMap;
    const code = query.get('code');
    const error = query.get('error');
    if (code) await this.enter(code);
    else if (error) this.error.set(this.i18n.t(error === 'denied' ? 'login.denied' : 'login.failed'));
    try {
      this.providers.set(await this.auth.providers());
    } catch (err) {
      this.fail(err);
    } finally {
      this.ready.set(true);
    }
  }

  private async enter(code: string) {
    this.busy.set(true);
    try {
      await this.auth.exchange(code);
      await this.router.navigateByUrl('/');
    } catch (err) {
      this.fail(err);
      // il codice è monouso: toglierlo dall'indirizzo
      await this.router.navigate([], { queryParams: {}, replaceUrl: true });
    } finally {
      this.busy.set(false);
    }
  }

  private fail(err: unknown) {
    const e = err as HttpErrorResponse;
    const key: TKey = e?.status === 0 ? 'err.network' : e?.status === 401 ? 'login.failed' : 'err.generic';
    this.error.set(this.i18n.t(key));
  }
}
