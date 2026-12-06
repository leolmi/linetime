import { formatDuration, LabTime } from '@linetime/shared';

const fmt = (s: number) => formatDuration(s, s % 60 !== 0);

/** Riassunto dei tempi per gli elenchi: "0:50", oppure "0:45–1:00" con più laboratori. */
export function timesLabel(times: LabTime[] | undefined): string {
  if (!times?.length) return '';
  const values = times.map((t) => t.time);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}`;
}

/** Descrizione completa per i suggerimenti: "Interno 0:50 · Esterno 0:45". */
export function timesHint(times: LabTime[] | undefined, labName: (id?: string) => string): string {
  return (times ?? []).map((t) => [labName(t.labId), fmt(t.time)].filter(Boolean).join(' ')).join(' · ');
}

/** Tempi con una riga in più (per un altro laboratorio). */
export function addTime(times: LabTime[] | undefined): LabTime[] {
  return [...(times ?? []), { time: 0 }];
}
