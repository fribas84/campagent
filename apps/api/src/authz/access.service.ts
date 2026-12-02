import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Event, EventStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isOwner, isStaff, ViewerRole } from './policy';

@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  async requireEvent(slug: string): Promise<Event> {
    const event = await this.prisma.event.findUnique({ where: { slug } });
    if (!event) throw new NotFoundException('Evento no encontrado');
    return event;
  }

  requireOpen(event: { status: EventStatus }): void {
    if (event.status !== 'OPEN') {
      throw new ForbiddenException('El evento está cerrado. Reabrilo para modificar datos.');
    }
  }

  async roleFor(eventId: string, userId: string): Promise<ViewerRole> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return 'VISITOR';

    const membership = await this.prisma.eventMembership.findFirst({
      where: { eventId, OR: [{ userId }, { email: user.email }] },
    });
    if (membership) return membership.role;

    const registration = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId, userId } },
    });
    if (registration) return 'PARTICIPANT';
    return 'VISITOR';
  }

  async requireStaff(eventId: string, userId: string): Promise<ViewerRole> {
    const role = await this.roleFor(eventId, userId);
    if (!isStaff(role)) {
      throw new ForbiddenException('Solo la organización del evento puede hacer esto');
    }
    return role;
  }

  async requireOwner(eventId: string, userId: string): Promise<ViewerRole> {
    const role = await this.roleFor(eventId, userId);
    if (!isOwner(role)) {
      throw new ForbiddenException('Solo el dueño del evento puede administrar los administradores');
    }
    return role;
  }
}
