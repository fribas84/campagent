import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RegistrationStatus, User } from '@prisma/client';
import { AccessService } from '../authz/access.service';
import { FileStorage } from '../files/file-storage';
import { PrismaService } from '../prisma/prisma.service';
import { RegistrationDto, StaffRegistrationDto } from './dto';

const registrationInclude = {
  user: true,
  children: { orderBy: { sortOrder: 'asc' as const } },
  purchaseCommitments: { include: { purchaseItem: true } },
  activityCommitments: { include: { activity: true } },
  expenses: true,
} satisfies Prisma.RegistrationInclude;

type RegistrationGraph = Prisma.RegistrationGetPayload<{ include: typeof registrationInclude }>;

@Injectable()
export class RegistrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly storage: FileStorage,
  ) {}

  async list(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    const rows = await this.prisma.registration.findMany({
      where: { eventId: event.id },
      include: registrationInclude,
      orderBy: { parentName: 'asc' },
    });
    return rows.map(presentRegistration);
  }

  async mine(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    const row = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId: event.id, userId: user.id } },
      include: registrationInclude,
    });
    return { registration: row ? presentRegistration(row) : null };
  }

  async upsertMine(user: User, slug: string, dto: RegistrationDto) {
    const event = await this.access.requireEvent(slug);
    this.access.requireOpen(event);
    const normalized = this.normalize(dto);
    await this.assertCatalog(event.id, normalized.purchaseItemIds, normalized.activityIds);

    const existing = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId: event.id, userId: user.id } },
    });

    const saved = await this.prisma.$transaction(async (tx) => {
      const registration = existing
        ? await tx.registration.update({
            where: { id: existing.id },
            data: {
              parentName: normalized.parentName,
              email: normalized.email,
              bankAlias: normalized.bankAlias,
            },
          })
        : await tx.registration.create({
            data: {
              eventId: event.id,
              userId: user.id,
              parentName: normalized.parentName,
              email: normalized.email,
              bankAlias: normalized.bankAlias,
            },
          });
      await this.replaceRoster(tx, registration.id, normalized);
      return registration.id;
    });

    return this.loadOne(saved);
  }

  async dropout(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    this.access.requireOpen(event);
    const registration = await this.own(event.id, user.id);
    const updated = await this.prisma.registration.update({
      where: { id: registration.id },
      data: { status: 'DROPPED' },
    });
    return this.loadOne(updated.id);
  }

  async reactivate(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    this.access.requireOpen(event);
    const registration = await this.own(event.id, user.id);
    const updated = await this.prisma.registration.update({
      where: { id: registration.id },
      data: { status: 'ACTIVE' },
    });
    return this.loadOne(updated.id);
  }

  async updateAsStaff(user: User, slug: string, id: string, dto: StaffRegistrationDto) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    this.access.requireOpen(event);
    const current = await this.prisma.registration.findFirst({ where: { id, eventId: event.id } });
    if (!current) throw new NotFoundException('Familia no encontrada');
    const normalized = this.normalize(dto);
    await this.assertCatalog(event.id, normalized.purchaseItemIds, normalized.activityIds);

    await this.prisma.$transaction(async (tx) => {
      await tx.registration.update({
        where: { id },
        data: {
          parentName: normalized.parentName,
          email: normalized.email,
          bankAlias: normalized.bankAlias,
          status: dto.status ?? current.status,
        },
      });
      await this.replaceRoster(tx, id, normalized);
    });
    return this.loadOne(id);
  }

  async remove(user: User, slug: string, id: string) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    this.access.requireOpen(event);
    const current = await this.prisma.registration.findFirst({
      where: { id, eventId: event.id },
      include: { expenses: true },
    });
    if (!current) throw new NotFoundException('Familia no encontrada');
    const keys = current.expenses.map((expense) => expense.receiptKey).filter((key): key is string => Boolean(key));
    await this.prisma.registration.delete({ where: { id } });
    await Promise.all(keys.map((key) => this.storage.delete(key)));
    return { ok: true };
  }

  private async own(eventId: string, userId: string) {
    const registration = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId, userId } },
    });
    if (!registration) throw new NotFoundException('Todavía no estás inscripto');
    return registration;
  }

  private async loadOne(id: string) {
    const row = await this.prisma.registration.findUnique({ where: { id }, include: registrationInclude });
    if (!row) throw new NotFoundException('Familia no encontrada');
    return presentRegistration(row);
  }

  private normalize(dto: RegistrationDto) {
    const children = dto.children.map((name) => name.trim()).filter(Boolean);
    if (!children.length) throw new BadRequestException('Agregá al menos un hijo');
    if (children.some((name) => name.length > 80)) {
      throw new BadRequestException('Hay un nombre de hijo demasiado largo');
    }
    const purchaseItemIds = [...new Set(dto.purchaseItemIds)];
    const activityIds = [...new Set(dto.activityIds)];
    const bankAlias = dto.bankAlias?.trim() ? dto.bankAlias.trim() : null;
    if (purchaseItemIds.length && (!bankAlias || bankAlias.length < 4)) {
      throw new BadRequestException('Si te encargás de compras, cargá un alias o CBU (mínimo 4 caracteres)');
    }
    return {
      parentName: dto.parentName,
      email: dto.email,
      children,
      purchaseItemIds,
      activityIds,
      bankAlias,
    };
  }

  private async assertCatalog(eventId: string, purchaseItemIds: string[], activityIds: string[]) {
    if (purchaseItemIds.length) {
      const found = await this.prisma.purchaseItem.count({
        where: { eventId, id: { in: purchaseItemIds } },
      });
      if (found !== purchaseItemIds.length) {
        throw new BadRequestException('Hay un ítem de compra que no es de este evento');
      }
    }
    if (activityIds.length) {
      const found = await this.prisma.activity.count({
        where: { eventId, id: { in: activityIds } },
      });
      if (found !== activityIds.length) {
        throw new BadRequestException('Hay una actividad que no es de este evento');
      }
    }
  }

  private async replaceRoster(
    tx: Prisma.TransactionClient,
    registrationId: string,
    data: { children: string[]; purchaseItemIds: string[]; activityIds: string[] },
  ) {
    await tx.child.deleteMany({ where: { registrationId } });
    await tx.purchaseCommitment.deleteMany({ where: { registrationId } });
    await tx.activityCommitment.deleteMany({ where: { registrationId } });
    if (data.children.length) {
      await tx.child.createMany({
        data: data.children.map((name, index) => ({ registrationId, name, sortOrder: index })),
      });
    }
    if (data.purchaseItemIds.length) {
      await tx.purchaseCommitment.createMany({
        data: data.purchaseItemIds.map((purchaseItemId) => ({ registrationId, purchaseItemId })),
      });
    }
    if (data.activityIds.length) {
      await tx.activityCommitment.createMany({
        data: data.activityIds.map((activityId) => ({ registrationId, activityId })),
      });
    }
  }
}

export function presentRegistration(row: RegistrationGraph) {
  return {
    id: row.id,
    userId: row.userId,
    parentName: row.parentName,
    email: row.email,
    loginEmail: row.user.email,
    bankAlias: row.bankAlias,
    status: row.status as RegistrationStatus,
    children: row.children.map((child) => ({ id: child.id, name: child.name })),
    purchases: row.purchaseCommitments.map((item) => ({
      id: item.purchaseItem.id,
      name: item.purchaseItem.name,
    })),
    activities: row.activityCommitments.map((item) => ({
      id: item.activity.id,
      name: item.activity.name,
    })),
    spentCents: row.expenses.reduce((sum, expense) => sum + expense.amountCents, 0),
  };
}
