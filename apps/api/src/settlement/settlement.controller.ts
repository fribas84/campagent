import { Controller, Get, Param } from '@nestjs/common';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { SettlementService } from './settlement.service';

@Controller('events/:slug/settlement')
export class SettlementController {
  constructor(private readonly settlement: SettlementService) {}

  @Get()
  view(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.settlement.view(user, slug);
  }
}
