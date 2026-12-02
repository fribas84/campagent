import net from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');

if (existsSync(envFile)) {
  for (const rawLine of readFileSync(envFile, 'utf8').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Falta DATABASE_URL. Copiá .env.example a .env en la raíz.');
  process.exit(1);
}

const parsed = new URL(databaseUrl);
const host = parsed.hostname || '127.0.0.1';
const port = Number(parsed.port || 5432);

function attempt() {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1000);
    socket.on('connect', () => done(true));
    socket.on('timeout', () => done(false));
    socket.on('error', () => done(false));
  });
}

for (let i = 1; i <= 30; i += 1) {
  if (await attempt()) {
    console.log(`[campagent] Postgres acepta conexiones en ${host}:${port}.`);
    process.exit(0);
  }
  console.log(`[campagent] Esperando Postgres en ${host}:${port} (${i}/30)…`);
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

console.error(`[campagent] Postgres no respondió en ${host}:${port}.`);
console.error('  docker compose up -d');
console.error('  docker compose ps');
process.exit(1);
