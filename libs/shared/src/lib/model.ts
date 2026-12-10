/** Durata espressa in secondi interi. */
export type Seconds = number;

/** Laboratorio in cui si esegue una lavorazione. */
export interface Lab {
  id: string;
  name: string;
}

/**
 * Tempo di una lavorazione. Con un solo tempo il laboratorio può mancare;
 * con più tempi ognuno ha il suo laboratorio (diverso dagli altri).
 */
export interface LabTime {
  labId?: string;
  time: Seconds;
}

/**
 * Elemento dell'albero di un prodotto base, in uno di tre stati:
 * - vuoto: né tempi né figli (ancora da decidere, non assemblabile);
 * - foglia: ha almeno un tempo (e nessun figlio);
 * - categoria: ha almeno un figlio (e nessun tempo).
 */
export interface CategoryNode {
  id: string;
  name: string;
  description?: string;
  children?: CategoryNode[];
  times?: LabTime[];
}

/** Prodotto base (PB): radice dell'albero (1-5 livelli); può essere anche direttamente una foglia. */
export interface BaseProduct extends CategoryNode {
  /** Nomi dei livelli, es. ['base', 'taglia']. */
  levels: string[];
  /** Icona della categoria di base (es. 'backpack', 'wallet'). */
  icon?: string;
  children: CategoryNode[];
}

/** Categoria delle parti (albero, 1-5 livelli): le parti stanno in una categoria qualsiasi. */
export interface PartCategory {
  id: string;
  name: string;
  description?: string;
  children?: PartCategory[];
}

/**
 * Unità di misura di una parte, a cui si riferisce il suo tempo:
 * - `piece`: al pezzo, quantità intera;
 * - `meter`: al metro (cuciture, piping, bordature), quantità = lunghezza in metri, decimale;
 * - `lump`: a corpo, una volta per prodotto, senza quantità.
 */
export type PartUnit = 'piece' | 'meter' | 'lump';

export const PART_UNITS: PartUnit[] = ['piece', 'meter', 'lump'];

/** Parte (nel codice "accessorio", AC). */
export interface Accessory {
  id: string;
  name: string;
  description?: string;
  /** Categoria della parte; assente = senza categoria (radice). */
  categoryId?: string;
  /** Tempi della parte (almeno uno), per unità di misura. */
  times: LabTime[];
  /** Unità di misura dei tempi; assente = al pezzo. */
  unit?: PartUnit;
  /**
   * Id di prodotti base o nodi a cui l'accessorio si applica
   * (vale per tutte le foglie sottostanti). Vuoto = generico.
   */
  targets: string[];
}

export interface AccessoryUse {
  accessoryId: string;
  /** Pezzi (intero), metri (decimale) o 1 (a corpo), secondo l'unità della parte. */
  quantity: number;
  /** Laboratorio scelto, se la parte ha più tempi. */
  labId?: string;
}

/** Prodotto finito (PF) salvato nel repertorio dell'utente. */
export interface FinishedProduct {
  id: string;
  name: string;
  code?: string;
  notes?: string;
  /** Stagione (testo libero, es. "PE 2027"). */
  season?: string;
  /** Foto del prodotto: data URL JPEG già ritagliata e ridimensionata. */
  image?: string;
  productId: string;
  /** Foglia scelta: un nodo dell'albero o il prodotto base stesso. */
  leafId: string;
  /** Laboratorio scelto per la base, se la foglia ha più tempi. */
  baseLabId?: string;
  accessories: AccessoryUse[];
}

export interface TimeItem {
  accessoryId: string;
  name: string;
  /** Unità di misura della parte. */
  measure: PartUnit;
  quantity: number;
  labId?: string;
  unit: Seconds;
  duration: Seconds;
}

/** Risultato del calcolo tempi di un PF. */
export interface TimeBreakdown {
  /** Percorso dei nomi dalla radice alla foglia, es. ['Sedia', 'Base', 'M']. */
  path: string[];
  base: Seconds;
  baseLabId?: string;
  items: TimeItem[];
  total: Seconds;
  /** Laboratori diversi coinvolti (0 se nessun tempo specifica il laboratorio). */
  labs: number;
}
