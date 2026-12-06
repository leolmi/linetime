// Prepara la cartella portabile release/linetime (nessuna installazione: si copia dove si vuole)
// con l'eseguibile Neutralino a risorse incorporate (`neu build --release --embed-resources`), e
// il pacchetto di aggiornamento pubblicato come release GitHub (npm run release):
// release/linetime-<versione>-win-x64.zip e release/manifest.json che lo descrive.
// La versione è quella di neutralino.config.json.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = join(root, 'release');
const out = join(releaseDir, 'linetime');
const { version } = JSON.parse(readFileSync(join(root, 'neutralino.config.json'), 'utf8'));

const exe = join(root, 'dist/desktop/linetime/linetime-win_x64.exe');
if (!existsSync(exe)) throw new Error('missing dist/desktop/linetime/linetime-win_x64.exe: run "npm run desktop:build" first');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
copyFileSync(exe, join(out, 'linetime.exe'));
console.log(`portable folder ready: ${out}`);

const zipName = `linetime-${version}-win-x64.zip`;
for (const old of readdirSync(releaseDir).filter((name) => /^linetime-.*-win-x64\.zip$/.test(name))) rmSync(join(releaseDir, old));
// tar.exe (bsdtar, parte di Windows 10 e successivi) crea uno zip dall'estensione con -a
execFileSync('tar.exe', ['-a', '-c', '-f', join(releaseDir, zipName), '-C', out, 'linetime.exe'], { stdio: 'inherit' });
const zip = readFileSync(join(releaseDir, zipName));
const manifest = {
  version,
  package: { name: zipName, size: zip.length, sha256: createHash('sha256').update(zip).digest('hex') },
};
writeFileSync(join(releaseDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`update package ready: ${join(releaseDir, zipName)} (${(zip.length / 1048576).toFixed(1)} MB)`);
