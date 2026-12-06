import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, model, signal, viewChild } from '@angular/core';
import { findPath } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { TargetPicker } from './target-picker';
import { Icon } from './ui';

/** Compatibilità di una parte: una scritta cliccabile che apre il dialogo di scelta. */
@Component({
  selector: 'lt-compat-picker',
  imports: [TPipe, Icon, TargetPicker],
  template: `
    <button type="button" class="link" (click)="open()">
      <lt-icon name="link" [size]="18" />{{ label() }}
    </button>
    <dialog #dlg class="lt-dialog" (cancel)="close()">
      <h2>{{ 'parts.compat' | t }}</h2>
      <p class="muted small">{{ (draft().length ? 'parts.compatHint' : 'parts.compatAll') | t }}</p>
      <div class="list"><lt-target-picker [(targets)]="draft" /></div>
      <div class="row gap end">
        <button type="button" class="lt-btn" [disabled]="!draft().length" (click)="draft.set([])">{{ 'parts.compatReset' | t }}</button>
        <span class="grow"></span>
        <button type="button" class="lt-btn" (click)="close()">{{ 'common.cancel' | t }}</button>
        <button type="button" class="lt-btn primary" (click)="confirm()">{{ 'common.ok' | t }}</button>
      </div>
    </dialog>
  `,
  styles: `
    .link {
      display: inline-flex; align-items: center; gap: .35rem; padding: .2rem 0; border: 0; background: none;
      color: var(--primary); font: inherit; cursor: pointer; text-align: left;
    }
    .link:hover { text-decoration: underline; }
    dialog { width: min(520px, 92vw); }
    .list { max-height: 55vh; overflow: auto; margin-bottom: 1rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompatPicker {
  private readonly data = inject(DataService);
  private readonly i18n = inject(I18n);
  readonly targets = model<string[]>([]);
  protected readonly draft = signal<string[]>([]);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  /** "Compatibile con tutti i prodotti", o i nomi (fino a due), o quanti sono. */
  protected readonly label = computed(() => {
    const names = this.targets()
      .map((id) => {
        for (const p of this.data.products()) {
          const path = findPath(p, id);
          if (path) return [p.name, ...path.map((n) => n.name)].join(' › ');
        }
        return null;
      })
      .filter((n): n is string => !!n);
    if (!names.length) return this.i18n.t('parts.compatAllShort');
    if (names.length <= 2) return this.i18n.t('parts.compatWith', names.join(', '));
    return this.i18n.t('parts.compatMany', names.length);
  });

  protected open() {
    this.draft.set([...this.targets()]);
    this.dlg().nativeElement.showModal();
  }

  protected close() {
    this.dlg().nativeElement.close();
  }

  protected confirm() {
    this.targets.set(this.draft());
    this.close();
  }
}
