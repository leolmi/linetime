import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DataService } from './core/data.service';
import { ConfirmDialog } from './ui/ui';

@Component({
  imports: [RouterOutlet, ConfirmDialog],
  selector: 'lt-root',
  template: `
    <router-outlet />
    <lt-confirm />
    @if (data.message(); as m) {
      <button class="toast" [class]="'toast ' + m.kind" role="status" (click)="data.message.set(null)">
        {{ m.text }}
      </button>
    }
  `,
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly data = inject(DataService);
}
