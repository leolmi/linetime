import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { nl } from '../core/desktop/neutralino';
import { TPipe } from '../core/i18n';
import { UpdateChoice, UpdateService } from '../core/update.service';
import { Icon } from '../ui/ui';

/** Versione nuova disponibile: cosa cambia, cosa fa l'aggiornamento e la scelta. */
@Component({
  selector: 'lt-update-dialog',
  imports: [TPipe, Icon],
  template: `<dialog #dlg class="lt-dialog" (cancel)="close('later')">
    @if (svc.offer(); as o) {
      <h3 class="row gap"><lt-icon name="system_update_alt" [size]="24" />{{ 'update.title' | t }}</h3>
      <p>{{ 'update.available' | t: o.release.version : o.current }}</p>
      @if (o.release.notes) {
        <div class="notes">{{ o.release.notes }}</div>
      }
      <p class="muted small">
        {{ 'update.how' | t: (o.release.download.size / 1048576).toFixed(1) }}
        <a href="" (click)="$event.preventDefault(); openPage(o.release.page)">{{ 'update.page' | t }}</a>
      </p>
      @switch (o.blocker?.reason) {
        @case ('dev') {
          <p class="warn"><lt-icon name="block" />{{ 'update.blocked.dev' | t }}</p>
        }
        @case ('readonly') {
          <p class="warn"><lt-icon name="block" />{{ 'update.blocked.readonly' | t: $any(o.blocker).dir }}</p>
        }
        @default {
          @if (o.others) {
            <p class="warn"><lt-icon name="warning" />{{ 'update.others' | t: o.others }}</p>
          }
        }
      }
      <div class="row gap end">
        <button class="lt-btn" (click)="close('skip')">{{ 'update.skip' | t }}</button>
        <button class="lt-btn" (click)="close('later')">{{ 'update.later' | t }}</button>
        <button class="lt-btn primary" [disabled]="!!o.blocker" (click)="close('install')">
          <lt-icon name="system_update_alt" />{{ 'update.install' | t }}
        </button>
      </div>
    }
  </dialog>`,
  styles: `
    dialog { width: min(520px, 90vw); }
    h3 { margin-top: 0; }
    .notes {
      white-space: pre-wrap; max-height: 200px; overflow: auto; padding: .5rem .75rem;
      border-radius: var(--radius); background: var(--surface-2); font-size: .9em;
    }
    a { color: var(--primary); }
    .warn { display: flex; align-items: flex-start; gap: .5rem; color: var(--danger); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpdateDialog {
  protected readonly svc = inject(UpdateService);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const el = this.dlg().nativeElement;
      if (this.svc.offer() && !el.open) el.showModal();
      if (!this.svc.offer() && el.open) el.close();
    });
  }

  protected close(choice: UpdateChoice) {
    this.svc.offer()?.resolve(choice);
  }

  protected openPage(url: string) {
    void nl().os.open(url);
  }
}
