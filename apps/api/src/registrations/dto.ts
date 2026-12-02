import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class RegistrationDto {
  @Transform(trimString)
  @IsString()
  @MinLength(2, { message: 'Falta el nombre del adulto' })
  @MaxLength(80)
  parentName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'El email de contacto no es válido' })
  email!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Agregá al menos un hijo' })
  @ArrayMaxSize(12, { message: 'Hay demasiados hijos en la inscripción' })
  @IsString({ each: true })
  children!: string[];

  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  purchaseItemIds!: string[];

  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  activityIds!: string[];

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankAlias?: string;
}

export class StaffRegistrationDto extends RegistrationDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'DROPPED'], { message: 'El estado no es válido' })
  status?: 'ACTIVE' | 'DROPPED';
}
