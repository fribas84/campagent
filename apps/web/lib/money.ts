import { Role } from './types';

export function formatArs(cents: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(cents / 100);
}

/** Acepta 45000, 45.000 y 45.000,50. Devuelve centavos. */
export function parseArsToCents(input: string): number | null {
  const cleaned = input.trim().replace(/\$/g, '').replace(/\s/g, '');
  if (!cleaned) return null;
  let normalized = cleaned;
  if (cleaned.includes(',')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  const cents = Math.round(value * 100);
  if (cents > 200_000_000) return null;
  return cents;
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRange(startsOn: string, endsOn: string): string {
  return `${formatDate(startsOn)} – ${formatDate(endsOn)}`;
}

export function roleLabel(role: Role): string {
  if (role === 'OWNER') return 'Dueño';
  if (role === 'ADMIN') return 'Admin';
  if (role === 'PARTICIPANT') return 'Familia';
  return 'Invitado';
}

export function isStaff(role: Role): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}
