import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Expense, Prisma, User } from '@prisma/client';
import { AccessService } from '../authz/access.service';
import { canAddExpense, canTouchFamily, isStaff } from '../authz/policy';
import { FileStorage } from '../files/file-storage';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto, UpdateExpenseDto } from './dto';

const expenseInclude = {
  purchaseItem: true,
  registration: true,
} satisfies Prisma.ExpenseInclude;

type ExpenseGraph = Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>;

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly storage: FileStorage,
  ) {}

  async list(user: User, slug: string) {
    const event = await this.access.requireEvent(slug);
    const role = await this.access.roleFor(event.id, user.id);
    const rows = await this.prisma.expense.findMany({
      where: {
        eventId: event.id,
        ...(isStaff(role) ? {} : { registration: { userId: user.id } }),
      },
      include: expenseInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(presentExpense);
  }

  async create(user: User, slug: string, dto: CreateExpenseDto, file?: Express.Multer.File) {
    const event = await this.access.requireEvent(slug);
    this.access.requireOpen(event);
    const role = await this.access.roleFor(event.id, user.id);
    const registration = await this.resolveRegistration(event.id, user.id, role, dto.registrationId);
    if (!isStaff(role) && !canAddExpense(registration.status)) {
      throw new ForbiddenException('Diste de baja tu inscripción. No podés cargar compras nuevas.');
    }
    await this.assertItem(event.id, dto.purchaseItemId);
    const receiptKey = file ? (await this.storage.save({ bytes: file.buffer, contentType: file.mimetype })).key : null;
    const created = await this.prisma.expense.create({
      data: {
        eventId: event.id,
        registrationId: registration.id,
        purchaseItemId: dto.purchaseItemId ?? null,
        description: dto.description,
        amountCents: dto.amountCents,
        receiptKey,
        createdById: user.id,
      },
      include: expenseInclude,
    });
    return presentExpense(created);
  }

  async update(
    user: User,
    slug: string,
    id: string,
    dto: UpdateExpenseDto,
    file?: Express.Multer.File,
  ) {
    const event = await this.access.requireEvent(slug);
    this.access.requireOpen(event);
    const expense = await this.findInEvent(event.id, id);
    const role = await this.access.roleFor(event.id, user.id);
    this.assertCanTouch(role, expense, user.id);

    let registrationId = expense.registrationId;
    if (dto.registrationId && dto.registrationId !== expense.registrationId) {
      if (!isStaff(role)) throw new ForbiddenException('No podés pasar esta compra a otra familia');
      const next = await this.prisma.registration.findFirst({
        where: { id: dto.registrationId, eventId: event.id },
      });
      if (!next) throw new BadRequestException('Esa familia no está en el evento');
      registrationId = next.id;
    }

    const purchaseItemId =
      dto.purchaseItemId === undefined ? expense.purchaseItemId : dto.purchaseItemId;
    if (purchaseItemId) await this.assertItem(event.id, purchaseItemId);

    let receiptKey = expense.receiptKey;
    if (file) {
      const saved = await this.storage.save({ bytes: file.buffer, contentType: file.mimetype });
      if (expense.receiptKey) await this.storage.delete(expense.receiptKey);
      receiptKey = saved.key;
    }

    const updated = await this.prisma.expense.update({
      where: { id: expense.id },
      data: {
        description: dto.description,
        amountCents: dto.amountCents,
        purchaseItemId,
        registrationId,
        receiptKey,
      },
      include: expenseInclude,
    });
    return presentExpense(updated);
  }

  async remove(user: User, slug: string, id: string) {
    const event = await this.access.requireEvent(slug);
    this.access.requireOpen(event);
    const expense = await this.findInEvent(event.id, id);
    const role = await this.access.roleFor(event.id, user.id);
    this.assertCanTouch(role, expense, user.id);
    await this.prisma.expense.delete({ where: { id: expense.id } });
    if (expense.receiptKey) await this.storage.delete(expense.receiptKey);
    return { ok: true };
  }

  private assertCanTouch(
    role: Awaited<ReturnType<AccessService['roleFor']>>,
    expense: Expense & { registration: { userId: string } },
    actorId: string,
  ) {
    if (!canTouchFamily(role, expense.registration.userId, actorId)) {
      throw new NotFoundException('Compra no encontrada');
    }
  }

  private async resolveRegistration(
    eventId: string,
    actorId: string,
    role: Awaited<ReturnType<AccessService['roleFor']>>,
    registrationId?: string,
  ) {
    if (registrationId) {
      if (!isStaff(role) && registrationId) {
        const own = await this.prisma.registration.findFirst({
          where: { id: registrationId, eventId, userId: actorId },
        });
        if (!own) throw new ForbiddenException('Solo podés cargar tus propias compras');
        return own;
      }
      const registration = await this.prisma.registration.findFirst({
        where: { id: registrationId, eventId },
      });
      if (!registration) throw new BadRequestException('Esa familia no está en el evento');
      return registration;
    }

    const own = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId, userId: actorId } },
    });
    if (!own) {
      throw new BadRequestException(
        isStaff(role)
          ? 'Elegí la familia que hizo la compra'
          : 'Inscribite en el evento antes de cargar una compra',
      );
    }
    return own;
  }

  private async assertItem(eventId: string, purchaseItemId?: string | null) {
    if (!purchaseItemId) return;
    const item = await this.prisma.purchaseItem.findFirst({ where: { id: purchaseItemId, eventId } });
    if (!item) throw new BadRequestException('El ítem de compra no es de este evento');
  }

  private async findInEvent(eventId: string, id: string) {
    const expense = await this.prisma.expense.findFirst({
      where: { id, eventId },
      include: { registration: true },
    });
    if (!expense) throw new NotFoundException('Compra no encontrada');
    return expense;
  }
}

export function presentExpense(expense: ExpenseGraph) {
  return {
    id: expense.id,
    description: expense.description,
    amountCents: expense.amountCents,
    receiptKey: expense.receiptKey,
    createdAt: expense.createdAt.toISOString(),
    purchaseItem: expense.purchaseItem
      ? { id: expense.purchaseItem.id, name: expense.purchaseItem.name }
      : null,
    registration: { id: expense.registration.id, parentName: expense.registration.parentName },
  };
}
