import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LabTime, PART_UNITS, PartUnit } from '@linetime/shared';
import { TPipe } from '../core/i18n';
import { IconPicker } from './icon-picker';
import { TimesEditor } from './times-editor';
import { Icon } from './ui';

/** Dati modificabili di un elemento (prodotto base, categoria, variante, parte). */
export interface FormNode {
  name: string;
  description?: string;
  times?: LabTime[];
}

/**
 * Modulo unico per gli elementi dell'anagrafica: icona (solo prodotti base) e nome, descrizione,
 * poi a seconda dello stato i tempi (foglia), un riepilogo (categoria) oppure le due scelte
 * per un elemento ancora vuoto. Nome e descrizione si modificano in place (segnalati da `changed`).
 */
@Component({
  selector: 'lt-node-form',
  imports: [FormsModule, TPipe, Icon, IconPicker, TimesEditor],
  template: `
    <div class="row gap first">
      @if (withIcon()) {
        <lt-icon-picker [compact]="true" [icon]="icon()" (iconChange)="iconChange.emit($event)" />
      }
      <input id="nname" class="lt-input grow name" [class.invalid]="!node().name.trim()" [placeholder]="'common.name' | t"
             [(ngModel)]="node().name" (ngModelChange)="changed.emit()" [attr.aria-label]="'common.name' | t" />
    </div>
    <textarea class="lt-input desc" rows="2" [placeholder]="'common.description' | t" [(ngModel)]="node().description"
              (ngModelChange)="changed.emit()" [attr.aria-label]="'common.description' | t"></textarea>

    @if (category()) {
      <p class="muted small">{{ summary() }}</p>
    } @else if (node().times?.length) {
      <div class="lt-label times-title">
        {{ 'times.work' | t }}
        @if (unit(); as u) {
          <select class="unit" (change)="unitChange.emit($any($event.target).value)" [attr.aria-label]="'unit.label' | t" [title]="'unit.label' | t">
            @for (x of units; track x.id) {
              <option [value]="x.id" [selected]="x.id === u">{{ x.key | t }}</option>
            }
          </select>
        }
      </div>
      <lt-times-editor [times]="node().times ?? []" (timesChange)="timesChange.emit($event)" />
      <ng-content />
    } @else {
      <div class="choices">
        <button type="button" class="choice" (click)="addTime()">
          <lt-icon name="timer" [size]="32" />
          <strong>{{ 'node.addTime' | t }}</strong>
          <span class="muted small">{{ leafText() }}</span>
        </button>
        <button type="button" class="choice" [disabled]="!canAddChild()" (click)="addChild.emit()">
          <lt-icon name="account_tree" [size]="32" />
          <strong>{{ 'node.addChild' | t }}</strong>
          <span class="muted small">{{ (canAddChild() ? 'node.addChildHint' : 'products.maxDepth') | t }}</span>
        </button>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: .75rem; }
    .name { font-size: 1.15rem; font-weight: 600; }
    .desc { width: 100%; resize: vertical; }
    p { margin: 0; }
    .times-title { margin-bottom: -.5rem; display: flex; align-items: baseline; gap: .3rem; }
    .unit {
      border: 0; background: none; color: var(--primary); font: inherit; text-transform: inherit;
      letter-spacing: inherit; padding: 0; cursor: pointer; text-decoration: underline dotted;
    }
    .unit option { color: var(--text); background: var(--surface); text-transform: none; }
    .choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: .75rem; }
    .choice {
      display: flex; flex-direction: column; align-items: center; gap: .35rem; padding: 1.25rem 1rem;
      border: 0; border-radius: calc(var(--radius) * 1.5); background: var(--g-btn); color: var(--text);
      font: inherit; text-align: center; cursor: pointer;
    }
    .choice lt-icon { color: var(--primary); }
    .choice:hover:not(:disabled) { background: var(--g-soft); }
    .choice:disabled { opacity: .5; cursor: default; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NodeForm {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly node = input.required<FormNode>();
  /** Mostra la scelta dell'icona (prodotti base). */
  readonly withIcon = input(false);
  readonly icon = input<string | undefined>();
  /** L'elemento ha dei figli. */
  readonly category = input(false);
  /** Riepilogo mostrato per una categoria. */
  readonly summary = input('');
  /** Spiegazione sotto "Inserisci un tempo" (cosa diventa l'elemento). */
  readonly leafText = input('');
  readonly canAddChild = input(true);
  /** Unità di misura dei tempi (solo parti): mostra la scelta accanto a "Minutaggio". */
  readonly unit = input<PartUnit | undefined>();
  protected readonly units = PART_UNITS.map((u) => ({ id: u, key: `unit.${u}` as const }));

  readonly changed = output<void>();
  readonly timesChange = output<LabTime[]>();
  readonly iconChange = output<string | undefined>();
  readonly unitChange = output<PartUnit>();
  readonly addChild = output<void>();

  protected addTime() {
    this.timesChange.emit([{ time: 0 }]);
    setTimeout(() => this.host.nativeElement.querySelector<HTMLInputElement>('lt-duration-input input')?.focus());
  }
}
