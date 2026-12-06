import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Accessory } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { ConfirmService, DurationInput, DurPipe, Icon } from '../ui/ui';

@Component({
  selector: 'lt-accessories',
  imports: [FormsModule, RouterLink, TPipe, Icon, DurPipe, DurationInput],
  template: `
    <div class="split">
      <section class="card">
        <div class="row gap">
          <h1 class="grow">{{ 'acc.title' | t }}</h1>
          <button class="lt-btn primary" (click)="create()"><lt-icon name="add" />{{ 'common.new' | t }}</button>
        </div>
        <input class="lt-input search" [placeholder]="'common.search' | t" [value]="query()" (input)="query.set($any($event.target).value)" />
        <ul class="lt-list">
          @for (a of list(); track a.id) {
            <li>
              <button [class.sel]="draft()?.id === a.id" (click)="select(a)">
                <lt-icon [name]="a.targets.length ? 'link' : 'public'" [size]="18" />
                <span class="grow">{{ a.name }}</span>
                <span class="mono small">{{ a.duration | dur }}</span>
              </button>
            </li>
          } @empty {
            <li class="muted small">{{ 'common.none' | t }}</li>
          }
        </ul>
      </section>

      <section class="card">
        @if (draft(); as d) {
          <form class="stack" (ngSubmit)="save()">
            <div class="row gap wrap">
              <div class="lt-field grow" [class.invalid]="!d.name.trim()">
                <label for="aname">{{ 'common.name' | t }}</label>
                <input id="aname" name="name" class="lt-input" [(ngModel)]="d.name" required />
              </div>
              <div class="lt-field">
                <span class="lt-label">{{ 'acc.duration' | t }}</span>
                <lt-duration-input [(value)]="d.duration" [label]="'acc.duration' | t" />
              </div>
            </div>
            <div class="lt-field">
              <label for="adesc">{{ 'common.description' | t }}</label>
              <textarea id="adesc" name="description" class="lt-input" rows="2" [(ngModel)]="d.description"></textarea>
            </div>
            <p class="muted small row gap">
              <lt-icon [name]="d.targets.length ? 'link' : 'public'" [size]="18" />
              {{ d.targets.length ? ('acc.targeted' | t: d.targets.length) : ('acc.generic' | t) }} ·
              <a routerLink="/associations">{{ 'nav.associations' | t }}</a>
            </p>
            <div class="row gap end">
              @if (d.id) {
                <button class="lt-btn danger" type="button" (click)="remove(d)"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
              }
              <span class="grow"></span>
              <button class="lt-btn" type="button" (click)="draft.set(null)">{{ 'common.cancel' | t }}</button>
              <button class="lt-btn primary" type="submit" [disabled]="busy()"><lt-icon name="save" />{{ 'common.save' | t }}</button>
            </div>
          </form>
        } @else {
          <p class="muted">{{ 'acc.empty' | t }}</p>
        }
      </section>
    </div>
  `,
  styles: `.search { width: 100%; margin-bottom: .5rem; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessoriesPage {
  protected readonly data = inject(DataService);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);

  protected readonly draft = signal<Accessory | null>(null);
  protected readonly busy = signal(false);
  protected readonly query = signal('');
  protected readonly list = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.data.accessories().filter((a) => !q || a.name.toLowerCase().includes(q));
  });

  protected select(a: Accessory) {
    this.draft.set(structuredClone(a));
  }

  protected create() {
    this.draft.set({ id: '', name: '', duration: 0, targets: [] });
  }

  protected async save() {
    const d = this.draft();
    if (!d) return;
    this.busy.set(true);
    const saved = await this.data.saveAccessory(d);
    this.busy.set(false);
    if (saved) this.draft.set(structuredClone(saved));
  }

  protected async remove(d: Accessory) {
    if (!(await this.confirm.ask(this.i18n.t('common.confirmDelete', d.name)))) return;
    if (await this.data.deleteAccessory(d)) this.draft.set(null);
  }
}
