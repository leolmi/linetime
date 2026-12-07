/**
 * Accesso al runtime Neutralino. Niente pacchetto npm: il client (`Neutralino`) è
 * apps/web/public/neutralino.js, caricato da index.html; le variabili `NL_*` le inietta la
 * finestra (injectGlobals in neutralino.config.json). Qui sono dichiarate solo le API usate.
 */
export interface DirEntry {
  entry: string;
  path: string;
  type: 'FILE' | 'DIRECTORY';
}

export interface ExecResult {
  pid: number;
  stdOut: string;
  stdErr: string;
  exitCode: number;
}

export interface NeutralinoApi {
  init(): void;
  app: { exit(code?: number): Promise<void> };
  window: { setTitle(title: string): Promise<void> };
  events: { on(event: string, handler: (e: CustomEvent) => void): Promise<unknown> };
  filesystem: {
    readFile(path: string): Promise<string>;
    writeFile(path: string, data: string): Promise<void>;
    createDirectory(path: string): Promise<void>;
    remove(path: string): Promise<void>;
    move(from: string, to: string): Promise<void>;
    copy(from: string, to: string): Promise<void>;
    getStats(path: string): Promise<{ size: number }>;
    getAbsolutePath(path: string): Promise<string>;
    readDirectory(path: string): Promise<DirEntry[]>;
  };
  os: {
    getPath(name: 'config' | 'data' | 'cache' | 'documents' | 'temp'): Promise<string>;
    getEnv(key: string): Promise<string>;
    execCommand(command: string, options?: { background?: boolean }): Promise<ExecResult>;
    open(url: string): Promise<void>;
  };
}

declare global {
  interface Window {
    Neutralino?: NeutralinoApi;
    NL_PORT?: number;
    NL_OS?: string;
    NL_PATH?: string;
    NL_PID?: number;
    NL_ARGS?: string[];
    NL_APPVERSION?: string;
  }
}

/** Gira dentro la finestra Neutralino (altrimenti è il browser di sviluppo). */
export const isDesktop = () => typeof window !== 'undefined' && !!window.NL_PORT && !!window.Neutralino;

export function nl(): NeutralinoApi {
  if (!window.Neutralino) throw new Error('Neutralino runtime not available');
  return window.Neutralino;
}

export const slashes = (path: string) => path.replace(/\\/g, '/');
export const nativePath = (path: string) => (window.NL_OS === 'Windows' ? path.replace(/\//g, '\\') : path);
export const baseName = (path: string) => slashes(path).split('/').pop() ?? path;

let appDir: Promise<string> | undefined;
/** Cartella assoluta dell'eseguibile (NL_PATH può essere relativo, es. "." in sviluppo). */
export function appPath(): Promise<string> {
  appDir ??= nl().filesystem.getAbsolutePath(window.NL_PATH ?? '.').then(slashes);
  return appDir;
}

export const fileExists = (path: string) =>
  nl().filesystem.getStats(path).then(
    () => true,
    () => false,
  );

/** Esegue un comando e ne restituisce l'output; lancia se fallisce. */
export async function run(command: string): Promise<string> {
  const { stdOut, stdErr, exitCode } = await nl().os.execCommand(command);
  if (exitCode !== 0) throw new Error(stdErr.trim() || `${command.split(' ')[0]} exit code ${exitCode}`);
  return stdOut;
}

/** Apre una cartella nel file manager del sistema. */
export async function openFolder(path: string): Promise<void> {
  const native = nativePath(path);
  const command = window.NL_OS === 'Windows' ? `explorer "${native}"` : window.NL_OS === 'Darwin' ? `open "${native}"` : `xdg-open "${native}"`;
  // explorer esce con codice 1 anche quando funziona: il risultato non si controlla
  await nl().os.execCommand(command, { background: true });
}
