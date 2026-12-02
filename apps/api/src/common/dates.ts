import { BadRequestException } from '@nestjs/common';

export function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function parseDateOnly(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('La fecha tiene que ser AAAA-MM-DD');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException('La fecha no existe');
  }
  return date;
}

export function assertDateRange(startsOn: Date, endsOn: Date): void {
  if (endsOn.getTime() < startsOn.getTime()) {
    throw new BadRequestException('La fecha de fin no puede ser anterior al inicio');
  }
}
