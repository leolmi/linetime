import { Accessory, FinishedProduct, Lab, LabTime, PartCategory, PartUnit } from './model';
import { Catalog } from './catalog';

/** Dati di prova (zaino, borsa, trolley, cintura): tempi verosimili ma non reali. */

const min = (m: number) => Math.round(m * 60);

const ZAINO = 'demo-zaino';
const SMALL = 'demo-zaino-piccolo';
const MEDIUM = 'demo-zaino-medio';
const LARGE = 'demo-zaino-grande';

const BORSA = 'demo-borsa';
const TOTE = 'demo-borsa-tote';
const BAULETTO = 'demo-borsa-bauletto';

const TROLLEY = 'demo-trolley';
const CINTURA = 'demo-cintura';

type Unit = 'a coppia' | 'al pezzo' | 'a coppia di alette' | 'al set' | 'al metro';
/** [id, parte, variante, unità, descrizione, minuti, compatibilità (vuoto = generica)] */
type Row = [string, string, string, Unit, string, number, string[]];

const rows: Row[] = [
  ['p01a', 'Spallacci', 'A Piatti / basici', 'a coppia', 'Nastro (webbing) semplice o striscia in pelle/tessuto accoppiata senza imbottitura.', 6, [ZAINO]],
  ['p01b', 'Spallacci', 'B Imbottiti bordati', 'a coppia', 'Sagomati con anima in espanso (EVA/PE) e perimetro rifinito con nastro bordatore (binding).', 18, [ZAINO]],
  ['p01c', 'Spallacci', 'C Imbottiti rivoltati (a sacco)', 'a coppia', 'Sagomati, cuciti al rovescio, rivoltati e ribattuti perimetralmente; tipici della pelletteria e degli zaini urbani.', 28, [ZAINO]],
  ['p01d', 'Spallacci', 'D Ergonomici avanzati', 'a coppia', 'Struttura multi-materiale (rete 3D interna), curve a "S", cinghia sternale scorrevole e tiranti superiori (load lifters).', 40, [MEDIUM, LARGE]],

  ['p02a', 'Maniglia superiore', 'A Nastro semplice', 'al pezzo', 'Fettuccia ripiegata o doppiata al centro con impuntura lineare.', 2, [ZAINO, BORSA]],
  ['p02b', 'Maniglia superiore', 'B Piattina rinforzata', 'al pezzo', 'Striscia in pelle o tessuto con anima piatta (Salpa/Texon), margini rimboccati o tinti a costa.', 6, [SMALL, MEDIUM, BORSA]],
  ['p02c', 'Maniglia superiore', 'C Tubolare / bombata', 'al pezzo', 'Anima cilindrica in corda o gomma, rivestimento sagomato, cucitura longitudinale e attacchi rinforzati (rivetti o travette pesanti).', 10, [LARGE, TROLLEY]],

  ['p03a', 'Tasca esterna a soffietto', 'A Soffietto semplice (piegato)', 'al pezzo', 'Pannello unico con pince agli angoli per creare volume, applicato a filo sul quadrante.', 8, [ZAINO, BORSA, TROLLEY]],
  ['p03b', 'Tasca esterna a soffietto', 'B Tridimensionale (fascia e zip)', 'al pezzo', 'Fascia perimetrale, lampo con cursori, fondo tasca e pannello frontale uniti a sacco.', 18, [ZAINO, BORSA, TROLLEY]],
  ['p03c', 'Tasca esterna a soffietto', 'C Strutturata con profilino e soffietto interno', 'al pezzo', 'Cordoncino perimetrale (piping) e soffietti laterali a fisarmonica che trattengono il contenuto all\'apertura.', 26, [MEDIUM, LARGE]],

  ['p04a', 'Tasca a filo con zip', 'A Zip esposta', 'al pezzo', 'Apertura intagliata con lampo in vista e sacco tasca interno.', 9, [ZAINO, BORSA, TROLLEY]],
  ['p04b', 'Tasca a filo con zip', 'B Con filetto / coprizip (welt pocket)', 'al pezzo', 'Labbri ripiegati o patta superiore che nasconde la cerniera; richiede scarnitura e precisione al millimetro.', 16, [ZAINO, BORSA, TROLLEY]],
  ['p04c', 'Tasca a filo con zip', 'C Termosaldata / laser-cut', 'al pezzo', 'Finestra tagliata al laser con cornice in poliuretano termoadesivo e zip impermeabile (linee tecniche).', 12, [ZAINO, BORSA, TROLLEY]],

  ['p05a', 'Tasca laterale porta-borraccia', 'A Rete / tessuto elasticizzato piatto', 'al pezzo', 'Pannello semplice con bordo superiore elasticizzato.', 5, [ZAINO]],
  ['p05b', 'Tasca laterale porta-borraccia', 'B Soffietto espandibile', 'al pezzo', 'Piega di espansione centrale o laterale e coulisse di regolazione.', 9, [MEDIUM, LARGE]],
  ['p05c', 'Tasca laterale porta-borraccia', 'C A scomparsa (con zip)', 'al pezzo', 'Chiusa a filo sulla fiancata quando non utilizzata.', 12, [MEDIUM, LARGE]],

  ['p06a', 'Schienale', 'A Semplice / morbido', 'al pezzo', 'Tessuto o pelle accoppiato a uno strato leggero di espanso, senza irrigidimenti.', 8, [ZAINO]],
  ['p06b', 'Schienale', 'B Strutturato con trapuntatura', 'al pezzo', 'Schiuma EVA ad alta densità, lastra rigida interna (Texon/HDPE) e cuciture a canali per l\'aerazione.', 20, [ZAINO]],
  ['p06c', 'Schienale', 'C Tecnico ventilato (air-mesh + telaio)', 'al pezzo', 'Pannelli imbottiti separati per i canali d\'aria e tasca interna con stecca metallica sagomabile.', 32, [MEDIUM, LARGE]],

  ['p07a', 'Fascia perimetrale con zip principale', 'A Singolo scomparto', 'al pezzo', 'Due strisce accoppiate alla zip principale e unite al pannello di fondo.', 14, [ZAINO, BAULETTO, TROLLEY]],
  ['p07b', 'Fascia perimetrale con zip principale', 'B Con patta parapioggia (storm flap)', 'al pezzo', 'Striscia rimboccata o bordata a copertura dei denti della lampo.', 20, [ZAINO, BAULETTO, TROLLEY]],
  ['p07c', 'Fascia perimetrale con zip principale', 'C Doppia fascia (doppio scomparto)', 'al pezzo', 'Due anelli perimetrali distinti separati da un divisorio centrale.', 30, [MEDIUM, LARGE, TROLLEY]],

  ['p08a', 'Fondo strutturale', 'A Continuo', 'al pezzo', 'Parte integrante della fascia perimetrale, senza rinforzi.', 3, [ZAINO, BORSA, TROLLEY]],
  ['p08b', 'Fondo strutturale', 'B Rinforzato', 'al pezzo', 'Pannello dedicato (anti-abrasione o pelle spessa) accoppiato a Texon o gomma rigida.', 10, [ZAINO, BORSA, TROLLEY]],
  ['p08c', 'Fondo strutturale', 'C Protetto', 'al pezzo', 'Come B, con piedini salvafondo metallici o nervature in gomma cucite.', 16, [ZAINO, BORSA, TROLLEY]],

  ['p09a', 'Scomparto laptop / tablet', 'A Tasca piatta foderata', 'al pezzo', 'Divisorio semplice in tessuto con bordo superiore rifinito.', 8, [MEDIUM, LARGE, BAULETTO]],
  ['p09b', 'Scomparto laptop / tablet', 'B Tasca imbottita sospesa', 'al pezzo', 'Pannello in neoprene/espanso rialzato dal fondo (anti-urto) con linguetta in velcro o elastico.', 16, [MEDIUM, LARGE, BAULETTO]],

  ['p10a', 'Organizer interno', 'A Basico', 'al pezzo', '1 o 2 taschine piatte applicate sul quadrante della fodera.', 6, [ZAINO, BORSA, TROLLEY]],
  ['p10b', 'Organizer interno', 'B Multi-funzione', 'al pezzo', 'Porta-penne, soffietti porta-smartphone, tasca con zip in rete e nastro con moschettone portachiavi.', 22, [ZAINO, BORSA, TROLLEY]],

  ['p11a', 'Passante trolley', 'A Fascia piatta', 'al pezzo', 'Nastro o tessuto cucito ai lati dello schienale.', 4, [MEDIUM, LARGE, BAULETTO]],
  ['p11b', 'Passante trolley', 'B Fascia imbottita / trasformabile', 'al pezzo', 'Integrata nello schienale o con zip inferiore (diventa tasca).', 12, [MEDIUM, LARGE, BAULETTO]],
  ['p12a', 'Attacchi base spallacci (chapes)', 'A Nastro nel regolatore', 'a coppia', 'Nastro piegato nel regolatore (triglide) e inserito in cucitura.', 4, [ZAINO]],
  ['p12b', 'Attacchi base spallacci (chapes)', 'B Linguetta sagomata rivettata', 'a coppia', 'Linguetta in pelle/tessuto rinforzato (triangolare o a goccia), scarnita, cucita a "X" e rivettata.', 10, [ZAINO]],
  ['p13a', 'Cinghia di compressione / chiusura', 'A Nastro con fibbia a scatto', 'al pezzo', 'Nastro con fibbia a scatto standard.', 3, [ZAINO, TROLLEY]],
  ['p13b', 'Cinghia di compressione / chiusura', 'B Cinturino doppiato', 'al pezzo', 'Pelle/tessuto doppiato con fibbia metallica ad ardiglione o chiusura magnetica.', 7, [ZAINO, BORSA]],
  ['p14a', 'Cintura ventrale', 'A Nastro a scomparsa', 'a coppia di alette', 'Nastro semplice a scomparsa.', 6, [MEDIUM, LARGE]],
  ['p14b', 'Cintura ventrale', 'B Alette ergonomiche imbottite', 'a coppia di alette', 'Alette imbottite con taschine integrate e fibbia centrale ad alta tenuta.', 22, [LARGE]],
  ['p15a', 'Tiralampo / puller', 'A Cordino', 'al pezzo', 'Cordino annodato o termorestringente.', 1.5, [ZAINO, BORSA, TROLLEY]],
  ['p15b', 'Tiralampo / puller', 'B Linguetta', 'al pezzo', 'Linguetta in pelle/tessuto accoppiata, tinta a costa o rivettata.', 2.5, [ZAINO, BORSA, TROLLEY]],
  ['p16a', 'Tracolla', 'A Fissa', 'al pezzo', 'Nastro o striscia in pelle cucita direttamente ai fianchi.', 5, [BORSA]],
  ['p16b', 'Tracolla', 'B Regolabile staccabile', 'al pezzo', 'Striscia doppiata con regolatore e moschettoni agganciati ad anelli a D.', 9, [BORSA]],

  ['p17a', 'Ruote', 'A Due ruote in linea', 'al set', 'Ruote incassate nel fondo, fissate con viti al guscio interno.', 12, [TROLLEY]],
  ['p17b', 'Ruote', 'B Quattro ruote piroettanti', 'al set', 'Quattro alloggiamenti angolari con ruote doppie girevoli, rinforzo interno del fondo.', 20, [TROLLEY]],
  ['p18a', 'Maniglione telescopico', 'A Stelo singolo', 'al pezzo', 'Telaio a un tubo montato sul retro, con impugnatura a pulsante.', 10, [TROLLEY]],
  ['p18b', 'Maniglione telescopico', 'B Doppio stelo con blocco', 'al pezzo', 'Due tubi a più posizioni con piastra di ripartizione e tasca interna di copertura.', 16, [TROLLEY]],
  ['p19a', 'Angolari protettivi', 'A In gomma cuciti', 'al pezzo', 'Angolare sagomato in gomma cucito sullo spigolo.', 2, [TROLLEY]],
  ['p19b', 'Angolari protettivi', 'B Metallici rivettati', 'al pezzo', 'Angolare in metallo fissato con rivetti passanti.', 3, [TROLLEY]],

  ['p20a', 'Fibbia', 'A Ad ardiglione', 'al pezzo', 'Fibbia classica montata con risvolto cucito o a viti.', 4, [CINTURA]],
  ['p20b', 'Fibbia', 'B A placca / automatica', 'al pezzo', 'Placca a incastro o fibbia a cricchetto senza fori, con morsetto interno.', 6, [CINTURA]],
  ['p21a', 'Passanti', 'A Passante fisso', 'al pezzo', 'Anello in pelle cucito nel risvolto della fibbia.', 3, [CINTURA]],
  ['p21b', 'Passanti', 'B Passante mobile', 'al pezzo', 'Anello chiuso a parte, libero di scorrere sul nastro.', 4, [CINTURA]],
  ['p22a', 'Rifinitura bordo', 'A Tinto a costa', 'al metro', 'Bordi rifilati, levigati e tinti in più mani.', 3.5, [CINTURA]],
  ['p22b', 'Rifinitura bordo', 'B Rimboccato e cucito', 'al metro', 'Bordi scarniti, rimboccati e ribattuti con impuntura perimetrale.', 6, [CINTURA]],

  ['p23a', 'Personalizzazione', 'A Impressione a caldo', 'al pezzo', 'Logo o iniziali impressi a caldo sulla pelle.', 3, []],
  ['p23b', 'Personalizzazione', 'B Targhetta metallica', 'al pezzo', 'Targhetta con logo fissata con viti o rivetti.', 5, []],
];

