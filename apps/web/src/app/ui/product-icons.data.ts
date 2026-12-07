import type { Lang } from '../core/i18n';

export interface ProductIcon {
  id: string;
  label: Record<Lang, string>;
  /** Contenuto SVG (viewBox 0 0 64 64, tratto `currentColor`). */
  svg: string;
}

const dot = (cx: number, cy: number, r = 1.6) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`;

/** Categorie di base: icone stilizzate disegnate a mano. */
export const PRODUCT_ICONS: ProductIcon[] = [
  {
    id: 'backpack',
    label: { it: 'Zaino', en: 'Backpack' },
    svg: `<path d="M26 12a6 6 0 0 1 12 0"/><rect x="14" y="12" width="36" height="44" rx="11"/>
      <rect x="21" y="34" width="22" height="15" rx="4"/><path d="M21 40h22"/><path d="M14 26h36"/>`,
  },
  {
    id: 'handbag',
    label: { it: 'Borsa', en: 'Handbag' },
    svg: `<path d="M22 26v-6a10 10 0 0 1 20 0v6"/><path d="M12 26h40l-4 28H16z"/>
      <rect x="28" y="30" width="8" height="6" rx="2"/>`,
  },
  {
    id: 'tote',
    label: { it: 'Shopper', en: 'Tote bag' },
    svg: `<path d="M20 24c0-14 9-14 9 0M35 24c0-14 9-14 9 0"/>
      <path d="M14 24h36v30a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2z"/>`,
  },
  {
    id: 'suitcase',
    label: { it: 'Valigia', en: 'Suitcase' },
    svg: `<path d="M24 20v-6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6"/><rect x="10" y="20" width="44" height="34" rx="5"/>
      <path d="M22 20v34M42 20v34"/>`,
  },
  {
    id: 'trolley',
    label: { it: 'Trolley', en: 'Trolley' },
    svg: `<path d="M27 16V6h10v10"/><rect x="18" y="16" width="28" height="38" rx="5"/>
      <path d="M26 24v22M32 24v22M38 24v22"/><circle cx="24" cy="58" r="3"/><circle cx="40" cy="58" r="3"/>`,
  },
  {
    id: 'briefcase',
    label: { it: 'Cartella', en: 'Briefcase' },
    svg: `<path d="M24 22v-5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v5"/><rect x="8" y="22" width="48" height="32" rx="4"/>
      <path d="M8 34h21M35 34h21"/><rect x="29" y="30" width="6" height="8" rx="1.5"/>`,
  },
  {
    id: 'belt',
    label: { it: 'Cintura', en: 'Belt' },
    svg: `<path d="M4 24h14M4 40h14M44 24h4M44 40h4M53 24h7M53 40h7"/>
      <rect x="18" y="16" width="26" height="32" rx="7"/><rect x="24" y="22" width="14" height="20" rx="3"/>
      <path d="M28 32h16"/><rect x="48" y="21" width="5" height="22" rx="2"/>${dot(10, 32, 1.8)}`,
  },
  {
    id: 'gloves',
    label: { it: 'Guanti', en: 'Gloves' },
    svg: `<path d="M21 48V27a3 3 0 0 1 6 0v-8a3 3 0 0 1 6 0v-2a3 3 0 0 1 6 0v4a3 3 0 0 1 6 0v15l5-6a3 3 0 0 1 4.5 4L45 46v2"/>
      <path d="M27 27v9M33 19v14M39 21v12"/><rect x="19" y="48" width="28" height="9" rx="2"/>`,
  },
  {
    id: 'crossbody',
    label: { it: 'Borsello', en: 'Crossbody bag' },
    svg: `<path d="M18 30L42 8a4 4 0 0 1 6 4l-4 18"/><rect x="12" y="30" width="36" height="24" rx="5"/>
      <path d="M12 37q18 9 36 0"/>${dot(30, 41.5, 2)}`,
  },
  {
    id: 'wallet',
    label: { it: 'Portafoglio', en: 'Wallet' },
    svg: `<path d="M16 18v-5a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v5"/><rect x="8" y="18" width="48" height="32" rx="5"/>
      <path d="M56 28H43a4 4 0 0 0 0 8h13"/>${dot(43, 32)}`,
  },
  {
    id: 'beltbag',
    label: { it: 'Marsupio', en: 'Belt bag' },
    svg: `<path d="M14 28c10-6 26-6 36 0v12c-10 8-26 8-36 0z"/><path d="M19 33c8-4 18-4 26 0"/>
      <path d="M14 31H4M14 37H4M50 31h10M50 37h10"/>`,
  },
  {
    id: 'clutch',
    label: { it: 'Pochette', en: 'Clutch' },
    svg: `<rect x="8" y="20" width="48" height="28" rx="4"/><path d="M8 24l24 14 24-14"/>${dot(32, 38, 2.5)}`,
  },
  {
    id: 'other',
    label: { it: 'Altro', en: 'Other' },
    svg: `<path d="M34 8h20v20L30 52 10 32z"/><circle cx="45" cy="17" r="3"/>`,
  },
  {
    id: 'none',
    label: { it: 'Nessuna icona adatta', en: 'No suitable icon' },
    svg: `<rect x="10" y="10" width="44" height="44" rx="8" stroke-dasharray="5 5"/>
      <path d="M26 26a6 6 0 1 1 8 5.6c-1.4.6-2 1.6-2 3V37"/>${dot(32, 44, 2)}`,
  },
];

const byId = new Map(PRODUCT_ICONS.map((i) => [i.id, i]));
export const productIcon = (id?: string): ProductIcon => byId.get(id ?? '') ?? byId.get('other')!;

/** SVG completo per un contenuto di icona. */
export const wrapSvg = (inner: string) =>
  `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
