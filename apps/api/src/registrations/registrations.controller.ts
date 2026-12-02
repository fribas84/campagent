import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { RegistrationDto, StaffRegistrationDto } from './dto';
import { RegistrationsService } from './registrations.service';

@Controller('events/:slug')
export class RegistrationsController {
  constructor(private readonly registrations: RegistrationsService) {}

  @Get('registrations')
  list(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.registrations.list(user, slug);
  }

  @Get('registration/me')
  mine(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.registrations.mine(user, slug);
  }

  @Put('registration')
  upsert(@CurrentUser() user: User, @Param('slug') slug: string, @Body() dto: RegistrationDto) {
    return this.registrations.upsertMine(user, slug, dto);
  }

  @Post('registration/dropout')
  @HttpCode(200)
  dropout(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.registrations.dropout(user, slug);
  }

  @Post('registration/reactivate')
  @HttpCode(200)
  reactivate(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.registrations.reactivate(user, slug);
  }

  @Patch('registrations/:id')
  update(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: StaffRegistrationDto,
  ) {
    return this.registrations.updateAsStaff(user, slug, id, dto);
  }

  @Delete('registrations/:id')
  remove(@CurrentUser() user: User, @Param('slug') slug: string, @Param('id') id: string) {
    return this.registrations.remove(user, slug, id);
  }
}
