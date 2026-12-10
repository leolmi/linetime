import { Accessory, BaseProduct, CategoryNode, FinishedProduct, Lab, LabTime, PartCategory, PartUnit } from './model';
import { Catalog } from './catalog';

/**
 * Dati di prova dal "Promemoria per tempi": 9 basi di borsa, le costruzioni da applicare alle basi
 * e gli accessori da inserire. Tempi verosimili ma non reali.
 */

const min = (m: number) => Math.round(m * 60);

const INTERNAL = 'demo-lab-interno';
const EXTERNAL = 'demo-lab-esterno';
const labs: Lab[] = [
  { id: INTERNAL, name: 'Laboratorio interno' },
  { id: EXTERNAL, name: 'Laboratorio esterno' },
];
/** Lavorazione in due laboratori: all'esterno costa un quarto di tempo in meno. */
const twoLabTimes = (minutes: number): LabTime[] => [
  { labId: INTERNAL, time: min(minutes) },
  { labId: EXTERNAL, time: min(minutes * 0.75) },
];

// Basi
const TOTE = 'demo-tote';
const BUCKET = 'demo-bucket';
const ZAINO = 'demo-zaino';
const HOBO = 'demo-hobo';
const DUFFLE = 'demo-duffle';
const MESSENGER = 'demo-messenger';
const CLUTCH = 'demo-clutch';
const BRIEFCASE = 'demo-briefcase';
const MINAUDIERE = 'demo-minaudiere';

/** Taglie di una base: [sigla, minuti] (i minuti a 2 laboratori sono marcati con `true`). */
const sizes = (base: string, list: [string, number, boolean?][]): CategoryNode[] =>
  list.map(([name, m, two]) => ({
    id: `${base}-${name.toLowerCase()}`,
    name,
    times: two ? twoLabTimes(m) : [{ time: min(m) }],
  }));

const base = (
  id: string,
  name: string,
  icon: string,
  description: string,
  list: [string, number, boolean?][],
): BaseProduct => ({ id, name, icon, description, levels: ['taglia'], children: sizes(id, list) });

const products: BaseProduct[] = [
  base(TOTE, 'Tote / Shopper', 'tote', 'Sacca aperta a due manici: quadranti, fianchi e bocca rifinita.', [['S', 22], ['M', 28], ['L', 35]]),
  base(BUCKET, 'Bucket / Secchiello', 'handbag', 'Corpo cilindrico con fondo tondo od ovale, chiuso a coulisse.', [['S', 30], ['M', 38]]),
  base(ZAINO, 'Zaino / Backpack', 'backpack', 'Pannelli frontale e posteriore, fascia perimetrale e chiusura del sacco.', [['S', 45], ['M', 55], ['L', 70, true]]),
  base(HOBO, 'Hobo', 'handbag', 'Sacca morbida a mezzaluna, da spalla.', [['M', 32], ['L', 40]]),
  base(DUFFLE, 'Duffle / Boston', 'suitcase', 'Borsa da viaggio a cilindro o bauletto, apertura a zip sul dorso.', [['M', 60], ['L', 75, true], ['XL', 90, true]]),
  base(MESSENGER, 'Messenger / Postina', 'crossbody', 'Corpo a scatola con patta di chiusura, da portare a tracolla.', [['S', 35], ['M', 45]]),
  base(CLUTCH, 'Clutch / Pouchette', 'clutch', 'Busta piatta senza manici, chiusa a patta o a zip.', [['S', 15], ['M', 20]]),
  base(BRIEFCASE, 'Briefcase / Satchel', 'briefcase', 'Cartella strutturata con soffietti e divisori.', [['M', 65, true], ['L', 80, true]]),
  {
    id: MINAUDIERE,
    name: 'Minaudiere',
    icon: 'clutch',
    description: 'Pochette rigida da sera su telaio, misura unica.',
    levels: [],
    children: [],
    times: [{ time: min(40) }],
  },
];

/** [id, nome, minuti (per unità), compatibilità (vuoto = generica), descrizione?] */
type Row = [string, string, number, string[], string?];
interface Group {
  id: string;
  name: string;
  /** Unità di misura delle parti del gruppo (assente = al pezzo). */
  unit?: PartUnit;
  rows?: Row[];
  children?: Group[];
}

const ALL_BUT_SMALL = [TOTE, BUCKET, ZAINO, HOBO, DUFFLE, MESSENGER, BRIEFCASE];
const WITH_STRAP = [TOTE, BUCKET, HOBO, DUFFLE, MESSENGER, CLUTCH, BRIEFCASE, MINAUDIERE];
const WITH_HANDLES = [TOTE, BUCKET, ZAINO, HOBO, DUFFLE, BRIEFCASE];
const WITH_ZIP = [TOTE, ZAINO, HOBO, DUFFLE, MESSENGER, CLUTCH, BRIEFCASE];

