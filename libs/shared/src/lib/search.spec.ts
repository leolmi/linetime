import { demoCatalog } from './demo';
import { queryTerms, searchFinished } from './search';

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
