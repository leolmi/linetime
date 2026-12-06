import { fileExists, isDesktop, nl, slashes } from './desktop/neutralino';

/**
 * Dove stanno i dati. Nell'app desktop: file di testo nella cartella dell'utente
 * (%APPDATA%\linetime su Windows). Nel browser (sviluppo, test): localStorage.
 */
let dataDir: string | null = null;
let settingsCache: Record<string, string> = {};
let settingsTimer: ReturnType<typeof setTimeout> | undefined;

const SETTINGS_FILE = 'settings.json';

/** Da chiamare prima dell'avvio di Angular. */
export async function initPlatform(): Promise<void> {
  if (!isDesktop()) return;
  nl().init();
  dataDir = `${slashes(await nl().os.getPath('data'))}/linetime`;
  await nl().filesystem.createDirectory(dataDir).catch(() => undefined);
  try {
    settingsCache = JSON.parse((await readText(SETTINGS_FILE)) ?? '{}');
  } catch {
    settingsCache = {};
  }
}

/** Cartella dei dati (solo app desktop). */
export const dataFolder = () => dataDir;

/** Contenuto di un file dei dati, null se non esiste. Lancia se esiste ma non si legge. */
export async function readText(name: string): Promise<string | null> {
  if (!dataDir) return localStorage.getItem(`lt.file.${name}`);
  const fs = nl().filesystem;
  const path = `${dataDir}/${name}`;
  if (await fileExists(path)) return fs.readFile(path);
  // salvataggio interrotto tra lo spostamento della copia e quello del nuovo file
  if (await fileExists(`${path}.bak`)) return fs.readFile(`${path}.bak`);
  return null;
}

/** Scrive un file dei dati: prima su un file temporaneo, la versione precedente resta in .bak. */
export async function writeText(name: string, text: string): Promise<void> {
  if (!dataDir) {
    localStorage.setItem(`lt.file.${name}`, text);
    return;
  }
  const fs = nl().filesystem;
  const path = `${dataDir}/${name}`;
  await fs.writeFile(`${path}.tmp`, text);
  if (await fileExists(path)) {
    await fs.remove(`${path}.bak`).catch(() => undefined);
    await fs.move(path, `${path}.bak`);
  }
  await fs.move(`${path}.tmp`, path);
}

/** Impostazioni dell'utente (tema, lingua, ...): lette in modo sincrono, salvate in settings.json. */
export const settings = {
  get(key: string): string | null {
    return dataDir ? (settingsCache[key] ?? null) : localStorage.getItem(`lt.${key}`);
  },
  set(key: string, value: string): void {
    if (!dataDir) {
      localStorage.setItem(`lt.${key}`, value);
      return;
    }
    if (settingsCache[key] === value) return;
    settingsCache = { ...settingsCache, [key]: value };
    clearTimeout(settingsTimer);
    settingsTimer = setTimeout(() => {
      writeText(SETTINGS_FILE, JSON.stringify(settingsCache, null, 2)).catch((err) => console.error('settings not saved', err));
    }, 300);
  },
};
