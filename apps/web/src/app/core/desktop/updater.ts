import { isDevMode } from '@angular/core';
import { appPath, baseName, fileExists, nativePath, nl, run, slashes } from './neutralino';
import { UPDATE_SCRIPT } from './update-script';

/** Una versione dell'app pubblicata come release GitHub. */
export interface AppRelease {
  version: string;
  /** Note della release, come scritte su GitHub. */
  notes: string;
  /** Pagina della release, per leggerla (o scaricarla a mano) nel browser. */
  page: string;
  download: { url: string; size: number; sha256: string };
}

/** Perché la release non si può installare qui: avviata dai sorgenti, cartella non scrivibile. */
export type UpdateBlocker = { reason: 'dev' } | { reason: 'readonly'; dir: string };

/** Testi mostrati dall'installer ad app chiusa (nella lingua dell'app). */
export interface UpdateTexts {
  title: string;
  waitOthers: string;
  failed: string;
}

export interface InstalledUpdate {
  from: string;
  to: string;
}

/** Scritto dall'installer prima di avviare la nuova versione, tolto da questa all'avvio. */
const MARKER = 'linetime-update.json';

/** Descrizione del pacchetto pubblicato con la release (scripts/package.mjs). */
interface ReleaseManifest {
  version: string;
  package: { name: string; size: number; sha256: string };
}

interface ReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

const exeName = () => baseName(window.NL_ARGS?.[0] ?? 'linetime.exe');

/** Confronta versioni puntate ("1.10.0" > "1.9.2"). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff) return Math.sign(diff);
  }
  return 0;
}

/**
 * Ultima release di `repo` ("owner/nome") con un pacchetto, null se non c'è. La release si legge
 * con l'API REST (aperta alle pagine), il manifest con curl.exe (i download di GitHub non
 * ammettono pagine di altre origini). curl.exe fa parte di Windows 10 e successivi.
 */
export async function latestRelease(repo: string): Promise<AppRelease | null> {
  const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub: ${response.status} ${response.statusText}`);
  const release = (await response.json()) as { body?: string; html_url: string; assets: ReleaseAsset[] };
  const manifestAsset = release.assets.find((a) => a.name === 'manifest.json');
  if (!manifestAsset) return null;
  const manifest = JSON.parse(await run(`curl.exe -sSfL --max-time 20 "${manifestAsset.browser_download_url}"`)) as ReleaseManifest;
  const zip = release.assets.find((a) => a.name === manifest.package.name);
  if (!zip) return null;
  return {
    version: manifest.version,
    notes: release.body ?? '',
    page: release.html_url,
    download: { url: zip.browser_download_url, size: zip.size, sha256: manifest.package.sha256 },
  };
}

export async function updateBlocker(): Promise<UpdateBlocker | null> {
  // dai sorgenti la cartella è il repository: niente da sostituire
  if (isDevMode()) return { reason: 'dev' };
  const dir = await appPath();
  const probe = `${dir}/.linetime-write-test`;
  try {
    await nl().filesystem.writeFile(probe, '');
    await nl().filesystem.remove(probe);
  } catch {
    return { reason: 'readonly', dir: nativePath(dir) };
  }
  return null;
}

/** Altre finestre dell'app aperte su questo PC (vanno chiuse prima di sostituire i file). */
export async function otherInstances(): Promise<number> {
  const exe = exeName();
  const { stdOut } = await nl().os.execCommand(`tasklist /FI "IMAGENAME eq ${exe}" /FO CSV /NH`);
  const running = stdOut.split(/\r?\n/).filter((line) => line.toLowerCase().startsWith(`"${exe.toLowerCase()}"`)).length;
  return Math.max(0, running - 1);
}

/** Scarica il pacchetto, avvia l'installer e chiude l'app. */
export async function installRelease(release: AppRelease, texts: UpdateTexts): Promise<void> {
  const fs = nl().filesystem;
  const work = `${slashes(await nl().os.getEnv('TEMP'))}/linetime-update`;
  await fs.createDirectory(work).catch(() => undefined);
  // scaricato ad app aperta: un errore si vede qui, senza aver chiuso nulla
  const zip = nativePath(`${work}/package.zip`);
  await run(`curl.exe -sSfL --max-time 900 -o "${zip}" "${release.download.url}"`);
  const config = {
    ...texts,
    appDir: nativePath(await appPath()),
    exe: exeName(),
    pid: window.NL_PID,
    zip,
    sha256: release.download.sha256,
    from: window.NL_APPVERSION,
    to: release.version,
  };
  await fs.writeFile(`${work}/update.ps1`, UPDATE_SCRIPT);
  await fs.writeFile(`${work}/update.json`, JSON.stringify(config));
  const script = nativePath(`${work}/update.ps1`);
  const json = nativePath(`${work}/update.json`);
  await nl().os.execCommand(`powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${script}" -Config "${json}"`, {
    background: true,
  });
  await nl().app.exit();
}

/** All'avvio: toglie ciò che l'ultimo aggiornamento ha lasciato; l'aggiornamento se è appena avvenuto. */
export async function finishUpdate(): Promise<InstalledUpdate | null> {
  if (isDevMode()) return null;
  const fs = nl().filesystem;
  const dir = await appPath();
  let done: InstalledUpdate | null = null;
  const marker = `${dir}/${MARKER}`;
  if (await fileExists(marker)) {
    try {
      done = JSON.parse((await fs.readFile(marker)).replace(/^\uFEFF/, '')) as InstalledUpdate;
    } catch {
      // illeggibile: l'aggiornamento è avvenuto comunque
    }
    // tolto per primo: l'installer, ancora in attesa, lo prende come segno di un avvio riuscito
    await fs.remove(marker).catch(() => undefined);
  }
  for (const entry of await fs.readDirectory(dir).catch(() => [])) {
    if (entry.type === 'FILE' && entry.entry.endsWith('.old')) await fs.remove(entry.path).catch(() => undefined);
  }
  return done;
}