const groupId = (rowId: string) => `demo-cat-${rowId.slice(0, 3)}`;

/** Categorie che raccolgono più parti; le altre parti stanno ognuna in una categoria di primo livello. */
const parents: { id: string; name: string; from: number; to: number }[] = [
  { id: 'demo-cat-componenti', name: 'Componenti funzionali', from: 11, to: 16 },
  { id: 'demo-cat-trolley', name: 'Trolley', from: 17, to: 19 },
  { id: 'demo-cat-cintura', name: 'Cintura', from: 20, to: 22 },
];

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
/** Parti lavorabili in due laboratori. */
const twoLabs = new Set(['p01c', 'p04b', 'p06b', 'p10b', 'p17b', 'p22b']);
const partTimes = (id: string, minutes: number): LabTime[] =>
  twoLabs.has(id) ? twoLabTimes(minutes) : [{ time: min(minutes) }];

/** Parti che entrano una volta sola nel prodotto (a corpo): schienale, fascia, fondo, ruote, maniglione. */
const lump = new Set(['p06', 'p07', 'p08', 'p17', 'p18']);
const partUnitOf = (id: string, unit: Unit): PartUnit | undefined =>
  unit === 'al metro' ? 'meter' : lump.has(id.slice(0, 3)) ? 'lump' : undefined;

