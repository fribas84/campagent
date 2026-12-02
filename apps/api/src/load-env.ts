import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

/**
 * Carga el .env de la raíz del repo antes de que Prisma o JWT lean process.env.
 * `nest start` corre con cwd = apps/api, y ConfigModule solo mira rutas relativas
 * a ese cwd. Si el archivo no se lee, la API se cae antes de escuchar y el
 * browser ve connection refused en :3001.
 * No pisa variables que ya vengan del entorno.
 */
function findEnvFile(): string | null {
  const starts = [process.cwd(), __dirname];
  for (const start of starts) {
    let dir = start;
    for (let i = 0; i < 6; i += 1) {
      const candidate = resolve(dir, '.env');
      if (existsSync(candidate)) return candidate;
      const parent = resolve(dir, '..');
      if (parent === dir) break;
      dir = parent;
    }
  }
  return null;
}

function applyEnvFile(file: string): void {
  const text = readFileSync(file, 'utf8');
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export function loadRootEnv(): void {
  const file = findEnvFile();
  if (!file) {
    console.error(
      [
        '[campagent api] No encuentro un archivo .env.',
        'Desde la raíz del repo: cp .env.example .env',
        'Sin eso la API no llega a escuchar en el puerto 3001 y el login falla con connection refused.',
      ].join('\n'),
    );
    return;
  }
  applyEnvFile(file);
}

export function explainStartupError(err: unknown): string {
  const message = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
  const hints: string[] = ['[campagent api] No pude arrancar. La web en :3000 no alcanza: el login llama a :3001.', ''];
  if (/JWT_SECRET|secretOrPrivateKey/i.test(message)) {
    hints.push('Falta JWT_SECRET. Tiene que estar en el .env de la raíz (cp .env.example .env).');
  } else if (/P1001|Can't reach database|ECONNREFUSED.*5432|connect ECONNREFUSED/i.test(message)) {
    hints.push('Postgres no acepta conexiones.');
    hints.push('  docker compose up -d');
    hints.push('  pnpm db:setup');
    hints.push('Si acabás de levantar el contenedor, esperá unos segundos y reintentá.');
  } else if (/did not initialize yet|@prisma\/client|PrismaClient/i.test(message)) {
    hints.push('El cliente de Prisma no está generado.');
    hints.push('  pnpm --filter @campagent/api exec prisma generate');
    hints.push('En pnpm 10 los postinstall a veces no corren solos. `pnpm dev` lo genera antes de Nest.');
  } else if (/EADDRINUSE/.test(message)) {
    hints.push(`El puerto ${process.env.API_PORT ?? '3001'} ya está ocupado. Cerrá el otro proceso o cambiá API_PORT en .env.`);
  } else {
    hints.push(message);
  }
  return hints.join('\n');
}

loadRootEnv();

const missing = ['DATABASE_URL', 'JWT_SECRET'].filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`[campagent api] Faltan variables: ${missing.join(', ')}.`);
  console.error('Ponelas en el .env de la raíz del repo: cp .env.example .env');
  console.error('Sin JWT_SECRET y DATABASE_URL Nest se cae antes de abrir el puerto 3001.');
  process.exit(1);
}
