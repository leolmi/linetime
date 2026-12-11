import { DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import type { Lang } from './i18n';
import { settings } from './platform';

export type Theme = 'light' | 'dark' | 'auto';

function stored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const v = settings.get(key) as T | null;
  return v && allowed.includes(v) ? v : fallback;
}

@Injectable({ providedIn: 'root' })
export class PrefsService {
  private readonly doc = inject(DOCUMENT);

  readonly theme = signal<Theme>(stored('theme', ['light', 'dark', 'auto'], 'auto'));
  readonly lang = signal<Lang>(stored('lang', ['it', 'en'], navigator.language.startsWith('it') ? 'it' : 'en'));
  readonly showSeconds = signal(settings.get('seconds') === '1');
  /** Tempi solo in minuti (80m invece di 1h20m). */
  readonly minutesOnly = signal(settings.get('minutesOnly') === '1');
  /** Cerca una versione nuova all'avvio (app desktop). */
  readonly checkUpdates = signal(settings.get('checkUpdates') !== '0');
  /** Versione che l'utente ha scelto di saltare: non viene riproposta all'avvio. */
  readonly skippedVersion = signal(settings.get('skippedVersion') ?? '');
  /** Costo al minuto in euro per stimare il costo delle schede in home (0 = non mostrato). */
  readonly costPerMinute = signal(Math.max(0, Number(settings.get('costPerMinute')) || 0));

  constructor() {
    effect(() => {
      const theme = this.theme();
      settings.set('theme', theme);
      if (theme === 'auto') this.doc.documentElement.removeAttribute('data-theme');
      else this.doc.documentElement.setAttribute('data-theme', theme);
    });
    effect(() => {
      settings.set('lang', this.lang());
      this.doc.documentElement.lang = this.lang();
    });
    effect(() => settings.set('seconds', this.showSeconds() ? '1' : '0'));
    effect(() => settings.set('minutesOnly', this.minutesOnly() ? '1' : '0'));
    effect(() => settings.set('checkUpdates', this.checkUpdates() ? '1' : '0'));
    effect(() => settings.set('skippedVersion', this.skippedVersion()));
    effect(() => settings.set('costPerMinute', String(this.costPerMinute())));
  }
}
