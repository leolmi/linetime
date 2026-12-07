import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, model, viewChild } from '@angular/core';
import { PrefsService } from '../core/prefs.service';
import { TPipe } from '../core/i18n';
import { PRODUCT_ICONS, productIcon, ProductIconView } from './product-icons';
import { Icon } from './ui';

/** Pulsante con l'icona attuale: apre un dialogo con tutte le icone; la scelta cambia solo l'icona. */
@Component({
  selector: 'lt-icon-picker',
  imports: [TPipe, Icon, ProductIconView],
  template: `
    @if (compact()) {
      <button type="button" class="lt-btn icon only" (click)="open()" [title]="('icon.choose' | t) + ': ' + label()">
        <lt-product-icon [icon]="icon()" [size]="34" class="pi" />
      </button>
    } @else {
      <button type="button" class="lt-btn current" (click)="open()" [title]="'icon.choose' | t">
        <lt-product-icon [icon]="icon()" [size]="28" class="pi" />
        <span>{{ label() }}</span>
        <lt-icon name="expand_more" [size]="18" class="muted" />
      </button>
    }
    <dialog #dlg class="lt-dialog" tabindex="-1" (cancel)="close()" (keydown.escape)="close()" (click)="backdrop($event)">
      <h2>{{ 'icon.choose' | t }}</h2>
      <div class="grid" role="radiogroup" [attr.aria-label]="'icon.choose' | t">
        @for (ic of icons; track ic.id) {
          <button type="button" role="radio" class="tile" [class.on]="current() === ic.id" [attr.aria-checked]="current() === ic.id"
                  (click)="pick(ic.id)">
            <lt-product-icon [icon]="ic.id" [size]="44" />
            <span>{{ ic.label[prefs.lang()] }}</span>
          </button>
        }
      </div>
      <div class="row end">
        <button type="button" class="lt-btn" (click)="close()">{{ 'common.cancel' | t }}</button>
      </div>
    </dialog>
  `,
  styles: `
    .current { gap: .5rem; padding: .25rem .6rem .25rem .35rem; }
    .only { padding: .2rem; background: var(--g-btn); }
    .pi { color: var(--primary); }
    dialog { width: min(640px, 92vw); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: .5rem; margin-bottom: 1rem; }
    .tile {
      display: flex; flex-direction: column; align-items: center; gap: .35rem; padding: .75rem .35rem;
      border: 0; border-radius: calc(var(--radius) * 1.5); background: var(--g-btn); color: var(--primary);
      font: inherit; font-size: .85rem; cursor: pointer;
    }
    .tile span { color: var(--text); text-align: center; }
    .tile:hover { background: var(--g-btn-hover); }
    .tile.on { background: var(--g-soft); }
    .tile.on span { color: var(--primary-strong); font-weight: 600; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconPicker {
  protected readonly prefs = inject(PrefsService);
  readonly icon = model<string | undefined>();
  /** Solo l'icona, senza nome. */
  readonly compact = input(false);
  protected readonly icons = PRODUCT_ICONS;
  protected readonly current = computed(() => productIcon(this.icon()).id);
  protected readonly label = computed(() => productIcon(this.icon()).label[this.prefs.lang()]);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected open() {
    this.dlg().nativeElement.showModal();
  }

  protected close() {
    this.dlg().nativeElement.close();
  }

  /** Clic fuori dal riquadro (sullo sfondo del dialogo) = annulla. */
  protected backdrop(ev: MouseEvent) {
    if (ev.target === this.dlg().nativeElement) this.close();
  }

  protected pick(id: string) {
    this.icon.set(id);
    this.close();
  }
}
