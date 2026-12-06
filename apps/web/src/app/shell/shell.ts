import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { DataService } from '../core/data.service';
import { openFolder } from '../core/desktop/neutralino';
import { BACKEND } from '../core/env';
import { dataFolder } from '../core/platform';
import { UpdateService } from '../core/update.service';
import { Lang, TPipe } from '../core/i18n';
import { PrefsService, Theme } from '../core/prefs.service';
import { Icon } from '../ui/ui';
import { UpdateDialog } from './update-dialog';

@Component({
  selector: 'lt-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe, Icon, UpdateDialog],
  template: `
    <header class="bar">
      <a class="brand" routerLink="/repertoire"><lt-icon name="timer" [size]="24" />{{ 'app.title' | t }}</a>
      <nav class="nav">
        @for (item of nav; track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active">
            <lt-icon [name]="item.icon" /><span>{{ item.label | t }}</span>
          </a>
        }
      </nav>
      <div class="menu-wrap">
        <button class="lt-btn icon" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()" aria-label="menu">
          <lt-icon name="settings" [size]="22" />
        </button>
        @if (menu()) {
          <button class="backdrop" aria-label="close" (click)="menu.set(false)"></button>
          <div class="menu card stack">
            @if (withLogin) {
              <div class="muted small">{{ auth.session()?.email }}</div>
            }
            <div>
              <div class="lt-label">{{ 'prefs.theme' | t }}</div>
              <div class="seg">
                @for (th of themes; track th.id) {
                  <button [class.on]="prefs.theme() === th.id" (click)="prefs.theme.set(th.id)" [title]="th.label | t">
                    <lt-icon [name]="th.icon" />
                  </button>
                }
              </div>
            </div>
            <div>
              <div class="lt-label">{{ 'prefs.lang' | t }}</div>
              <div class="seg">
                @for (l of langs; track l) {
                  <button [class.on]="prefs.lang() === l" (click)="prefs.lang.set(l)">{{ l.toUpperCase() }}</button>
                }
              </div>
            </div>
            <label class="lt-check">
              <input type="checkbox" [checked]="prefs.showSeconds()" (change)="prefs.showSeconds.set($any($event.target).checked)" />
              {{ 'prefs.seconds' | t }}
            </label>
            @if (update.available) {
              <label class="lt-check">
                <input type="checkbox" [checked]="prefs.checkUpdates()" (change)="prefs.checkUpdates.set($any($event.target).checked)" />
                {{ 'update.atStartup' | t }}
              </label>
              <button class="lt-btn" [disabled]="update.busy()" (click)="menu.set(false); update.check(true)">
                <lt-icon name="update" />{{ 'update.check' | t }}
              </button>
            }
            @if (dataDir) {
              <button class="lt-btn" (click)="openData()"><lt-icon name="folder_open" />{{ 'prefs.dataFolder' | t }}</button>
            }
            @if (withLogin) {
              <button class="lt-btn" (click)="auth.logout()"><lt-icon name="logout" />{{ 'nav.logout' | t }}</button>
            }
            @if (update.version) {
              <div class="muted small">{{ 'app.title' | t }} {{ update.version }}</div>
            }
          </div>
        }
      </div>
    </header>
    <main>
      @if (data.loaded()) {
        <router-outlet />
      } @else {
        <p class="muted">{{ 'common.loading' | t }}</p>
      }
    </main>
    <lt-update-dialog />
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 100vh; }
    .bar {
      position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 1rem;
      padding: .5rem 1rem; background: var(--surface); border-bottom: 1px solid var(--border);
    }
    .brand { display: flex; align-items: center; gap: .4rem; font-weight: 700; font-size: 1.1rem; color: var(--primary); text-decoration: none; }
    .nav { display: flex; gap: .25rem; flex: 1; overflow-x: auto; }
    .nav a {
      display: flex; align-items: center; gap: .35rem; padding: .4rem .7rem; border-radius: var(--radius);
      color: var(--text-muted); text-decoration: none; white-space: nowrap;
    }
    .nav a:hover { background: var(--surface-2); color: var(--text); }
    .nav a.active { background: var(--primary-soft); color: var(--primary-strong); }
    @media (max-width: 640px) { .nav a span { display: none; } .brand { font-size: 0; } }
    .menu-wrap { position: relative; }
    .backdrop { position: fixed; inset: 0; z-index: 5; background: none; border: 0; cursor: default; }
    .menu { position: absolute; right: 0; top: calc(100% + .4rem); width: 230px; z-index: 6; }
    .seg { display: flex; border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
    .seg button { flex: 1; padding: .35rem; border: 0; background: var(--surface); color: var(--text); cursor: pointer; font: inherit; }
    .seg button + button { border-left: 1px solid var(--border); }
    .seg button.on { background: var(--primary-soft); color: var(--primary-strong); }
    main { flex: 1; padding: 1rem; max-width: 1200px; width: 100%; margin: 0 auto; }
  `,
  host: { '(document:keydown.escape)': 'menu.set(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly data = inject(DataService);
  protected readonly prefs = inject(PrefsService);
  protected readonly update = inject(UpdateService);
  protected readonly menu = signal(false);
  protected readonly withLogin = BACKEND === 'api';
  protected readonly dataDir = dataFolder();

  protected readonly nav = [
    { path: '/repertoire', icon: 'list_alt', label: 'nav.repertoire' as const },
    { path: '/products', icon: 'account_tree', label: 'nav.products' as const },
    { path: '/accessories', icon: 'extension', label: 'nav.accessories' as const },
    { path: '/associations', icon: 'link', label: 'nav.associations' as const },
  ];
  protected readonly themes: { id: Theme; icon: string; label: 'prefs.theme.light' | 'prefs.theme.dark' | 'prefs.theme.auto' }[] = [
    { id: 'light', icon: 'light_mode', label: 'prefs.theme.light' },
    { id: 'dark', icon: 'dark_mode', label: 'prefs.theme.dark' },
    { id: 'auto', icon: 'contrast', label: 'prefs.theme.auto' },
  ];
  protected readonly langs: Lang[] = ['it', 'en'];

  ngOnInit() {
    this.data.load().catch((err) => this.data.notifyError(err));
    void this.update.startup();
  }

  protected openData() {
    this.menu.set(false);
    if (this.dataDir) openFolder(this.dataDir).catch((err) => this.data.notifyError(err));
  }
}
