import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { CreateExpenseDto, UpdateExpenseDto } from './dto';
import { ExpensesService } from './expenses.service';

const receiptInterceptor = FileInterceptor('receipt', { limits: { fileSize: 5 * 1024 * 1024 } });

@Controller('events/:slug/expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  list(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.expenses.list(user, slug);
  }

  @Post()
  @UseInterceptors(receiptInterceptor)
  create(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Body() dto: CreateExpenseDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.expenses.create(user, slug, dto, file);
  }

  @Patch(':id')
  @UseInterceptors(receiptInterceptor)
  update(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.expenses.update(user, slug, id, dto, file);
  }

  @Delete(':id')
  remove(@CurrentUser() user: User, @Param('slug') slug: string, @Param('id') id: string) {
    return this.expenses.remove(user, slug, id);
  }
}
