import { inject, Injectable, signal } from '@angular/core';
import { DataService } from './data.service';
import { isDesktop, nl } from './desktop/neutralino';
import {
  AppRelease,
  compareVersions,
  finishUpdate,
  installRelease,
  latestRelease,
  otherInstances,
  UpdateBlocker,
  updateBlocker,
} from './desktop/updater';
import { I18n } from './i18n';
import { PrefsService } from './prefs.service';

/** Repository GitHub le cui release sono gli aggiornamenti dell'app. */
export const UPDATE_REPO = 'leolmi/linetime';

/** Pausa dopo l'avvio prima di cercare aggiornamenti: prima si apre l'app. */
const STARTUP_DELAY = 3000;

export type UpdateChoice = 'install' | 'skip' | 'later';

export interface UpdateOffer {
  release: AppRelease;
  current: string;
  blocker: UpdateBlocker | null;
  /** Altre finestre dell'app aperte. */
  others: number;
  resolve: (choice: UpdateChoice) => void;
}

const message = (err: unknown) => String((err as { message?: string })?.message ?? err);

/**
 * Aggiornamenti dell'app desktop dalle release GitHub: cercati all'avvio (se l'impostazione è
 * attiva) o su richiesta, installati solo dopo la conferma dell'utente.
 */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  private readonly data = inject(DataService);
  private readonly prefs = inject(PrefsService);
  private readonly i18n = inject(I18n);

  readonly available = isDesktop();
  readonly version = window.NL_APPVERSION ?? '';
  readonly busy = signal(false);
  /** Versione nuova proposta all'utente (dialogo aperto). */
  readonly offer = signal<UpdateOffer | null>(null);

  async startup(): Promise<void> {
    if (!this.available) return;
    if (this.version) void nl().window.setTitle(`linetime ${this.version}`).catch(() => undefined);
    const done = await finishUpdate().catch(() => null);
    if (done) this.data.notify(this.i18n.t('update.installed', done.to), 'success');
    if (this.prefs.checkUpdates()) setTimeout(() => void this.check(false), STARTUP_DELAY);
  }

  /** `manual`: chiesto dall'utente, che vede sempre l'esito e a cui si ripropone anche una versione saltata. */
  async check(manual: boolean): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    if (manual) this.data.notify(this.i18n.t('update.checking'));
    try {
      const release = await latestRelease(UPDATE_REPO);
      if (!release || compareVersions(release.version, this.version) <= 0) {
        if (manual) this.data.notify(this.i18n.t('update.none', this.version));
        return;
      }
      if (!manual && this.prefs.skippedVersion() === release.version) return;
      const [blocker, others] = await Promise.all([updateBlocker(), otherInstances().catch(() => 0)]);
      const choice = await new Promise<UpdateChoice>((resolve) =>
        this.offer.set({ release, current: this.version, blocker, others, resolve }),
      );
      this.offer.set(null);
      if (choice === 'skip') this.prefs.skippedVersion.set(release.version);
      if (choice === 'install') await this.install(release);
    } catch (err) {
      // all'avvio un errore (es. offline) non merita un messaggio
      if (manual) this.data.notify(this.i18n.t('update.error', message(err)), 'error');
      else console.warn('Update check failed', err);
    } finally {
      this.busy.set(false);
    }
  }

  private async install(release: AppRelease): Promise<void> {
    this.data.notify(this.i18n.t('update.downloading', release.version));
    try {
      await installRelease(release, {
        title: this.i18n.t('update.title'),
        waitOthers: this.i18n.t('update.waitOthers'),
        failed: this.i18n.t('update.failed'),
      });
    } catch (err) {
      this.data.notify(this.i18n.t('update.installError', message(err)), 'error');
    }
  }
}
