import { formatDurationUnits, LabTime, PartUnit } from '@linetime/shared';

/** Suffisso dei tempi negli elenchi: "/m" per le parti al metro, niente per le altre. */
export const unitSuffix = (unit?: PartUnit) => (unit === 'meter' ? '/m' : '');

/** Quantità leggibile: "2", "1,20 m", "—" (a corpo). */
export function formatQuantity(unit: PartUnit | undefined, quantity: number, locale: string): string {
  if (unit === 'lump') return '—';
  if (unit === 'meter') return quantity.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + ' m';
  return String(quantity);
}

/** Intervallo dei tempi per gli elenchi: un solo valore, oppure min–max con più laboratori. */
export function timesRange(times: LabTime[] | undefined): { min: number; max: number } | undefined {
  if (!times?.length) return undefined;
  const values = times.map((t) => t.time);
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** Descrizione completa per i suggerimenti: "Interno 0h50m · Esterno 0h45m". */
export function timesHint(times: LabTime[] | undefined, labName: (id?: string) => string, withSeconds: boolean, minutesOnly: boolean): string {
  return (times ?? []).map((t) => [labName(t.labId), formatDurationUnits(t.time, withSeconds, minutesOnly)].filter(Boolean).join(' ')).join(' · ');
}

/** Tempi con una riga in più (per un altro laboratorio). */
export function addTime(times: LabTime[] | undefined): LabTime[] {
  return [...(times ?? []), { time: 0 }];
}