const parts: Accessory[] = rows.map(([id, , variant, unit, text, minutes, targets]) => {
  const measure = partUnitOf(id, unit);
  return {
    id: `demo-${id}`,
    name: variant,
    // l'unità "a coppia" / "al set" resta scritta: dice cosa conta come un pezzo
    description: unit.startsWith('a coppia') || unit === 'al set' ? `${unit[0].toUpperCase()}${unit.slice(1)}. ${text}` : text,
    categoryId: groupId(id),
    times: partTimes(id, minutes),
    ...(measure ? { unit: measure } : {}),
    targets,
  };
});

/** Categorie nell'ordine delle righe: ogni categoria raccoglitrice compare alla sua prima parte. */
const partCategories: PartCategory[] = [];
for (const [id, part] of rows) {
  const gid = groupId(id);
  const n = Number(id.slice(1, 3));
  const parent = parents.find((p) => n >= p.from && n <= p.to);
  let list = partCategories;
  if (parent) {
    let cat = partCategories.find((c) => c.id === parent.id);
    if (!cat) partCategories.push((cat = { id: parent.id, name: parent.name, children: [] }));
    list = cat.children ??= [];
  }
  if (!list.some((c) => c.id === gid)) list.push({ id: gid, name: part });
}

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
 * Catalogo di prova: zaino (3 taglie), borsa (modello e taglia), trolley (3 taglie) e cintura
 * (con un modello ancora vuoto), le parti con le loro varianti e alcuni prodotti finiti.
 */
