import { Injectable, NotFoundException } from '@nestjs/common';
import { User } from '@prisma/client';
import { AccessService } from '../authz/access.service';
import { isStaff } from '../authz/policy';
import { PrismaService } from '../prisma/prisma.service';
import { PayerProfile, Settlement, settlementFromCamp } from './settlement.math';

@Injectable()
export class SettlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async compute(eventId: string): Promise<Settlement> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        owner: true,
        baseCosts: true,
        expenses: { include: { registration: true } },
        registrations: { include: { children: true } },
        memberships: { include: { user: true } },
      },
    });
    if (!event) throw new NotFoundException('Evento no encontrado');

    const profiles: PayerProfile[] = [];
    const seen = new Set<string>();
    const push = (userId: string, name: string, bankAlias: string | null) => {
      if (seen.has(userId)) return;
      seen.add(userId);
      profiles.push({ userId, name, bankAlias });
    };

    for (const registration of event.registrations) {
      push(registration.userId, registration.parentName, registration.bankAlias);
    }
    for (const membership of event.memberships) {
      if (membership.user) push(membership.user.id, membership.user.name, null);
    }
    const ownerRegistration = event.registrations.find((row) => row.userId === event.ownerId);
    push(event.owner.id, event.owner.name, ownerRegistration?.bankAlias ?? null);

    for (const cost of event.baseCosts) {
      if (!cost.paidByUserId || seen.has(cost.paidByUserId)) continue;
      const payer = await this.prisma.user.findUnique({ where: { id: cost.paidByUserId } });
      if (payer) push(payer.id, payer.name, null);
    }

    return settlementFromCamp({
      owner: {
        userId: event.ownerId,
        name: event.owner.name,
        bankAlias: ownerRegistration?.bankAlias ?? null,
      },
      profiles,
      baseCosts: event.baseCosts.map((cost) => ({
        amountCents: cost.amountCents,
        paidByUserId: cost.paidByUserId,
      })),
      expenses: event.expenses.map((expense) => ({
        amountCents: expense.amountCents,
        payerUserId: expense.registration.userId,
      })),
      families: event.registrations.map((registration) => ({
        id: registration.id,
        userId: registration.userId,
        name: registration.parentName,
        bankAlias: registration.bankAlias,
        status: registration.status,
        childCount: registration.children.length,
      })),
    });
  }

  async view(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    const role = await this.access.roleFor(event.id, user.id);
    const settlement = await this.compute(event.id);
    const base = {
      eventStatus: event.status,
      totalCents: settlement.totalCents,
      baseCostsCents: settlement.baseCostsCents,
      expensesCents: settlement.expensesCents,
      familyCount: settlement.familyCount,
      baseShareCents: settlement.baseShareCents,
      remainderCents: settlement.remainderCents,
      reconciliation: settlement.reconciliation,
    };

    if (isStaff(role)) {
      return { scope: 'full' as const, ...base, parties: settlement.parties, transfers: settlement.transfers };
    }

    const mine = settlement.parties.filter((party) => party.userId === user.id);
    const ids = new Set(mine.map((party) => party.id));
    const transfers = settlement.transfers.filter(
      (transfer) => ids.has(transfer.fromId) || ids.has(transfer.toId),
    );
    return { scope: 'own' as const, ...base, parties: mine, transfers };
  }
}
