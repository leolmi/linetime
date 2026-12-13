import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TPipe } from '../core/i18n';
import { Icon } from '../ui/ui';

/** Anagrafica: prodotti base e parti, ciascuno con le sue categorie. */
@Component({
  selector: 'lt-registry',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe, Icon],
  template: `
    <div class="reg">
      <div class="row gap top">
        <h1 class="grow">{{ 'nav.registry' | t }}</h1>
        <nav class="tabs">
          <a routerLink="products" routerLinkActive="on"><lt-icon name="category" [size]="18" />{{ 'reg.products' | t }}</a>
          <a routerLink="parts" routerLinkActive="on"><lt-icon name="extension" [size]="18" />{{ 'reg.parts' | t }}</a>
          <a routerLink="labs" routerLinkActive="on"><lt-icon name="factory" [size]="18" />{{ 'reg.labs' | t }}</a>
        </nav>
      </div>
      <div class="body"><router-outlet /></div>
    </div>
  `,
  styles: `
    .reg { display: flex; flex-direction: column; height: 100%; gap: .6rem; }
    .top h1 { margin: 0; }
    .body { flex: 1; min-height: 0; }
    /* telefono: il titolo lo dice già la barra, restano le schede */
    @media (max-width: 760px) { .top h1 { display: none; } .tabs { flex: 1; } }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegistryPage {}
