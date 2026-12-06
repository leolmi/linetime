import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DataService } from './core/data.service';
import { ConfirmDialog, Icon } from './ui/ui';

@Component({
  imports: [RouterOutlet, ConfirmDialog, Icon],
  selector: 'lt-root',
  template: `
    <router-outlet />
    <lt-confirm />
    @if (data.message(); as m) {
      <button class="toast" [class.error]="m.error" role="status" (click)="data.message.set(null)">
        <lt-icon [name]="m.error ? 'error' : 'check_circle'" />{{ m.text }}
      </button>
    }
  `,
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly data = inject(DataService);
}
