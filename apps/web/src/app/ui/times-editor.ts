import { ChangeDetectionStrategy, Component, computed, inject, input, model, signal } from '@angular/core';
import { LabTime } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { DurationInput, Icon, newId } from './ui';

const NEW_LAB = '__new__';

/**
 * Tempi di una lavorazione. Con un tempo solo il laboratorio è facoltativo;
 * dal secondo in poi ogni riga vuole il suo laboratorio, diverso dagli altri.
 */
@Component({
  selector: 'lt-times-editor',
  imports: [TPipe, Icon, DurationInput],
  template: `
    @for (t of times(); track $index; let i = $index) {
      <div class="row gap line">
        <lt-duration-input [value]="t.time" (valueChange)="setTime(i, $event)" [label]="'times.time' | t" />
        @if (adding() === i) {
          <input #nl class="lt-input grow" [placeholder]="'times.newLabPh' | t" (keydown.enter)="createLab(i, nl.value)"
                 (keydown.escape)="adding.set(null)" (blur)="createLab(i, nl.value)" [attr.aria-label]="'times.lab' | t" />
        } @else {
          <select class="lt-select grow" [class.invalid]="labError(i)" (change)="setLab(i, $any($event.target))"
                  [attr.aria-label]="'times.lab' | t">
            <option value="" [selected]="!t.labId">{{ (times().length > 1 ? 'times.pickLab' : 'times.anyLab') | t }}</option>
            @for (l of data.labs(); track l.id) {
              <option [value]="l.id" [selected]="t.labId === l.id" [disabled]="usedElsewhere(l.id, i)">{{ l.name }}</option>
            }
            <option [value]="newLab">{{ 'times.newLab' | t }}</option>
          </select>
        }
        <button class="lt-btn icon danger" type="button" [disabled]="required() && times().length === 1" (click)="remove(i)"
                [title]="'common.delete' | t">
          <lt-icon name="close" [size]="18" />
        </button>
      </div>
    } @empty {
      <p class="muted small none">{{ 'times.none' | t }}</p>
    }
    @if (invalid()) {
      <p class="small err">{{ 'times.labRequired' | t }}</p>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: .35rem; align-items: flex-start; }
    .line { width: 100%; }
    .none, .err { margin: 0; }
    .err { color: var(--danger); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesEditor {
  protected readonly data = inject(DataService);
  readonly times = model<LabTime[]>([]);
  /** Almeno un tempo (le parti). */
  readonly required = input(false);
  protected readonly newLab = NEW_LAB;
  /** Riga in cui si sta scrivendo il nome di un nuovo laboratorio. */
  protected readonly adding = signal<number | null>(null);

  protected readonly invalid = computed(() => this.times().some((_, i) => this.labError(i)));

  protected labError(i: number): boolean {
    const list = this.times();
    if (list.length < 2) return false;
    const lab = list[i].labId;
    return !lab || list.some((t, j) => j !== i && t.labId === lab);
  }

  protected usedElsewhere(labId: string, i: number) {
    return this.times().some((t, j) => j !== i && t.labId === labId);
  }

  private update(i: number, change: Partial<LabTime>) {
    this.times.set(
      this.times().map((t, j) => {
        if (j !== i) return t;
        const next = { ...t, ...change };
        if (!next.labId) delete next.labId;
        return next;
      }),
    );
  }

  protected setTime(i: number, value: number | undefined) {
    this.update(i, { time: value ?? 0 });
  }

  protected setLab(i: number, select: HTMLSelectElement) {
    if (select.value === NEW_LAB) {
      select.value = this.times()[i].labId ?? '';
      this.adding.set(i);
      setTimeout(() => document.querySelector<HTMLInputElement>('lt-times-editor input.grow')?.focus());
      return;
    }
    this.update(i, { labId: select.value || undefined });
  }

  /** Crea il laboratorio (o riusa quello con lo stesso nome) e lo assegna alla riga. */
  protected async createLab(i: number, name: string) {
    if (this.adding() !== i) return;
    this.adding.set(null);
    const clean = name.trim();
    if (!clean) return;
    const existing = this.data.labs().find((l) => l.name.toLowerCase() === clean.toLowerCase());
    const lab = existing ?? { id: newId(), name: clean };
    if (!existing && !(await this.data.saveLabs([...this.data.labs(), lab]))) return;
    this.update(i, { labId: lab.id });
  }

  protected add() {
    this.times.set([...this.times(), { time: 0 }]);
  }

  protected remove(i: number) {
    this.times.set(this.times().filter((_, j) => j !== i));
  }
}
