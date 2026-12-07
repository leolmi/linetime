import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TimeBreakdown } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { Dur } from '../ui/ui';

/** Dettaglio tempi di un prodotto assemblato: base, parti, totale. */
@Component({
  selector: 'lt-times-table',
  imports: [TPipe, Dur],
  template: `
    <table class="lt-table">
      <thead>
        <tr>
          <th>{{ 'fp.detail' | t }}</th>
          <th class="num">{{ 'fp.qty' | t }}</th>
          <th class="num">{{ 'acc.duration' | t }}</th>
          <th class="num">{{ 'time.total' | t }}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>{{ 'time.base' | t }} <span class="muted small">({{ times().path.slice(1).join(' › ') }})</span></td>
          <td class="num"></td>
          <td class="num mono"></td>
          <td class="num mono"><lt-dur [value]="times().base" /></td>
        </tr>
        @for (i of times().items; track $index) {
          <tr>
            <td>{{ data.partLabel(i.accessoryId) }}</td>
            <td class="num mono">{{ i.quantity }}</td>
            <td class="num mono"><lt-dur [value]="i.unit" /></td>
            <td class="num mono"><lt-dur [value]="i.duration" /></td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3">{{ 'time.total' | t }}</td>
          <td class="num mono"><lt-dur [value]="times().total" /></td>
        </tr>
      </tfoot>
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesTable {
  protected readonly data = inject(DataService);
  readonly times = input.required<TimeBreakdown>();
}
