import { Accessory, FinishedProduct, Lab, LabTime, PartCategory } from './model';
import { Catalog } from './catalog';

/** Dati di prova (zaini): tempi verosimili ma non reali. */

const min = (m: number) => Math.round(m * 60);

const SMALL = 'demo-zaino-piccolo';
const MEDIUM = 'demo-zaino-medio';
const LARGE = 'demo-zaino-grande';

/** [id, parte, variante, unità, descrizione, minuti, foglie (vuoto = generica)] */
type Row = [string, string, string, 'a coppia' | 'al pezzo' | 'a coppia di alette', string, number, string[]?];

const rows: Row[] = [
  ['p01a', 'Spallacci', 'A Piatti / basici', 'a coppia', 'Nastro (webbing) semplice o striscia in pelle/tessuto accoppiata senza imbottitura.', 6],
  ['p01b', 'Spallacci', 'B Imbottiti bordati', 'a coppia', 'Sagomati con anima in espanso (EVA/PE) e perimetro rifinito con nastro bordatore (binding).', 18],
  ['p01c', 'Spallacci', 'C Imbottiti rivoltati (a sacco)', 'a coppia', 'Sagomati, cuciti al rovescio, rivoltati e ribattuti perimetralmente; tipici della pelletteria e degli zaini urbani.', 28],
  ['p01d', 'Spallacci', 'D Ergonomici avanzati', 'a coppia', 'Struttura multi-materiale (rete 3D interna), curve a "S", cinghia sternale scorrevole e tiranti superiori (load lifters).', 40, [MEDIUM, LARGE]],

  ['p02a', 'Maniglia superiore', 'A Nastro semplice', 'al pezzo', 'Fettuccia ripiegata o doppiata al centro con impuntura lineare.', 2],
  ['p02b', 'Maniglia superiore', 'B Piattina rinforzata', 'al pezzo', 'Striscia in pelle o tessuto con anima piatta (Salpa/Texon), margini rimboccati o tinti a costa.', 6, [SMALL, MEDIUM]],
  ['p02c', 'Maniglia superiore', 'C Tubolare / bombata', 'al pezzo', 'Anima cilindrica in corda o gomma, rivestimento sagomato, cucitura longitudinale e attacchi rinforzati (rivetti o travette pesanti).', 10, [LARGE]],

  ['p03a', 'Tasca esterna a soffietto', 'A Soffietto semplice (piegato)', 'al pezzo', 'Pannello unico con pince agli angoli per creare volume, applicato a filo sul quadrante.', 8],
  ['p03b', 'Tasca esterna a soffietto', 'B Tridimensionale (fascia e zip)', 'al pezzo', 'Fascia perimetrale, lampo con cursori, fondo tasca e pannello frontale uniti a sacco.', 18],
  ['p03c', 'Tasca esterna a soffietto', 'C Strutturata con profilino e soffietto interno', 'al pezzo', 'Cordoncino perimetrale (piping) e soffietti laterali a fisarmonica che trattengono il contenuto all\'apertura.', 26, [MEDIUM, LARGE]],

  ['p04a', 'Tasca a filo con zip', 'A Zip esposta', 'al pezzo', 'Apertura intagliata con lampo in vista e sacco tasca interno.', 9],
  ['p04b', 'Tasca a filo con zip', 'B Con filetto / coprizip (welt pocket)', 'al pezzo', 'Labbri ripiegati o patta superiore che nasconde la cerniera; richiede scarnitura e precisione al millimetro.', 16],
  ['p04c', 'Tasca a filo con zip', 'C Termosaldata / laser-cut', 'al pezzo', 'Finestra tagliata al laser con cornice in poliuretano termoadesivo e zip impermeabile (linee tecniche).', 12],

  ['p05a', 'Tasca laterale porta-borraccia', 'A Rete / tessuto elasticizzato piatto', 'al pezzo', 'Pannello semplice con bordo superiore elasticizzato.', 5],
  ['p05b', 'Tasca laterale porta-borraccia', 'B Soffietto espandibile', 'al pezzo', 'Piega di espansione centrale o laterale e coulisse di regolazione.', 9, [MEDIUM, LARGE]],
  ['p05c', 'Tasca laterale porta-borraccia', 'C A scomparsa (con zip)', 'al pezzo', 'Chiusa a filo sulla fiancata quando non utilizzata.', 12, [MEDIUM, LARGE]],

  ['p06a', 'Schienale', 'A Semplice / morbido', 'al pezzo', 'Tessuto o pelle accoppiato a uno strato leggero di espanso, senza irrigidimenti.', 8],
  ['p06b', 'Schienale', 'B Strutturato con trapuntatura', 'al pezzo', 'Schiuma EVA ad alta densità, lastra rigida interna (Texon/HDPE) e cuciture a canali per l\'aerazione.', 20],
  ['p06c', 'Schienale', 'C Tecnico ventilato (air-mesh + telaio)', 'al pezzo', 'Pannelli imbottiti separati per i canali d\'aria e tasca interna con stecca metallica sagomabile.', 32, [MEDIUM, LARGE]],

  ['p07a', 'Fascia perimetrale con zip principale', 'A Singolo scomparto', 'al pezzo', 'Due strisce accoppiate alla zip principale e unite al pannello di fondo.', 14],
  ['p07b', 'Fascia perimetrale con zip principale', 'B Con patta parapioggia (storm flap)', 'al pezzo', 'Striscia rimboccata o bordata a copertura dei denti della lampo.', 20],
  ['p07c', 'Fascia perimetrale con zip principale', 'C Doppia fascia (doppio scomparto)', 'al pezzo', 'Due anelli perimetrali distinti separati da un divisorio centrale.', 30, [MEDIUM, LARGE]],

  ['p08a', 'Fondo strutturale', 'A Continuo', 'al pezzo', 'Parte integrante della fascia perimetrale, senza rinforzi.', 3],
  ['p08b', 'Fondo strutturale', 'B Rinforzato', 'al pezzo', 'Pannello dedicato (anti-abrasione o pelle spessa) accoppiato a Texon o gomma rigida.', 10],
  ['p08c', 'Fondo strutturale', 'C Protetto', 'al pezzo', 'Come B, con piedini salvafondo metallici o nervature in gomma cucite.', 16],

  ['p09a', 'Scomparto laptop / tablet', 'A Tasca piatta foderata', 'al pezzo', 'Divisorio semplice in tessuto con bordo superiore rifinito.', 8, [MEDIUM, LARGE]],
  ['p09b', 'Scomparto laptop / tablet', 'B Tasca imbottita sospesa', 'al pezzo', 'Pannello in neoprene/espanso rialzato dal fondo (anti-urto) con linguetta in velcro o elastico.', 16, [MEDIUM, LARGE]],

  ['p10a', 'Organizer interno', 'A Basico', 'al pezzo', '1 o 2 taschine piatte applicate sul quadrante della fodera.', 6],
  ['p10b', 'Organizer interno', 'B Multi-funzione', 'al pezzo', 'Porta-penne, soffietti porta-smartphone, tasca con zip in rete e nastro con moschettone portachiavi.', 22],

  ['p11a', 'Passante trolley', 'A Fascia piatta', 'al pezzo', 'Nastro o tessuto cucito ai lati dello schienale.', 4, [MEDIUM, LARGE]],
  ['p11b', 'Passante trolley', 'B Fascia imbottita / trasformabile', 'al pezzo', 'Integrata nello schienale o con zip inferiore (diventa tasca).', 12, [MEDIUM, LARGE]],
  ['p12a', 'Attacchi base spallacci (chapes)', 'A Nastro nel regolatore', 'a coppia', 'Nastro piegato nel regolatore (triglide) e inserito in cucitura.', 4],
  ['p12b', 'Attacchi base spallacci (chapes)', 'B Linguetta sagomata rivettata', 'a coppia', 'Linguetta in pelle/tessuto rinforzato (triangolare o a goccia), scarnita, cucita a "X" e rivettata.', 10],
  ['p13a', 'Cinghia di compressione / chiusura', 'A Nastro con fibbia a scatto', 'al pezzo', 'Nastro con fibbia a scatto standard.', 3],
  ['p13b', 'Cinghia di compressione / chiusura', 'B Cinturino doppiato', 'al pezzo', 'Pelle/tessuto doppiato con fibbia metallica ad ardiglione o chiusura magnetica.', 7],
  ['p14a', 'Cintura ventrale', 'A Nastro a scomparsa', 'a coppia di alette', 'Nastro semplice a scomparsa.', 6, [MEDIUM, LARGE]],
  ['p14b', 'Cintura ventrale', 'B Alette ergonomiche imbottite', 'a coppia di alette', 'Alette imbottite con taschine integrate e fibbia centrale ad alta tenuta.', 22, [LARGE]],
  ['p15a', 'Tiralampo / puller', 'A Cordino', 'al pezzo', 'Cordino annodato o termorestringente.', 1.5],
  ['p15b', 'Tiralampo / puller', 'B Linguetta', 'al pezzo', 'Linguetta in pelle/tessuto accoppiata, tinta a costa o rivettata.', 2.5],
];

