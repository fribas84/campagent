import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { Public } from '../common/public.decorator';
import {
  AddAdminDto,
  CatalogItemDto,
  CreateBaseCostDto,
  CreateEventDto,
  UpdateBaseCostDto,
  UpdateCatalogItemDto,
  UpdateEventDto,
} from './dto';
import { EventsService } from './events.service';

@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateEventDto) {
    return this.events.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: User) {
    return this.events.listMine(user);
  }

  @Public()
  @Get(':slug/public')
  getPublic(@Param('slug') slug: string) {
    return this.events.getPublic(slug);
  }

  @Get(':slug/admins')
  admins(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.events.listAdmins(user, slug);
  }

  @Post(':slug/admins')
  addAdmin(@CurrentUser() user: User, @Param('slug') slug: string, @Body() dto: AddAdminDto) {
    return this.events.addAdmin(user, slug, dto);
  }

  @Delete(':slug/admins/:membershipId')
  removeAdmin(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Param('membershipId') membershipId: string,
  ) {
    return this.events.removeAdmin(user, slug, membershipId);
  }

  @Post(':slug/base-costs')
  addBaseCost(@CurrentUser() user: User, @Param('slug') slug: string, @Body() dto: CreateBaseCostDto) {
    return this.events.addBaseCost(user, slug, dto);
  }

  @Patch(':slug/base-costs/:id')
  updateBaseCost(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: UpdateBaseCostDto,
  ) {
    return this.events.updateBaseCost(user, slug, id, dto);
  }

  @Delete(':slug/base-costs/:id')
  deleteBaseCost(@CurrentUser() user: User, @Param('slug') slug: string, @Param('id') id: string) {
    return this.events.deleteBaseCost(user, slug, id);
  }

  @Post(':slug/purchase-items')
  addPurchaseItem(@CurrentUser() user: User, @Param('slug') slug: string, @Body() dto: CatalogItemDto) {
    return this.events.addPurchaseItem(user, slug, dto);
  }

  @Patch(':slug/purchase-items/:id')
  updatePurchaseItem(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.events.updatePurchaseItem(user, slug, id, dto);
  }

  @Delete(':slug/purchase-items/:id')
  deletePurchaseItem(@CurrentUser() user: User, @Param('slug') slug: string, @Param('id') id: string) {
    return this.events.deletePurchaseItem(user, slug, id);
  }

  @Post(':slug/activities')
  addActivity(@CurrentUser() user: User, @Param('slug') slug: string, @Body() dto: CatalogItemDto) {
    return this.events.addActivity(user, slug, dto);
  }

  @Patch(':slug/activities/:id')
  updateActivity(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.events.updateActivity(user, slug, id, dto);
  }

  @Delete(':slug/activities/:id')
  deleteActivity(@CurrentUser() user: User, @Param('slug') slug: string, @Param('id') id: string) {
    return this.events.deleteActivity(user, slug, id);
  }

  @Post(':slug/close')
  @HttpCode(200)
  close(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.events.close(user, slug);
  }

  @Post(':slug/reopen')
  @HttpCode(200)
  reopen(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.events.reopen(user, slug);
  }

  @Get(':slug')
  get(@CurrentUser() user: User, @Param('slug') slug: string) {
    return this.events.getBySlug(user, slug);
  }

  @Patch(':slug')
  update(@CurrentUser() user: User, @Param('slug') slug: string, @Body() dto: UpdateEventDto) {
    return this.events.update(user, slug, dto);
  }
}
