import { demoCatalog } from './demo';
import { queryTerms, searchFinished, seasonsOf } from './search';

const names = (q: string) => searchFinished(demoCatalog(), q).map((f) => f.name).sort();

describe('searchFinished', () => {
  it('drops stop words and reduces plurals', () => {
    expect(queryTerms('gli zaini che usano almeno un organizer')).toEqual(['zain', 'organizer']);
  });

  it('finds by base product', () => {
    expect(names('gli zaini')).toHaveLength(3);
    expect(names('zaino')).toHaveLength(3);
    expect(names('le borse')).toEqual(['Bauletto in pelle', 'Shopper tela e pelle']);
  });

  it('finds by leaf', () => {
    expect(names('gli zaini grandi')).toEqual(['Zaino trekking 40 L']);
    expect(names('zaini piccoli')).toEqual(['Zaino city']);
  });

  it('finds by used part or part category', () => {
    expect(names('gli zaini che usano almeno un organizer')).toHaveLength(3);
    expect(names('zaini con cintura ventrale')).toEqual(['Zaino trekking 40 L']);
    expect(names('zaini con scomparto laptop')).toEqual(['Zaino urbano in pelle']);
  });

  it('empty query returns everything, unknown words nothing', () => {
    expect(names('  ')).toHaveLength(demoCatalog().finished.length);
    expect(names('valigie')).toEqual([]);
  });
});

describe('stagione', () => {
  const withSeasons = () => {
    const c = demoCatalog();
    c.finished = c.finished.map((f, i) => (i === 0 ? { ...f, season: 'PE 2027' } : i === 1 ? { ...f, season: 'pe 2027' } : i === 2 ? { ...f, season: 'AI 2026' } : f));
    return c;
  };
  it('elenca le stagioni distinte, in ordine', () => {
    expect(seasonsOf(withSeasons().finished)).toEqual(['AI 2026', 'PE 2027']);
  });
  it('filtra per stagione (senza badare alle maiuscole) e senza stagione', () => {
    const c = withSeasons();
    expect(searchFinished(c, '', 'PE 2027').map((f) => f.id)).toEqual([c.finished[0].id, c.finished[1].id]);
    expect(searchFinished(c, '', '').length).toBe(c.finished.length - 3);
    expect(searchFinished(c, '').length).toBe(c.finished.length);
  });
  it('la stagione si trova anche con la ricerca a parole', () => {
    const c = withSeasons();
    expect(searchFinished(c, 'ai 2026').map((f) => f.id)).toEqual([c.finished[2].id]);
  });
});
