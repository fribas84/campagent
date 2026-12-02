import { randomBytes } from 'crypto';

export function slugifyName(name: string, suffix = randomBytes(2).toString('hex')): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return `${base || 'evento'}-${suffix}`;
}
