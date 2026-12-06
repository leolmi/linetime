import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { productIcon, wrapSvg } from './product-icons.data';
import { PrefsService } from '../core/prefs.service';

export * from './product-icons.data';

/** Icona di categoria prodotto: `<lt-product-icon [icon]="p.icon" [size]="32" />`. */
@Component({
  selector: 'lt-product-icon',
  template: '',
  host: {
    '[innerHTML]': 'html()',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[attr.title]': 'title()',
    role: 'img',
    '[attr.aria-label]': 'title()',
  },
  styles: `:host { display: inline-block; flex: none; line-height: 0; } :host ::ng-deep svg { width: 100%; height: 100%; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductIconView {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly prefs = inject(PrefsService);
  readonly icon = input<string | undefined>();
  readonly size = input(24);

  private readonly def = computed(() => productIcon(this.icon()));
  // Contenuto statico definito sopra: sicuro da marcare come trusted.
  protected readonly html = computed(() => this.sanitizer.bypassSecurityTrustHtml(wrapSvg(this.def().svg)));
  protected readonly title = computed(() => this.def().label[this.prefs.lang()]);
}
