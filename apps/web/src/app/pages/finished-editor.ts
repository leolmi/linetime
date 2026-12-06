import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Accessory, computeTimes, FinishedProduct, isApplicable, TimeBreakdown } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { TreeView } from '../ui/tree-view';
import { ConfirmService, DurPipe, Icon } from '../ui/ui';
import { TimesTable } from './times-table';

@Component({
  selector: 'lt-finished-editor',
  imports: [FormsModule, RouterLink, TPipe, Icon, DurPipe, TreeView, TimesTable],
  template: `
    @if (draft(); as d) {
      <form class="stack" (ngSubmit)="save()">
        <div class="row gap">
          <a class="lt-btn icon" routerLink="/repertoire" [title]="'common.close' | t"><lt-icon name="arrow_back" /></a>
          <h1 class="grow">{{ d.id ? d.name : ('fp.new' | t) }}</h1>
          @if (preview(); as tm) { <span class="total mono">{{ tm.total | dur }}</span> }
        </div>

        <div class="card stack">
          <div class="row gap wrap">
            <div class="lt-field grow" [class.invalid]="!d.name.trim()">
              <label for="fname">{{ 'common.name' | t }}</label>
              <input id="fname" name="name" class="lt-input" [(ngModel)]="d.name" required />
            </div>
            <div class="lt-field">
              <label for="fcode">{{ 'fp.code' | t }}</label>
              <input id="fcode" name="code" class="lt-input" [(ngModel)]="d.code" />
            </div>
          </div>
          <div class="lt-field">
            <label for="fnotes">{{ 'fp.notes' | t }}</label>
            <textarea id="fnotes" name="notes" class="lt-input" rows="2" [(ngModel)]="d.notes"></textarea>
          </div>
        </div>

        <div class="split">
          <section class="card stack">
            <div class="lt-field">
              <label for="fprod">{{ 'fp.product' | t }}</label>
              <select id="fprod" class="lt-select" [value]="d.productId" (change)="setProduct(d, $any($event.target).value)">
                <option value="" disabled>{{ 'fp.choose' | t }}</option>
                @for (p of data.products(); track p.id) {
                  <option [value]="p.id">{{ p.name }}</option>
                }
              </select>
            </div>
            @if (data.productById().get(d.productId); as p) {
              <div class="lt-label">{{ 'fp.leaf' | t }}</div>
              <lt-tree-view [product]="p" [leavesOnly]="true" [selected]="d.leafId" (selectedChange)="setLeaf(d, $event)" />
            } @else if (!data.products().length) {
              <p class="muted">{{ 'fp.noProducts' | t }}</p>
            }
          </section>

          <section class="card stack">
            <h2>{{ 'fp.accessories' | t }}</h2>
            @if (d.accessories.length) {
              <table class="lt-table">
                <tbody>
                  @for (u of d.accessories; track u.accessoryId; let i = $index) {
                    <tr>
                      <td>{{ accName(u.accessoryId) }}</td>
                      <td class="num">
                        <input class="lt-input qty mono" type="number" min="1" step="1" [name]="'q' + i"
                               [(ngModel)]="u.quantity" [attr.aria-label]="'fp.qty' | t" />
                      </td>
                      <td class="num mono">{{ accDuration(u.accessoryId) * u.quantity | dur }}</td>
                      <td class="num">
                        <button class="lt-btn icon danger" type="button" (click)="d.accessories.splice(i, 1)" [title]="'common.delete' | t">
                          <lt-icon name="close" [size]="18" />
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
            @if (d.leafId) {
              <div class="row gap">
                <select #addSel class="lt-select grow" [attr.aria-label]="'fp.add' | t">
                  <option value="">{{ 'fp.add' | t }}…</option>
                  @for (a of applicable(d); track a.id) {
                    <option [value]="a.id">{{ a.name }} ({{ a.duration | dur }})</option>
                  }
                </select>
                <button class="lt-btn" type="button" (click)="add(d, addSel.value); addSel.value = ''">
                  <lt-icon name="add" />
                </button>
              </div>
            }
            @if (preview(); as tm) {
              <lt-times-table [times]="tm" />
            }
          </section>
        </div>

        <div class="row gap">
          @if (d.id) {
            <button class="lt-btn danger" type="button" (click)="remove(d)"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
          }
          <span class="grow"></span>
          <a class="lt-btn" routerLink="/repertoire">{{ 'common.cancel' | t }}</a>
          <button class="lt-btn primary" type="submit" [disabled]="busy() || !d.leafId"><lt-icon name="save" />{{ 'common.save' | t }}</button>
        </div>
      </form>
    }
  `,
  styles: `
    h1 { margin: 0; }
    .total { font-size: 1.3rem; font-weight: 600; color: var(--primary); }
    .qty { width: 4.5em; text-align: right; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinishedEditorPage implements OnInit {
  protected readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);

  /** Parametro di rotta: id del PF oppure "new". */
  readonly id = input<string>('new');
  protected readonly draft = signal<FinishedProduct | null>(null);
  protected readonly busy = signal(false);

  ngOnInit() {
    const existing = this.data.finished().find((f) => f.id === this.id());
    if (this.id() !== 'new' && !existing) {
      this.router.navigateByUrl('/repertoire');
      return;
    }
    this.draft.set(
      existing
        ? structuredClone(existing)
        : { id: '', name: '', productId: this.data.products()[0]?.id ?? '', leafId: '', accessories: [] },
    );
  }

  /** Anteprima tempi, ricalcolata a ogni ciclo (i dati sono pochi). */
  protected preview(): TimeBreakdown | null {
    const d = this.draft();
    const p = d && this.data.productById().get(d.productId);
    if (!d || !p || !d.leafId) return null;
    try {
      const uses = d.accessories.filter((u) => Number.isInteger(u.quantity) && u.quantity > 0);
      return computeTimes({ ...d, accessories: uses }, p, this.data.accessories());
    } catch {
      return null;
    }
  }

  protected applicable(d: FinishedProduct): Accessory[] {
    const p = this.data.productById().get(d.productId);
    return p ? this.data.accessories().filter((a) => isApplicable(a, p, d.leafId)) : [];
  }

  protected accName = (id: string) => this.data.accessories().find((a) => a.id === id)?.name ?? '?';
  protected accDuration = (id: string) => this.data.accessories().find((a) => a.id === id)?.duration ?? 0;

  protected setProduct(d: FinishedProduct, productId: string) {
    d.productId = productId;
    d.leafId = '';
    d.accessories = [];
  }

  protected setLeaf(d: FinishedProduct, leafId: string | null) {
    d.leafId = leafId ?? '';
    // Restano solo gli accessori applicabili alla nuova foglia.
    const ok = new Set(this.applicable(d).map((a) => a.id));
    d.accessories = d.accessories.filter((u) => ok.has(u.accessoryId));
  }

  protected add(d: FinishedProduct, accessoryId: string) {
    if (!accessoryId) return;
    const use = d.accessories.find((u) => u.accessoryId === accessoryId);
    if (use) use.quantity += 1;
    else d.accessories = [...d.accessories, { accessoryId, quantity: 1 }];
  }

  protected async save() {
    const d = this.draft();
    if (!d) return;
    this.busy.set(true);
    const saved = await this.data.saveFinished(d);
    this.busy.set(false);
    if (saved) this.router.navigateByUrl('/repertoire');
  }

  protected async remove(d: FinishedProduct) {
    if (!(await this.confirm.ask(this.i18n.t('common.confirmDelete', d.name)))) return;
    if (await this.data.deleteFinished(d)) this.router.navigateByUrl('/repertoire');
  }
}
