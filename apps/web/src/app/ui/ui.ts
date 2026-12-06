import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  Injectable,
  input,
  model,
  Pipe,
  PipeTransform,
  signal,
  viewChild,
} from '@angular/core';
import { formatDuration, parseDuration } from '@linetime/shared';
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

/** Durata in secondi formattata secondo la preferenza "mostra secondi". */
@Pipe({ name: 'dur', pure: false })
export class DurPipe implements PipeTransform {
  private readonly prefs = inject(PrefsService);
  transform(value: number | null | undefined): string {
    return value == null ? '' : formatDuration(value, this.prefs.showSeconds() || value % 60 !== 0);
  }
}

/** Campo durata `h:mm[:ss]` legato a un valore in secondi. */
@Component({
  selector: 'lt-duration-input',
  imports: [TPipe],
  template: `<input
    class="lt-input mono"
    [class.invalid]="invalid()"
    [value]="text()"
    [placeholder]="'time.format' | t"
    [attr.aria-label]="label()"
    inputmode="numeric"
    (input)="onInput($any($event.target).value)"
    (blur)="normalize()"
  />`,
  styles: `:host { display: inline-block; } input { width: 7.5em; text-align: right; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DurationInput {
  private readonly prefs = inject(PrefsService);
  readonly value = model<number | undefined>(undefined);
  readonly label = input<string>('');
  protected readonly text = signal('');
  protected readonly invalid = signal(false);

  constructor() {
    effect(() => {
      const v = this.value();
      const current = parseDuration(this.text());
      if (v !== current) this.text.set(v == null ? '' : formatDuration(v, this.prefs.showSeconds() || v % 60 !== 0));
    });
  }

  protected onInput(text: string) {
    this.text.set(text);
    const parsed = parseDuration(/^\d+$/.test(text.trim()) ? `${text.trim()}:00` : text);
    this.invalid.set(parsed == null);
    if (parsed != null) this.value.set(parsed);
  }

  protected normalize() {
    const v = this.value();
    if (v != null && !this.invalid()) this.text.set(formatDuration(v, this.prefs.showSeconds() || v % 60 !== 0));
  }
}

/** Dialogo di conferma fatto in casa (elemento <dialog> nativo). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<{ text: string; ok: TKey; resolve: (ok: boolean) => void } | null>(null);

  ask(text: string, ok: TKey = 'common.delete'): Promise<boolean> {
    this.request()?.resolve(false);
    return new Promise((resolve) => this.request.set({ text, ok, resolve }));
  }
}

@Component({
  selector: 'lt-confirm',
  imports: [TPipe, Icon],
  template: `<dialog #dlg class="lt-dialog" (cancel)="close(false)">
    @if (svc.request(); as r) {
      <p class="row gap"><lt-icon name="help" [size]="24" />{{ r.text }}</p>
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
