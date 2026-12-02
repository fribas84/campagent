import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!existsSync(path.join(root, '.env'))) {
  console.error('Falta .env en la raíz del repo.');
  console.error('  cp .env.example .env');
  console.error('Sin ese archivo la API no arranca y el login da connection refused en :3001.');
  process.exit(1);
}

const children = [];

function start(name, script) {
  // stdio inherit: si pipeamos, Node bufferiza el stdout del hijo y los
  // errores de arranque de Nest aparecen tarde o nunca.
  const child = spawn('pnpm', ['--filter', script, 'dev'], {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });
  child.on('exit', (code, signal) => {
    if (signal) return;
    console.error(`[${name}] terminó con código ${code ?? 'desconocido'}.`);
    if (name === 'api' && code) {
      console.error('[api] La web puede seguir en :3000, pero el login no va a andar hasta que esta API escuche en :3001.');
      console.error('[api] Mirá el error de arriba. Lo habitual: Postgres caído, falta .env, o Prisma sin generar.');
    }
  });
  children.push(child);
}

function stop() {
  for (const child of children) child.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

console.log('[campagent] Levantando API (:3001) y web (:3000).');
start('api', '@campagent/api');
start('web', '@campagent/web');
