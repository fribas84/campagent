import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { mkdir, rm, writeFile } from 'fs/promises';
import { join } from 'path';
import { FileStorage, SavedFile } from './file-storage';

const ALLOWED: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const KEY_PATTERN = /^[a-f0-9]{32}\.(jpg|png|webp|pdf)$/;
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Disco local para desarrollo. La interfaz FileStorage es el punto para
 * enchufar S3 u otro backend sin tocar gastos ni liquidación.
 */
@Injectable()
export class LocalDiskStorage extends FileStorage {
  constructor(private readonly config: ConfigService) {
    super();
  }

  private root(): string {
    return this.config.get<string>('UPLOAD_DIR') ?? './uploads';
  }

  async save(input: { bytes: Buffer; contentType: string }): Promise<SavedFile> {
    const extension = ALLOWED[input.contentType];
    if (!extension) {
      throw new BadRequestException('El comprobante tiene que ser JPG, PNG, WEBP o PDF');
    }
    if (input.bytes.length === 0) throw new BadRequestException('El archivo está vacío');
    if (input.bytes.length > MAX_BYTES) throw new BadRequestException('El comprobante supera los 5 MB');
    const key = `${randomBytes(16).toString('hex')}${extension}`;
    const root = this.root();
    await mkdir(root, { recursive: true });
    await writeFile(join(root, key), input.bytes);
    return { key };
  }

  pathFor(key: string): string {
    if (!KEY_PATTERN.test(key)) throw new BadRequestException('Archivo inválido');
    return join(this.root(), key);
  }

  async delete(key: string): Promise<void> {
    if (!KEY_PATTERN.test(key)) return;
    await rm(join(this.root(), key), { force: true });
  }
}
