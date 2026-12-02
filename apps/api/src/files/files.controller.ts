import { Controller, Get, NotFoundException, Param, StreamableFile } from '@nestjs/common';
import { User } from '@prisma/client';
import { createReadStream } from 'fs';
import { access } from 'fs/promises';
import { AccessService } from '../authz/access.service';
import { canTouchFamily } from '../authz/policy';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { FileStorage } from './file-storage';

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

@Controller('files')
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessService: AccessService,
    private readonly storage: FileStorage,
  ) {}

  @Get(':key')
  async get(@CurrentUser() user: User, @Param('key') key: string): Promise<StreamableFile> {
    const expense = await this.prisma.expense.findFirst({
      where: { receiptKey: key },
      include: { registration: true },
    });
    if (!expense) throw new NotFoundException('Archivo no encontrado');
    const role = await this.accessService.roleFor(expense.eventId, user.id);
    if (!canTouchFamily(role, expense.registration.userId, user.id)) {
      throw new NotFoundException('Archivo no encontrado');
    }
    const filePath = this.storage.pathFor(key);
    try {
      await access(filePath);
    } catch {
      throw new NotFoundException('Archivo no encontrado');
    }
    const extension = key.split('.').pop() ?? '';
    return new StreamableFile(createReadStream(filePath), {
      type: CONTENT_TYPES[extension] ?? 'application/octet-stream',
      disposition: `inline; filename="${key}"`,
    });
  }
}