const groups: Group[] = [
  {
    id: 'costruzioni',
    name: 'Costruzioni',
    children: [
      {
        id: 'bordi',
        name: 'Cuciture e bordi',
        // minuti per metro di cucitura o di bordo, manipolazione compresa
        unit: 'meter',
        rows: [
          ['c01', 'Costola', 9, [], 'Striscia di costola preparata e cucita tra i pezzi.'],
          ['c02', 'Cucito rigirato', 4, [], 'Cucito al rovescio e rivoltato.'],
          ['c03', 'Con piping', 7, [], 'Cordoncino rivestito preparato e inserito nella cucitura.'],
          ['c04', 'Taglio vivo', 6, [], 'Bordo a vista: rifilatura e tinta a costa in più mani.'],
          ['c05', 'Bordato', 6, [], 'Bordo chiuso con nastro o striscia bordatrice.'],
          ['c06', 'Risvoltato', 8, [], 'Bordo scarnito, incollato e ripiegato.'],
          ['c07', 'Cucito aperto', 3, [], 'Cucitura semplice con margini aperti.'],
          ['c08', 'Cucito aperto e ricucito', 5, [], 'Margini aperti e ribattuti con una seconda cucitura.'],
          ['c09', 'Sottoposto o sormonto', 4, [], 'Un pezzo sovrapposto all\'altro e cucito a vista.'],
          ['c10', 'Bordatura alla francese', 9, [], 'Striscia ripiegata sul bordo e cucita in due passate.'],
        ],
      },
      {
        id: 'montaggio',
        name: 'Montaggio',
        unit: 'lump',
        rows: [
          ['c11', 'Montaggio in forma', 15, []],
          ['c12', 'Montaggio in cerniera', 12, [MINAUDIERE, CLUTCH, BRIEFCASE]],
        ],
      },
      {
        id: 'fodere',
        name: 'Fodere',
        unit: 'lump',
        rows: [
          ['c13', 'Fodera a sacchetto', 10, []],
          ['c14', 'Fodera in piano', 14, []],
          ['c15', 'Fodera bonded', 6, []],
        ],
      },
    ],
  },
  {
    id: 'accessori',
    name: 'Accessori',
    children: [
      {
        id: 'fondi',
        name: 'Fondi',
        rows: [
          ['a01', 'Fondo', 8, ALL_BUT_SMALL],
          ['a02', 'Fondo con piedini', 11, [TOTE, BUCKET, ZAINO, DUFFLE, BRIEFCASE]],
        ],
      },
      {
        id: 'tracolle',
        name: 'Tracolle',
        rows: [
          ['a03', 'Tracolla con gemello', 12, WITH_STRAP],
          ['a04', 'Tracolla con fibbia', 14, WITH_STRAP],
          ['a05', 'Tracolla non regolabile', 8, WITH_STRAP],
          ['a06', 'Tracolla in nastro semplice', 5, WITH_STRAP],
          ['a07', 'Tracolla in nastro con scorrevole', 7, WITH_STRAP],
          ['a08', 'Passaspalla', 9, [DUFFLE, MESSENGER, BRIEFCASE]],
        ],
      },
      {
        id: 'maniglie',
        name: 'Maniglie',
        rows: [
          ['a09', 'Maniglia passamano', 6, [CLUTCH, MINAUDIERE]],
          ['a10', 'Maniglie piatte inserite', 10, WITH_HANDLES],
          ['a11', 'Maniglie piatte fermate su quadrante', 14, WITH_HANDLES],
          ['a12', 'Maniglie bombate inserite', 16, WITH_HANDLES],
          ['a13', 'Maniglie bombate fermate su quadrante', 20, WITH_HANDLES],
          ['a14', 'Maniglia tubolare semplice', 9, WITH_HANDLES],
          ['a15', 'Maniglia tubolare con ciappa finale', 13, WITH_HANDLES],
        ],
      },
      {
        id: 'spallacci',
        name: 'Spallacci',
        rows: [
          ['a16', 'Spallacci di accessori', 10, [ZAINO]],
          ['a17', 'Spallacci costruiti', 25, [ZAINO]],
        ],
      },
      {
        id: 'tasche',
        name: 'Tasche',
        rows: [
          ['a18', 'Tasca aperta', 7, []],
          ['a19', 'Tasca con patta', 11, []],
          ['a20', 'Tasca con zip', 12, []],
          ['a21', 'Tasca a toppa singola', 6, []],
          ['a22', 'Tasca a toppa doppia', 10, []],
          ['a23', 'Tasca interna con zip', 10, []],
          ['a24', 'Tasca interna con zip e mascherina', 14, []],
        ],
      },
      {
        id: 'chiusure',
        name: 'Chiusure',
        rows: [
          ['a25', 'Tiralampo', 2, WITH_ZIP],
          ['a26', 'Coprilampo', 6, WITH_ZIP],
          ['a27', 'Magnete a scomparsa', 4, []],
          ['a28', 'Coulisse', 8, [BUCKET, ZAINO, HOBO]],
          ['a29', 'Strigozzo', 3, [BUCKET, ZAINO, HOBO]],
        ],
      },
      {
        id: 'minuterie',
        name: 'Finiture e minuterie',
        rows: [
          ['a30', 'Ciappa', 3, []],
          ['a31', 'Passante', 2, []],
          ['a32', 'Pinces', 4, []],
          ['a33', 'Elmetta', 5, []],
          ['a34', 'Passadito', 3, []],
          ['a35', 'Trolley band', 7, [ZAINO, DUFFLE, BRIEFCASE]],
        ],
      },
      {
        id: 'personalizzazione',
        name: 'Personalizzazione',
        rows: [
          ['a36', 'Targhetta', 4, []],
          ['a37', 'Portanome', 6, [ZAINO, DUFFLE, BRIEFCASE]],
          ['a38', 'Portachiavi', 3, []],
        ],
      },
    ],
  },
];

