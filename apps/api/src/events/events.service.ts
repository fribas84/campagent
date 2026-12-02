import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Event, Prisma, User } from '@prisma/client';
import { AccessService } from '../authz/access.service';
import { ViewerRole } from '../authz/policy';
import { assertDateRange, parseDateOnly } from '../common/dates';
import { PrismaService } from '../prisma/prisma.service';
import {
  AddAdminDto,
  CatalogItemDto,
  CreateBaseCostDto,
  CreateEventDto,
  UpdateBaseCostDto,
  UpdateCatalogItemDto,
  UpdateEventDto,
} from './dto';
import {
  presentActivity,
  presentBaseCost,
  presentEvent,
  presentPublicEvent,
  presentPurchaseItem,
  presentViewer,
} from './presenters';
import { slugifyName } from './slug';

const eventInclude = {
  owner: true,
  baseCosts: { include: { paidBy: true }, orderBy: { sortOrder: 'asc' as const } },
  purchaseItems: { orderBy: { sortOrder: 'asc' as const } },
  activities: { orderBy: { sortOrder: 'asc' as const } },
} satisfies Prisma.EventInclude;

type EventGraph = Prisma.EventGetPayload<{ include: typeof eventInclude }>;

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: User, dto: CreateEventDto) {
    const startsOn = parseDateOnly(dto.startsOn);
    const endsOn = parseDateOnly(dto.endsOn);
    assertDateRange(startsOn, endsOn);

    const adminEmails = [...new Set((dto.adminEmails ?? []).map((email) => email.toLowerCase()))].filter(
      (email) => email !== user.email,
    );

    const event = await this.prisma.$transaction(async (tx) => {
      const slug = await this.uniqueSlug(tx, dto.name);
      const created = await tx.event.create({
        data: {
          slug,
          name: dto.name,
          description: dto.description ?? '',
          placeName: dto.placeName,
          address: dto.address,
          mapUrl: dto.mapUrl ?? null,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          startsOn,
          endsOn,
          ownerId: user.id,
        },
      });
      await tx.eventMembership.create({
        data: { eventId: created.id, email: user.email, userId: user.id, role: 'OWNER' },
      });
      const baseCosts = dto.baseCosts ?? [];
      if (baseCosts.length) {
        await tx.baseCost.createMany({
          data: baseCosts.map((cost, index) => ({
            eventId: created.id,
            label: cost.label,
            amountCents: cost.amountCents,
            sortOrder: index,
            paidByUserId: user.id,
          })),
        });
      }
      for (const email of adminEmails) {
        const existing = await tx.user.findUnique({ where: { email } });
        await tx.eventMembership.create({
          data: { eventId: created.id, email, userId: existing?.id ?? null, role: 'ADMIN' },
        });
      }
      return created;
    });

    return this.getBySlug(user, event.slug);
  }

  async listMine(user: User) {
    const events = await this.prisma.event.findMany({
      where: {
        OR: [
          { memberships: { some: { OR: [{ userId: user.id }, { email: user.email }] } } },
          { registrations: { some: { userId: user.id } } },
        ],
      },
      include: {
        owner: true,
        memberships: { where: { OR: [{ userId: user.id }, { email: user.email }] } },
        registrations: { where: { userId: user.id } },
      },
      orderBy: [{ startsOn: 'desc' }, { name: 'asc' }],
    });

    return events.map((event) => {
      const membership = event.memberships[0];
      const registration = event.registrations[0];
      const role: ViewerRole = membership
        ? membership.role
        : registration
          ? 'PARTICIPANT'
          : 'VISITOR';
      return {
        ...presentEvent(event, event.owner),
        role,
        registrationStatus: registration?.status ?? null,
      };
    });
  }

  async getPublic(slug: string) {
    const event = await this.access.requireEvent(slug);
    return presentPublicEvent(event);
  }

  async getBySlug(user: User, slug: string) {
    const event = await this.loadGraph(slug);
    const role = await this.access.roleFor(event.id, user.id);
    const registration = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId: event.id, userId: user.id } },
      select: { id: true, status: true },
    });
    const [activeFamilies, droppedFamilies, children] = await Promise.all([
      this.prisma.registration.count({ where: { eventId: event.id, status: 'ACTIVE' } }),
      this.prisma.registration.count({ where: { eventId: event.id, status: 'DROPPED' } }),
      this.prisma.child.count({ where: { registration: { eventId: event.id, status: 'ACTIVE' } } }),
    ]);

    return {
      ...presentEvent(event, event.owner),
      baseCosts: event.baseCosts.map(presentBaseCost),
      purchaseItems: event.purchaseItems.map(presentPurchaseItem),
      activities: event.activities.map(presentActivity),
      viewer: presentViewer(role, registration),
      summary: { activeFamilies, droppedFamilies, children },
    };
  }

  async update(user: User, slug: string, dto: UpdateEventDto) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    this.access.requireOpen(event);

    const startsOn = dto.startsOn ? parseDateOnly(dto.startsOn) : event.startsOn;
    const endsOn = dto.endsOn ? parseDateOnly(dto.endsOn) : event.endsOn;
    assertDateRange(startsOn, endsOn);

    await this.prisma.event.update({
      where: { id: event.id },
      data: {
        name: dto.name,
        description: dto.description,
        placeName: dto.placeName,
        address: dto.address,
        mapUrl: dto.mapUrl,
        latitude: dto.latitude,
        longitude: dto.longitude,
        startsOn,
        endsOn,
      },
    });
    return this.getBySlug(user, slug);
  }

  async close(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    await this.prisma.event.update({ where: { id: event.id }, data: { status: 'CLOSED' } });
    return this.getBySlug(user, slug);
  }

  async reopen(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    await this.prisma.event.update({ where: { id: event.id }, data: { status: 'OPEN' } });
    return this.getBySlug(user, slug);
  }

  async listAdmins(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    const rows = await this.prisma.eventMembership.findMany({
      where: { eventId: event.id },
      include: { user: true },
      orderBy: [{ role: 'asc' }, { email: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      user: row.user ? { id: row.user.id, name: row.user.name } : null,
    }));
  }

  async addAdmin(user: User, slug: string, dto: AddAdminDto) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireOwner(event.id, user.id);
    const owner = await this.prisma.user.findUnique({ where: { id: event.ownerId } });
    if (owner && dto.email === owner.email) {
      throw new ConflictException('El dueño ya está en el evento');
    }
    const existing = await this.prisma.eventMembership.findUnique({
      where: { eventId_email: { eventId: event.id, email: dto.email } },
    });
    if (existing) throw new ConflictException('Esa persona ya es admin');
    const account = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const created = await this.prisma.eventMembership.create({
      data: {
        eventId: event.id,
        email: dto.email,
        userId: account?.id ?? null,
        role: 'ADMIN',
      },
      include: { user: true },
    });
    return {
      id: created.id,
      email: created.email,
      role: created.role,
      user: created.user ? { id: created.user.id, name: created.user.name } : null,
    };
  }

  async removeAdmin(user: User, slug: string, membershipId: string) {
    const event = await this.access.requireEvent(slug);
    await this.access.requireOwner(event.id, user.id);
    const membership = await this.prisma.eventMembership.findFirst({
      where: { id: membershipId, eventId: event.id },
    });
    if (!membership) throw new NotFoundException('Admin no encontrado');
    if (membership.role === 'OWNER') {
      throw new ConflictException('El dueño no se puede sacar');
    }
    await this.prisma.eventMembership.delete({ where: { id: membership.id } });
    return { ok: true };
  }

  async addBaseCost(user: User, slug: string, dto: CreateBaseCostDto) {
    const event = await this.mutableStaffEvent(user, slug);
    const paidByUserId = await this.resolvePayer(event, dto.paidByUserId ?? user.id);
    const last = await this.prisma.baseCost.aggregate({
      where: { eventId: event.id },
      _max: { sortOrder: true },
    });
    const created = await this.prisma.baseCost.create({
      data: {
        eventId: event.id,
        label: dto.label,
        amountCents: dto.amountCents,
        paidByUserId,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
      include: { paidBy: true },
    });
    return presentBaseCost(created);
  }

  async updateBaseCost(user: User, slug: string, id: string, dto: UpdateBaseCostDto) {
    const event = await this.mutableStaffEvent(user, slug);
    const current = await this.prisma.baseCost.findFirst({ where: { id, eventId: event.id } });
    if (!current) throw new NotFoundException('Costo base no encontrado');
    const paidByUserId =
      dto.paidByUserId === undefined ? undefined : await this.resolvePayer(event, dto.paidByUserId);
    const updated = await this.prisma.baseCost.update({
      where: { id },
      data: {
        label: dto.label,
        amountCents: dto.amountCents,
        paidByUserId,
      },
      include: { paidBy: true },
    });
    return presentBaseCost(updated);
  }

  async deleteBaseCost(user: User, slug: string, id: string) {
    const event = await this.mutableStaffEvent(user, slug);
    const current = await this.prisma.baseCost.findFirst({ where: { id, eventId: event.id } });
    if (!current) throw new NotFoundException('Costo base no encontrado');
    await this.prisma.baseCost.delete({ where: { id } });
    return { ok: true };
  }

  async addPurchaseItem(user: User, slug: string, dto: CatalogItemDto) {
    const event = await this.mutableStaffEvent(user, slug);
    const last = await this.prisma.purchaseItem.aggregate({
      where: { eventId: event.id },
      _max: { sortOrder: true },
    });
    const created = await this.prisma.purchaseItem.create({
      data: {
        eventId: event.id,
        name: dto.name,
        notes: dto.notes ?? '',
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    return presentPurchaseItem(created);
  }

  async updatePurchaseItem(user: User, slug: string, id: string, dto: UpdateCatalogItemDto) {
    const event = await this.mutableStaffEvent(user, slug);
    const current = await this.prisma.purchaseItem.findFirst({ where: { id, eventId: event.id } });
    if (!current) throw new NotFoundException('Ítem no encontrado');
    const updated = await this.prisma.purchaseItem.update({
      where: { id },
      data: { name: dto.name, notes: dto.notes },
    });
    return presentPurchaseItem(updated);
  }

  async deletePurchaseItem(user: User, slug: string, id: string) {
    const event = await this.mutableStaffEvent(user, slug);
    const current = await this.prisma.purchaseItem.findFirst({ where: { id, eventId: event.id } });
    if (!current) throw new NotFoundException('Ítem no encontrado');
    await this.prisma.purchaseItem.delete({ where: { id } });
    return { ok: true };
  }

  async addActivity(user: User, slug: string, dto: CatalogItemDto) {
    const event = await this.mutableStaffEvent(user, slug);
    const last = await this.prisma.activity.aggregate({
      where: { eventId: event.id },
      _max: { sortOrder: true },
    });
    const created = await this.prisma.activity.create({
      data: {
        eventId: event.id,
        name: dto.name,
        description: dto.description ?? dto.notes ?? '',
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    return presentActivity(created);
  }

  async updateActivity(user: User, slug: string, id: string, dto: UpdateCatalogItemDto) {
    const event = await this.mutableStaffEvent(user, slug);
    const current = await this.prisma.activity.findFirst({ where: { id, eventId: event.id } });
    if (!current) throw new NotFoundException('Actividad no encontrada');
    const updated = await this.prisma.activity.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description ?? dto.notes,
      },
    });
    return presentActivity(updated);
  }

  async deleteActivity(user: User, slug: string, id: string) {
    const event = await this.mutableStaffEvent(user, slug);
    const current = await this.prisma.activity.findFirst({ where: { id, eventId: event.id } });
    if (!current) throw new NotFoundException('Actividad no encontrada');
    await this.prisma.activity.delete({ where: { id } });
    return { ok: true };
  }

  private async mutableStaffEvent(user: User, slug: string): Promise<Event> {
    const event = await this.access.requireEvent(slug);
    await this.access.requireStaff(event.id, user.id);
    this.access.requireOpen(event);
    return event;
  }

  private async loadGraph(slug: string): Promise<EventGraph> {
    const event = await this.prisma.event.findUnique({ where: { slug }, include: eventInclude });
    if (!event) throw new NotFoundException('Evento no encontrado');
    return event;
  }

  private async uniqueSlug(tx: Prisma.TransactionClient, name: string): Promise<string> {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const slug = slugifyName(name);
      const taken = await tx.event.findUnique({ where: { slug } });
      if (!taken) return slug;
    }
    throw new ConflictException('No se pudo generar un link único. Probá de nuevo.');
  }

  /** null deja el costo sin pagador explícito: la liquidación se lo asigna al dueño. */
  private async resolvePayer(event: Event, userId: string | null): Promise<string | null> {
    if (!userId) return null;
    if (userId === event.ownerId) return userId;
    const [membership, registration] = await Promise.all([
      this.prisma.eventMembership.findFirst({ where: { eventId: event.id, userId } }),
      this.prisma.registration.findUnique({ where: { eventId_userId: { eventId: event.id, userId } } }),
    ]);
    if (!membership && !registration) {
      throw new BadRequestException('Quien pagó tiene que ser parte del evento');
    }
    return userId;
  }
}
