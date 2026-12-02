import { Role } from './types';

function arsParts(cents: number): { sign: string; grouped: string; frac: string } {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return { sign, grouped, frac };
}

/**
 * Formato fijo es-AR, sin Intl. Node y el browser no arman igual el peso
 * (espacio de no separación, "ARS" vs "$") y eso rompe la hidratación.
 */
export function formatArs(cents: number): string {
  const { sign, grouped, frac } = arsParts(cents);
  return `${sign}$ ${grouped},${frac}`;
}

export function formatArsInput(cents: number): string {
  const { sign, grouped, frac } = arsParts(cents);
  return `${sign}${grouped},${frac}`;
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

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  const monthIndex = Number(month) - 1;
  const monthName = MONTHS[monthIndex] ?? month;
  return `${Number(day)} ${monthName} ${year}`;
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
