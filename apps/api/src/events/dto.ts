import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function emptyToUndefined({ value }: { value: unknown }): unknown {
  if (value === '' || value === null) return undefined;
  return typeof value === 'string' ? value.trim() : value;
}

export class BaseCostInputDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1, { message: 'El costo base necesita un nombre' })
  @MaxLength(80)
  label!: string;

  @Type(() => Number)
  @IsInt({ message: 'El monto del costo base es inválido' })
  @Min(1, { message: 'El costo base tiene que ser mayor a cero' })
  @Max(200_000_000)
  amountCents!: number;
}

export class CreateEventDto {
  @Transform(trimString)
  @IsString()
  @MinLength(2, { message: 'El nombre del evento es muy corto' })
  @MaxLength(120)
  name!: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1, { message: 'Falta el nombre del lugar' })
  @MaxLength(160)
  placeName!: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1, { message: 'Falta la dirección' })
  @MaxLength(240)
  address!: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsUrl({ require_protocol: true, require_tld: false }, { message: 'El link del mapa no es una URL' })
  mapUrl?: string;

  @Transform(emptyToUndefined)
  @Type(() => Number)
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @Transform(emptyToUndefined)
  @Type(() => Number)
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsString()
  startsOn!: string;

  @IsString()
  endsOn!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => BaseCostInputDto)
  baseCosts?: BaseCostInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === 'string' ? item.trim().toLowerCase() : item))
      : value,
  )
  @IsEmail({}, { each: true, message: 'Hay un email de admin inválido' })
  adminEmails?: string[];
}

export class UpdateEventDto {
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  placeName?: string;

  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(240)
  address?: string;

  @Transform(({ value }) => (value === '' ? null : typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUrl({ require_protocol: true, require_tld: false }, { message: 'El link del mapa no es una URL' })
  mapUrl?: string | null;

  @Transform(({ value }) => (value === '' || value === null ? null : value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @Transform(({ value }) => (value === '' || value === null ? null : value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @IsString()
  startsOn?: string;

  @IsOptional()
  @IsString()
  endsOn?: string;
}

export class AddAdminDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'El email no es válido' })
  email!: string;
}

export class CreateBaseCostDto extends BaseCostInputDto {
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  paidByUserId?: string;
}

export class UpdateBaseCostDto {
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  label?: string;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200_000_000)
  amountCents?: number;

  @Transform(({ value }) => (value === '' ? null : value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  paidByUserId?: string | null;
}

export class CatalogItemDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1, { message: 'Falta el nombre' })
  @MaxLength(120)
  name!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateCatalogItemDto {
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
