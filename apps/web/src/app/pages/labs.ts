import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Lab } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { ConfirmService, Icon, newId } from '../ui/ui';

/** Anagrafica dei laboratori: servono quando una lavorazione ha più tempi. */
@Component({
  selector: 'lt-labs',
  imports: [TPipe, Icon],
  template: `
    <section class="panel labs">
      <div class="panel-head">
        <h2 class="grow">{{ 'reg.labs' | t }}</h2>
      </div>
      <div class="panel-body pad stack">
        <p class="muted small">{{ 'labs.info' | t }}</p>
        <ul class="list">
          @for (l of data.labs(); track l.id) {
            <li class="row gap">
              <lt-icon name="factory" class="muted" />
              <input #name class="lt-input grow" [value]="l.name" [attr.aria-label]="'common.name' | t"
                     (keydown.enter)="name.blur()" (blur)="rename(l, name)" />
              <span class="muted small uses">{{ 'labs.uses' | t: uses(l.id) }}</span>
              <button class="lt-btn icon danger" (click)="remove(l)" [title]="'common.delete' | t"><lt-icon name="delete" /></button>
            </li>
          } @empty {
            <li class="muted">{{ 'labs.none' | t }}</li>
          }
        </ul>
        <div class="row gap add">
          <input #nl class="lt-input grow" [placeholder]="'times.newLabPh' | t" (keydown.enter)="add(nl)" [attr.aria-label]="'common.name' | t" />
          <button class="lt-btn primary" (click)="add(nl)"><lt-icon name="add" />{{ 'labs.add' | t }}</button>
        </div>
      </div>
    </section>
  `,
  styles: `
    .labs { height: 100%; max-width: 640px; }
    .panel-head h2 { margin: 0; }
    .pad { padding: 1rem; }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: .4rem; }
    .uses { min-width: 5em; text-align: right; }
    .add { max-width: 100%; }
    @media (max-width: 760px) {
      .list .lt-input, .add .lt-input { width: 0; }
      .uses { min-width: 0; }
    }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LabsPage {
  protected readonly data = inject(DataService);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);

  /** Quante lavorazioni (elementi dei prodotti e parti) hanno un tempo per il laboratorio. */
  protected uses(id: string): number {
    const has = (times?: { labId?: string }[]) => (times?.some((t) => t.labId === id) ? 1 : 0);
    const nodes = (list: { times?: { labId?: string }[]; children?: unknown[] }[]): number =>
      list.reduce((n, x) => n + has(x.times) + nodes((x.children ?? []) as never), 0);
    return nodes(this.data.products()) + this.data.accessories().reduce((n, a) => n + has(a.times), 0);
  }

  protected async add(input: HTMLInputElement) {
    const name = input.value.trim();
    if (!name) return;
    if (await this.data.saveLabs([...this.data.labs(), { id: newId(), name }])) input.value = '';
  }

  protected async rename(l: Lab, input: HTMLInputElement) {
    const name = input.value.trim();
    if (name === l.name) return;
    if (!name || !(await this.data.saveLabs(this.data.labs().map((x) => (x.id === l.id ? { ...x, name } : x))))) input.value = l.name;
  }

  protected async remove(l: Lab) {
    if (!(await this.confirm.ask(this.i18n.t('common.confirmDelete', l.name)))) return;
    await this.data.saveLabs(this.data.labs().filter((x) => x.id !== l.id));
  }
}
