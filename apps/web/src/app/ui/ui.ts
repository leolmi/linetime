import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injectable,
  input,
  model,
  signal,
  untracked,
  viewChild,
  WritableSignal,
} from '@angular/core';
import { durationParts, formatDuration, formatDurationUnits, parseDuration } from '@linetime/shared';
import { PrefsService } from '../core/prefs.service';
import { TKey, TPipe } from '../core/i18n';

export const newId = () => crypto.randomUUID();

/** Icona Material Symbols: `<lt-icon name="edit" />`. */
@Component({
  selector: 'lt-icon',
  template: `{{ name() }}`,
  host: { class: 'material-symbols-outlined lt-icon', 'aria-hidden': 'true', '[style.font-size.px]': 'size()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
  readonly name = input.required<string>();
  readonly size = input<number>(20);
}

/**
 * Durata in secondi con le unità piccole ai piedi dei numeri (3h09m30s), secondo la
 * preferenze "mostra secondi" e "solo minuti". Con `max` diverso da `value` mostra un intervallo.
 */
@Component({
  selector: 'lt-dur',
  template: `
    @for (part of parts(); track $index) {
      @if (part.sep) { <span class="sep">–</span> }
      @else if (part.sup) { <span class="sup">{{ part.n }}</span> }
      @else { <span class="n">{{ part.n }}</span><span class="u">{{ part.u }}</span> }
    }
  `,
  styles: `
    :host { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .u, .sup { font-size: .62em; font-weight: 400; opacity: .7; margin: 0 .2em 0 .05em; }
    .sup { vertical-align: super; line-height: 0; margin-left: 0; }
    .u:last-child, .sup:last-child { margin-right: 0; }
    .sep { margin: 0 .2em; }
  `,
  host: { '[attr.title]': 'title()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dur {
  private readonly prefs = inject(PrefsService);
  readonly value = input<number | null | undefined>(null);
  readonly max = input<number | null | undefined>(null);

  protected readonly parts = computed(() => {
    const v = this.value();
    if (v == null) return [];
    const sec = this.prefs.showSeconds();
    const min = this.prefs.minutesOnly();
    const max = this.max();
    const one = (x: number) => durationParts(x, sec, min).map((p) => ({ ...p, sep: false }));
    return max == null || max === v ? one(v) : [...one(v), { n: '', u: '', sep: true, sup: false }, ...one(max)];
  });
  /** Valore esatto (con i secondi) al passaggio del mouse. */
  protected readonly title = computed(() => {
    const v = this.value();
    const max = this.max();
    if (v == null) return null;
    const exact = (x: number) => formatDurationUnits(x, true, this.prefs.minutesOnly());
    return exact(v) + (max != null && max !== v ? ` – ${exact(max)}` : '');
  });
}

/** Campo durata `h:mm[:ss]` (o `m[:ss]` con la preferenza "solo minuti") legato a un valore in secondi. */
@Component({
  selector: 'lt-duration-input',
  imports: [TPipe],
  template: `<input
    class="lt-input mono"
    [class.invalid]="invalid()"
    [value]="text()"
    [placeholder]="(prefs.minutesOnly() ? 'time.formatMin' : 'time.format') | t"
    [attr.aria-label]="label()"
    inputmode="numeric"
    (input)="onInput($any($event.target).value)"
    (blur)="normalize()"
  />`,
  styles: `:host { display: inline-block; } input { width: 7.5em; text-align: right; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DurationInput {
  protected readonly prefs = inject(PrefsService);
  readonly value = model<number | undefined>(undefined);
  readonly label = input<string>('');
  protected readonly text = signal('');
  protected readonly invalid = signal(false);

  constructor() {
    effect(() => {
      const v = this.value();
      const current = untracked(() => this.parse(this.text()));
      if (v !== current) this.text.set(v == null ? '' : untracked(() => this.format(v)));
    });
    // Cambiando le preferenze sul formato il campo si riallinea.
    effect(() => {
      this.prefs.showSeconds();
      this.prefs.minutesOnly();
      untracked(() => {
        this.invalid.set(false);
        this.normalize();
      });
    });
  }

  private format(v: number) {
    return formatDuration(v, this.prefs.showSeconds(), this.prefs.minutesOnly());
  }

  /** Un numero solo vale ore (o minuti, con "solo minuti"). */
  private parse(text: string) {
    const minutes = this.prefs.minutesOnly();
    return parseDuration(!minutes && /^\d+$/.test(text.trim()) ? `${text.trim()}:00` : text, minutes);
  }

  protected onInput(text: string) {
    this.text.set(text);
    const parsed = this.parse(text);
    this.invalid.set(parsed == null);
    if (parsed != null) this.value.set(parsed);
  }

  protected normalize() {
    const v = this.value();
    if (v != null && !this.invalid()) this.text.set(this.format(v));
  }
}

/** Dialogo di conferma fatto in casa (elemento <dialog> nativo). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<{
    text: string;
    ok: TKey;
    resolve: (ok: boolean) => void;
    /** Opzioni tra cui scegliere (dialogo di scelta). */
    choices?: { id: string; label: TKey }[];
    selected?: WritableSignal<string>;
  } | null>(null);

  ask(text: string, ok: TKey = 'common.delete'): Promise<boolean> {
    this.request()?.resolve(false);
    return new Promise((resolve) => this.request.set({ text, ok, resolve }));
  }

  /** Conferma con scelta di un'opzione: restituisce l'id scelto, null se annullato. */
  choose<T extends string>(text: string, choices: { id: T; label: TKey }[], ok: TKey): Promise<T | null> {
    this.request()?.resolve(false);
    const selected = signal<string>(choices[0].id);
    return new Promise((res) =>
      this.request.set({ text, ok, choices, selected, resolve: (yes) => res(yes ? (selected() as T) : null) }),
    );
  }
}

@Component({
  selector: 'lt-confirm',
  imports: [TPipe, Icon],
  template: `<dialog #dlg class="lt-dialog" (cancel)="close(false)">
    @if (svc.request(); as r) {
      <p class="row gap"><lt-icon name="help" [size]="24" />{{ r.text }}</p>
      @if (r.choices && r.selected; as sel) {
        <div class="stack choices">
          @for (c of r.choices; track c.id) {
            <label class="lt-check">
              <input type="radio" name="lt-confirm-choice" [checked]="sel() === c.id" (change)="sel.set(c.id)" />
              {{ c.label | t }}
            </label>
          }
        </div>
      }
      <div class="row gap end">
        <button class="lt-btn" (click)="close(false)">{{ 'common.cancel' | t }}</button>
        <button class="lt-btn danger" (click)="close(true)">{{ r.ok | t }}</button>
      </div>
    }
  </dialog>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  protected readonly svc = inject(ConfirmService);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const el = this.dlg().nativeElement;
      if (this.svc.request() && !el.open) el.showModal();
      if (!this.svc.request() && el.open) el.close();
    });
  }

  protected close(ok: boolean) {
    this.svc.request()?.resolve(ok);
    this.svc.request.set(null);
  }
}