/** Le parti dalla p11 in poi stanno sotto "Componenti funzionali". */
const FUNCTIONAL = 'demo-cat-componenti';
const groupId = (rowId: string) => `demo-cat-${rowId.slice(0, 3)}`;

const INTERNAL = 'demo-lab-interno';
const EXTERNAL = 'demo-lab-esterno';
const labs: Lab[] = [
  { id: INTERNAL, name: 'Laboratorio interno' },
  { id: EXTERNAL, name: 'Laboratorio esterno' },
];
/** Parti lavorabili in due laboratori: all'esterno costano un quarto di tempo in meno. */
const twoLabs = new Set(['p01c', 'p04b', 'p06b', 'p10b']);
const partTimes = (id: string, minutes: number): LabTime[] =>
  twoLabs.has(id)
    ? [{ labId: INTERNAL, time: min(minutes) }, { labId: EXTERNAL, time: min(minutes * 0.75) }]
    : [{ time: min(minutes) }];

const parts: Accessory[] = rows.map(([id, , variant, unit, text, minutes, targets]) => ({
  id: `demo-${id}`,
  name: variant,
  description: `${unit[0].toUpperCase()}${unit.slice(1)}. ${text}`,
  categoryId: groupId(id),
  times: partTimes(id, minutes),
  targets: targets ?? [],
}));

