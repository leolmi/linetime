import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { CatalogStore, LocalCatalogStore } from './core/catalog.store';
import { DataService } from './core/data.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), { provide: CatalogStore, useClass: LocalCatalogStore }],
    }).compileComponents();
  });

  it('crea la shell con il dialogo di conferma', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('lt-confirm dialog')).toBeTruthy();
  });

  it('salva il catalogo in locale e lo rilegge', async () => {
    const data = TestBed.inject(DataService);
    await data.load();
    const saved = await data.saveAccessory({ id: '', name: 'Cuscino', times: [{ time: 60 }], targets: [] });
    expect(saved?.id).toBeTruthy();
    const again = new LocalCatalogStore();
    expect((await again.load()).accessories.map((a) => a.name)).toEqual(['Cuscino']);
  });
});
