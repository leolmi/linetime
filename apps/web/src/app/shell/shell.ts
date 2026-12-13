import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { DataService, DemoSet } from '../core/data.service';
import { openFolder } from '../core/desktop/neutralino';
import { BACKEND } from '../core/env';
import { dataFolder } from '../core/platform';
import { UpdateService } from '../core/update.service';
import { I18n, Lang, TKey, TPipe } from '../core/i18n';
import { PrefsService, Theme } from '../core/prefs.service';
import { ConfirmService, Icon } from '../ui/ui';
import { UpdateDialog } from './update-dialog';

const THEMES: { id: Theme; icon: string; label: TKey }[] = [
  { id: 'light', icon: 'light_mode', label: 'prefs.theme.light' },
  { id: 'dark', icon: 'dark_mode', label: 'prefs.theme.dark' },
  { id: 'auto', icon: 'contrast', label: 'prefs.theme.auto' },
];

/** Contenitore: barra laterale a icone (pagine in alto, tema e impostazioni in basso) e vista principale. */
@Component({
  selector: 'lt-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe, Icon, UpdateDialog],
  template: `
    <aside class="side">
      <a class="brand" routerLink="/home" [title]="'app.title' | t"><lt-icon name="timer" [size]="26" /></a>
      <nav class="nav">
        @for (item of nav; track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active" [title]="item.label | t" [attr.aria-label]="item.label | t">
            <lt-icon [name]="item.icon" [size]="24" />
          </a>
        }
      </nav>
      <span class="grow"></span>
      <a class="side-btn" routerLink="/help" routerLinkActive="active" [title]="'nav.help' | t" [attr.aria-label]="'nav.help' | t">
        <lt-icon name="help" [size]="22" />
      </a>
      <button class="side-btn" (click)="nextTheme()" [title]="('prefs.theme' | t) + ': ' + (theme().label | t)"
              [attr.aria-label]="'prefs.theme' | t">
        <lt-icon [name]="theme().icon" [size]="22" />
      </button>
      <div class="menu-wrap">
        <button class="side-btn" [class.active]="menu()" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()"
                [title]="'prefs.settings' | t" [attr.aria-label]="'prefs.settings' | t">
          <lt-icon name="settings" [size]="22" />
        </button>
        @if (menu()) {
          <button class="backdrop" aria-label="close" (click)="menu.set(false)"></button>
          <div class="menu card stack">
            <h3>{{ 'prefs.settings' | t }}</h3>
            @if (withLogin) {
              @if (auth.user(); as u) { <div class="muted small">{{ u.name || u.email }}</div> }
            }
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
            <label class="lt-check">
              <input type="checkbox" [checked]="prefs.minutesOnly()" (change)="prefs.minutesOnly.set($any($event.target).checked)" />
              {{ 'prefs.minutesOnly' | t }}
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
            <button class="lt-btn" (click)="loadDemo()"><lt-icon name="science" />{{ 'prefs.demo' | t }}</button>
            @if (withLogin) {
              <button class="lt-btn" (click)="auth.logout()"><lt-icon name="logout" />{{ 'nav.logout' | t }}</button>
            }
            @if (update.version) {
              <div class="muted small">{{ 'app.title' | t }} {{ update.version }}</div>
            }
          </div>
        }
      </div>
    </aside>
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
    :host { display: grid; grid-template-columns: 56px 1fr; grid-template-rows: 100%; height: 100vh; overflow: hidden; }
    lt-update-dialog { position: absolute; }
    .side {
      display: flex; flex-direction: column; align-items: center; gap: .35rem; padding: .6rem 0;
      background: var(--g-side); z-index: 5;
    }
    .brand { color: var(--primary); padding: .25rem; margin-bottom: .5rem; }
    .nav { display: flex; flex-direction: column; gap: .35rem; }
    .nav a, .side-btn {
      display: grid; place-items: center; width: 40px; height: 40px; border-radius: var(--radius);
      color: var(--text-muted); background: none; border: 0; cursor: pointer; text-decoration: none;
    }
    .nav a:hover, .side-btn:hover { background: var(--g-btn-hover); color: var(--text); }
    .nav a.active, .side-btn.active { background: var(--g-soft); color: var(--primary-strong); }
    .menu-wrap { position: relative; }
    .backdrop { position: fixed; inset: 0; z-index: 5; background: none; border: 0; cursor: default; }
    .menu { position: absolute; left: calc(100% + .5rem); bottom: 0; width: 250px; z-index: 6; }
    .menu h3 { margin: 0; }
    .menu > .lt-btn { align-self: stretch; width: 100%; justify-content: flex-start; text-align: left; }
    .seg { display: flex; gap: 2px; padding: 2px; background: var(--g-field); border-radius: var(--radius); }
    .seg button { flex: 1; padding: .35rem; border: 0; border-radius: calc(var(--radius) - 2px); background: none; color: var(--text); cursor: pointer; font: inherit; }
    .seg button:hover:not(.on) { background: var(--g-btn-hover); }
    .seg button.on { background: var(--g-soft); color: var(--primary-strong); }
    main { min-width: 0; min-height: 0; padding: .75rem; overflow: auto; }
    /* telefono: barra in basso, vista principale a tutta larghezza */
    @media (max-width: 760px) {
      :host { grid-template-columns: 1fr; grid-template-rows: 1fr auto; height: 100dvh; }
      .side {
        order: 2; flex-direction: row; justify-content: space-around; gap: 0;
        padding: .3rem .5rem calc(.3rem + env(safe-area-inset-bottom));
      }
      .brand { display: none; }
      .nav { flex-direction: row; gap: 0; display: contents; }
      .side > .grow { display: none; }
      .nav a, .side-btn { width: 44px; height: 44px; }
      .menu { left: auto; right: 0; bottom: calc(100% + .5rem); width: min(280px, calc(100vw - 1rem)); }
      main { padding: .5rem; }
    }
  `,
  host: { '(document:keydown.escape)': 'menu.set(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly data = inject(DataService);
  protected readonly prefs = inject(PrefsService);
  protected readonly update = inject(UpdateService);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);
  protected readonly menu = signal(false);
  protected readonly withLogin = BACKEND === 'api';
  protected readonly dataDir = dataFolder();

  protected readonly nav = [
    { path: '/home', icon: 'home', label: 'nav.home' as const },
    { path: '/assembly', icon: 'construction', label: 'nav.assembly' as const },
    { path: '/registry', icon: 'inventory_2', label: 'nav.registry' as const },
  ];
  protected readonly langs: Lang[] = ['it', 'en'];
  protected readonly theme = computed(() => THEMES.find((t) => t.id === this.prefs.theme()) ?? THEMES[2]);

  ngOnInit() {
    this.data.load().catch((err) => this.data.notifyError(err));
    void this.update.startup();
  }

  /** Chiaro → scuro → sistema. */
  protected nextTheme() {
    const i = THEMES.findIndex((t) => t.id === this.prefs.theme());
    this.prefs.theme.set(THEMES[(i + 1) % THEMES.length].id);
  }

  protected async loadDemo() {
    this.menu.set(false);
    const set = await this.confirm.choose<DemoSet>(
      this.i18n.t('prefs.demoConfirm'),
      [
        { id: 'base', label: 'prefs.demo.base' },
        { id: 'bags', label: 'prefs.demo.bags' },
      ],
      'prefs.demo',
    );
    if (set) await this.data.loadDemo(set);
  }

  protected openData() {
    this.menu.set(false);
    if (this.dataDir) openFolder(this.dataDir).catch((err) => this.data.notifyError(err));
  }
}