const groups = [...new Map(rows.map(([id, part]) => [groupId(id), part])).entries()].map(([id, name]) => ({ id, name }));
const partCategories: PartCategory[] = [
  ...groups.filter((g) => Number(g.id.slice(-2)) < 11),
  { id: FUNCTIONAL, name: 'Componenti funzionali', children: groups.filter((g) => Number(g.id.slice(-2)) >= 11) },
];

const fp = (id: string, name: string, code: string, leafId: string, uses: [string, number][]): FinishedProduct => ({
  id: `demo-fp-${id}`,
  name,
  code,
  productId: 'demo-zaino',
  leafId,
  accessories: uses.map(([p, quantity]) => ({ accessoryId: `demo-${p}`, quantity })),
});

/** Catalogo di prova: lo zaino in tre taglie, le parti con le loro varianti e tre prodotti finiti. */
export const demoCatalog = (): Catalog => ({
  products: [
    {
      id: 'demo-zaino',
      name: 'Zaino',
      description: 'Corpo base: pannelli frontale e posteriore, fodera e chiusura del sacco.',
      levels: ['taglia'],
      icon: 'backpack',
      children: [
        { id: SMALL, name: 'Piccolo', description: 'Fino a 15 L', times: [{ time: min(35) }] },
        { id: MEDIUM, name: 'Medio', description: '16-30 L', times: [{ time: min(50) }] },
        { id: LARGE, name: 'Grande', description: 'Oltre 30 L', times: [{ labId: INTERNAL, time: min(70) }, { labId: EXTERNAL, time: min(60) }] },
      ],
    },
  ],
  accessories: parts,
  partCategories,
  labs,
  finished: [
    fp('city', 'Zaino city', 'ZC-01', SMALL, [['p01a', 1], ['p02a', 1], ['p04a', 1], ['p07a', 1], ['p08a', 1], ['p10a', 1], ['p15a', 2]]),
    fp('urban', 'Zaino urbano in pelle', 'ZU-02', MEDIUM, [
      ['p01c', 1], ['p02b', 1], ['p04b', 1], ['p06a', 1], ['p07b', 1], ['p08b', 1],
      ['p09a', 1], ['p10b', 1], ['p11a', 1], ['p12b', 1], ['p15b', 3],
    ]),
    fp('trek', 'Zaino trekking 40 L', 'ZT-40', LARGE, [
      ['p01d', 1], ['p02c', 1], ['p03b', 1], ['p05b', 2], ['p06c', 1], ['p07c', 1], ['p08c', 1],
      ['p10a', 1], ['p12a', 1], ['p13a', 4], ['p14b', 1], ['p15a', 4],
    ]),
  ],
});
