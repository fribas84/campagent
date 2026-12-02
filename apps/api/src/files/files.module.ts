import { Module } from '@nestjs/common';
import { FileStorage } from './file-storage';
import { FilesController } from './files.controller';
import { LocalDiskStorage } from './local-disk.storage';

@Module({
  controllers: [FilesController],
  providers: [{ provide: FileStorage, useClass: LocalDiskStorage }],
  exports: [FileStorage],
})
export class FilesModule {}