export const demoCatalog = (): Catalog => ({
  products: [
    {
      id: ZAINO,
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
    {
      id: BORSA,
      name: 'Borsa',
      description: 'Corpo base: quadranti, fianchi, fodera e chiusura.',
      levels: ['modello', 'taglia'],
      icon: 'handbag',
      children: [
        {
          id: TOTE,
          name: 'Tote',
          description: 'Aperta, a sacco morbido',
          children: [
            { id: `${TOTE}-s`, name: 'S', times: [{ time: min(25) }] },
            { id: `${TOTE}-m`, name: 'M', times: [{ time: min(32) }] },
          ],
        },
        {
          id: BAULETTO,
          name: 'Bauletto',
          description: 'Strutturato, con chiusura a zip',
          children: [
            { id: `${BAULETTO}-s`, name: 'S', times: [{ time: min(40) }] },
            { id: `${BAULETTO}-m`, name: 'M', times: [{ time: min(48) }] },
            { id: `${BAULETTO}-l`, name: 'L', times: twoLabTimes(58) },
          ],
        },
      ],
    },
    {
      id: TROLLEY,
      name: 'Trolley',
      description: 'Corpo base: guscio morbido, fodera interna e divisorio a cinghie.',
      levels: ['taglia'],
      icon: 'trolley',
      children: [
        { id: `${TROLLEY}-cabina`, name: 'Cabina', description: '55 × 40 × 20 cm', times: [{ time: min(55) }] },
        { id: `${TROLLEY}-medio`, name: 'Medio', description: '65-70 cm', times: twoLabTimes(70) },
        { id: `${TROLLEY}-grande`, name: 'Grande', description: '75-80 cm', times: twoLabTimes(85) },
      ],
    },
    {
      id: CINTURA,
      name: 'Cintura',
      description: 'Corpo base: taglio del nastro, foratura e punta sagomata.',
      levels: ['modello'],
      icon: 'belt',
      children: [
        { id: `${CINTURA}-classica`, name: 'Classica', description: 'Nastro singolo in cuoio', times: [{ time: min(18) }] },
        { id: `${CINTURA}-reversibile`, name: 'Reversibile', description: 'Due pelli accoppiate, fibbia girevole', times: twoLabTimes(28) },
        { id: `${CINTURA}-intrecciata`, name: 'Intrecciata', description: 'Da definire' },
      ],
    },
  ],
  accessories: parts,
  partCategories,
  labs,
  finished: [
    fp('city', 'Zaino city', 'ZC-01', ZAINO, SMALL, [['p01a', 1], ['p02a', 1], ['p04a', 1], ['p07a', 1], ['p08a', 1], ['p10a', 1], ['p15a', 2]]),
    fp('urban', 'Zaino urbano in pelle', 'ZU-02', ZAINO, MEDIUM, [
      ['p01c', 1], ['p02b', 1], ['p04b', 1], ['p06a', 1], ['p07b', 1], ['p08b', 1],
      ['p09a', 1], ['p10b', 1], ['p11a', 1], ['p12b', 1], ['p15b', 3],
    ]),
    fp('trek', 'Zaino trekking 40 L', 'ZT-40', ZAINO, LARGE, [
      ['p01d', 1], ['p02c', 1], ['p03b', 1], ['p05b', 2], ['p06c', 1], ['p07c', 1], ['p08c', 1],
      ['p10a', 1], ['p12a', 1], ['p13a', 4], ['p14b', 1], ['p15a', 4],
    ]),
    fp('tote', 'Shopper tela e pelle', 'BT-S1', BORSA, `${TOTE}-s`, [['p02a', 2], ['p03a', 1], ['p08b', 1], ['p10a', 1], ['p23a', 1]]),
    fp('bauletto', 'Bauletto in pelle', 'BB-M1', BORSA, `${BAULETTO}-m`, [
      ['p02b', 2], ['p04b', 1], ['p07a', 1], ['p08c', 1], ['p09a', 1],
      ['p10a', 1], ['p11a', 1], ['p15b', 2], ['p16b', 1], ['p23b', 1],
    ]),
    fp('cabina', 'Trolley cabina', 'TR-55', TROLLEY, `${TROLLEY}-cabina`, [
      ['p02c', 1], ['p04a', 1], ['p07b', 1], ['p08c', 1], ['p10b', 1],
      ['p13a', 2], ['p15a', 2], ['p17b', 1], ['p18b', 1], ['p19a', 4],
    ]),
    fp('cintura', 'Cintura classica 35 mm', 'CI-35', CINTURA, `${CINTURA}-classica`, [['p20a', 1], ['p21a', 1], ['p22a', 2.3], ['p23a', 1]]),
  ],
});
