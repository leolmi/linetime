// Avvia il CLI di Neutralino (neu) senza installarlo qui: usa quello del progetto se c'è,
// altrimenti quello di edimus (stessa versione del runtime, vedi cli.binaryVersion).
// Uso: node scripts/neu.mjs <argomenti di neu>
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const candidates = [
  join(root, 'node_modules/@neutralinojs/neu/bin/neu.js'),
  join(root, '../edimus/node_modules/@neutralinojs/neu/bin/neu.js'),
];
const neu = candidates.find(existsSync);
if (!neu) throw new Error(`neu not found in:\n${candidates.join('\n')}`);
const { status } = spawnSync(process.execPath, [neu, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(status ?? 1);
