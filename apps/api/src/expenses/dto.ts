import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

function emptyToUndefined({ value }: { value: unknown }): unknown {
  if (value === '' || value === null || value === undefined) return undefined;
  return value;
}

export class CreateExpenseDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'La descripción es obligatoria' })
  @MaxLength(200)
  description!: string;

  @Type(() => Number)
  @IsInt({ message: 'El monto es inválido' })
  @Min(1, { message: 'El monto tiene que ser mayor a cero' })
  @Max(200_000_000)
  amountCents!: number;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  purchaseItemId?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  registrationId?: string;
}

export class UpdateExpenseDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description?: string;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200_000_000)
  amountCents?: number;

  @Transform(({ value }) => (value === '' ? null : value))
  @IsOptional()
  purchaseItemId?: string | null;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  registrationId?: string;
}
