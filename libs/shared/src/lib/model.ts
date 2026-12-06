/** Durata espressa in secondi interi. */
export type Seconds = number;

/** Nodo dell'albero categorie di un prodotto base. Senza figli = foglia (PB vero e proprio). */
export interface CategoryNode {
  id: string;
  name: string;
  description?: string;
  /** Sottocategorie; assenti o vuote per le foglie. */
  children?: CategoryNode[];
  /** Tempo base di assemblaggio, significativo solo sulle foglie. */
  baseTime?: Seconds;
}

/** Prodotto base (PB): radice dell'albero categorie (1-5 livelli). */
export interface BaseProduct {
  id: string;
  name: string;
  description?: string;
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
  children?: PartCategory[];
}

/** Parte (nel codice "accessorio", AC) con una sola durata. */
export interface Accessory {
  id: string;
  name: string;
  description?: string;
  /** Categoria della parte; assente = senza categoria (radice). */
  categoryId?: string;
  duration: Seconds;
  /**
   * Id di prodotti base o nodi a cui l'accessorio si applica
   * (vale per tutte le foglie sottostanti). Vuoto = generico.
   */
  targets: string[];
}

export interface AccessoryUse {
  accessoryId: string;
  quantity: number;
}

/** Prodotto finito (PF) salvato nel repertorio dell'utente. */
export interface FinishedProduct {
  id: string;
  name: string;
  code?: string;
  notes?: string;
  productId: string;
  leafId: string;
  accessories: AccessoryUse[];
}

export interface TimeItem {
  accessoryId: string;
  name: string;
  quantity: number;
  unit: Seconds;
  duration: Seconds;
}

/** Risultato del calcolo tempi di un PF. */
export interface TimeBreakdown {
  /** Percorso dei nomi dalla radice alla foglia, es. ['Sedia', 'Base', 'M']. */
  path: string[];
  base: Seconds;
  items: TimeItem[];
  total: Seconds;
}
