export function isDevLoginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== 'production' && env.AUTH_DEV_LOGIN === 'true';
}

/** Solo paths relativos. Evita un open redirect en el callback de Google. */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string') return '/eventos';
  if (!value.startsWith('/')) return '/eventos';
  if (value.startsWith('//')) return '/eventos';
  if (value.includes('://')) return '/eventos';
  if (value.includes('\\')) return '/eventos';
  return value;
}