/** Parti lavorabili in due laboratori. */
const twoLabs = new Set(['c03', 'c10', 'c11', 'a13', 'a17', 'a24']);

const parts: Accessory[] = [];
const toCategories = (list: Group[]): PartCategory[] =>
  list.map((g) => {
    const id = `demo-cat-${g.id}`;
    for (const [pid, name, m, targets, description] of g.rows ?? []) {
      parts.push({
        id: `demo-${pid}`,
        name,
        ...(description ? { description } : {}),
        categoryId: id,
        times: twoLabs.has(pid) ? twoLabTimes(m) : [{ time: min(m) }],
        ...(g.unit ? { unit: g.unit } : {}),
        targets,
      });
    }
    return { id, name: g.name, ...(g.children ? { children: toCategories(g.children) } : {}) };
  });
const partCategories = toCategories(groups);

const fp = (
  id: string,
  name: string,
  code: string,
  productId: string,
  leafId: string,
  uses: [string, number][],
): FinishedProduct => ({
  id: `demo-fp-${id}`,
  name,
  code,
  productId,
  leafId,
  accessories: uses.map(([p, quantity]) => ({ accessoryId: `demo-${p}`, quantity })),
});

/**
 * Catalogo di prova: le 9 basi di borsa, costruzioni e accessori, alcuni prodotti finiti.
 * Le cuciture e i bordi (c01-c10) sono in metri, stimati sulle misure tipiche della taglia.
 */
export const bagsCatalog = (): Catalog => ({
  products,
  accessories: parts,
  partCategories,
  labs,
  finished: [
    fp('shopper', 'Shopper in tela e cuoio', 'TS-M1', TOTE, `${TOTE}-m`, [
      ['c04', 2.4], ['c13', 1], ['a01', 1], ['a10', 1], ['a21', 1], ['a27', 1], ['a36', 1],
    ]),
    fp('secchiello', 'Secchiello con coulisse', 'BK-S1', BUCKET, `${BUCKET}-s`, [
      ['c02', 1.1], ['c13', 1], ['a02', 1], ['a07', 1], ['a28', 1], ['a29', 2], ['a23', 1],
    ]),
    fp('zaino', 'Zaino city in pelle', 'ZP-M1', ZAINO, `${ZAINO}-m`, [
      ['c01', 2.2], ['c14', 1], ['a01', 1], ['a17', 1], ['a14', 1], ['a20', 1], ['a24', 1],
      ['a25', 2], ['a35', 1], ['a37', 1],
    ]),
    fp('hobo', 'Hobo morbida', 'HB-L1', HOBO, `${HOBO}-l`, [
      ['c08', 1.6], ['c13', 1], ['a12', 1], ['a32', 2], ['a23', 1], ['a25', 1],
    ]),
    fp('boston', 'Boston da viaggio', 'DB-L1', DUFFLE, `${DUFFLE}-l`, [
      ['c03', 2.8], ['c14', 1], ['a02', 1], ['a13', 1], ['a04', 1], ['a08', 1], ['a22', 1],
      ['a24', 1], ['a25', 2], ['a35', 1], ['a37', 1],
    ]),
    fp('postina', 'Postina con patta', 'MS-M1', MESSENGER, `${MESSENGER}-m`, [
      ['c05', 1.9], ['c14', 1], ['a01', 1], ['a03', 1], ['a19', 1], ['a30', 2], ['a33', 2], ['a36', 1],
    ]),
    fp('pouchette', 'Pouchette con passamano', 'CL-S1', CLUTCH, `${CLUTCH}-s`, [
      ['c06', 0.9], ['c15', 1], ['a09', 1], ['a25', 1], ['a26', 1], ['a38', 1],
    ]),
    fp('cartella', 'Cartella in cuoio', 'BC-M1', BRIEFCASE, `${BRIEFCASE}-m`, [
      ['c10', 2.6], ['c11', 1], ['c14', 1], ['a02', 1], ['a15', 1], ['a04', 1], ['a08', 1],
      ['a24', 1], ['a31', 2], ['a34', 1], ['a35', 1],
    ]),
    fp('minaudiere', 'Minaudiere gioiello', 'MN-01', MINAUDIERE, MINAUDIERE, [
      ['c12', 1], ['c15', 1], ['a05', 1], ['a36', 1],
    ]),
  ],
});
