import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { I18n, Lang, TKey, TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { Icon } from '../ui/ui';

@Component({
  selector: 'lt-login',
  imports: [FormsModule, TPipe, Icon],
  template: `
    <form class="card stack" (ngSubmit)="step() === 'email' ? send() : enter()">
      <h1 class="row gap"><lt-icon name="timer" [size]="28" />{{ 'app.title' | t }}</h1>
      <h2>{{ 'login.title' | t }}</h2>
      <div class="lt-field">
        <label for="email">{{ 'login.email' | t }}</label>
        <input id="email" name="email" class="lt-input" type="email" autocomplete="email" required [(ngModel)]="email" />
      </div>
      @if (step() === 'pin') {
        <p class="muted small">{{ 'login.sent' | t }}</p>
        <div class="lt-field">
          <label for="pin">{{ 'login.pin' | t }}</label>
          <input id="pin" name="pin" class="lt-input mono" inputmode="numeric" autocomplete="one-time-code"
                 maxlength="6" required [(ngModel)]="pin" />
        </div>
        <button class="lt-btn primary" type="submit" [disabled]="busy()"><lt-icon name="login" />{{ 'login.enter' | t }}</button>
        <button class="lt-btn" type="button" (click)="send()" [disabled]="busy()"><lt-icon name="mail" />{{ 'login.resend' | t }}</button>
      } @else {
        <button class="lt-btn primary" type="submit" [disabled]="busy()"><lt-icon name="mail" />{{ 'login.send' | t }}</button>
        <button class="lt-btn" type="button" (click)="step.set('pin')"><lt-icon name="pin" />{{ 'login.haveP' | t }}</button>
      }
      @if (error()) { <p class="err">{{ error() }}</p> }
      <div class="row gap end small">
        @for (l of langs; track l) {
          <button type="button" class="lt-btn icon" [class.on]="prefs.lang() === l" (click)="prefs.lang.set(l)">{{ l.toUpperCase() }}</button>
        }
      </div>
    </form>
  `,
  styles: `
    :host { display: grid; place-items: center; min-height: 100vh; padding: 1rem; }
    form { width: min(380px, 100%); display: flex; flex-direction: column; }
    h1 { color: var(--primary); }
    button.lt-btn:not(.icon) { justify-content: center; }
    .err { color: var(--danger); margin: 0; }
    .on { color: var(--primary); font-weight: 700; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);
  protected readonly prefs = inject(PrefsService);
  protected readonly langs: Lang[] = ['it', 'en'];

  protected email = this.auth.session()?.email ?? localStorage.getItem('lt.email') ?? '';
  protected pin = '';
  protected readonly step = signal<'email' | 'pin'>('email');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async send() {
    if (!this.email.trim()) return;
    await this.run(async () => {
      await this.auth.requestPin(this.email.trim());
      localStorage.setItem('lt.email', this.email.trim());
      this.step.set('pin');
    });
  }

  protected async enter() {
    await this.run(async () => {
      await this.auth.login(this.email.trim(), this.pin.trim());
      localStorage.setItem('lt.email', this.email.trim());
      await this.router.navigateByUrl('/');
    });
  }

  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (err) {
      const e = err as HttpErrorResponse;
      const key: TKey =
        e.status === 0 ? 'err.network'
        : e.error?.message === 'locked' ? 'login.locked'
        : e.error?.message === 'too-soon' ? 'login.tooSoon'
        : e.status === 401 ? 'login.invalid'
        : 'err.generic';
      this.error.set(this.i18n.t(key));
    } finally {
      this.busy.set(false);
    }
  }
}
