import { Activity, BaseCost, Event, PurchaseItem, User } from '@prisma/client';
import { ViewerRole } from '../authz/policy';
import { toDateOnly } from '../common/dates';

type BaseCostWithPayer = BaseCost & { paidBy: Pick<User, 'id' | 'name'> | null };

export function presentEvent(event: Event, owner: Pick<User, 'id' | 'name'>) {
  return {
    id: event.id,
    slug: event.slug,
    name: event.name,
    description: event.description,
    placeName: event.placeName,
    address: event.address,
    mapUrl: event.mapUrl,
    latitude: event.latitude,
    longitude: event.longitude,
    startsOn: toDateOnly(event.startsOn),
    endsOn: toDateOnly(event.endsOn),
    status: event.status,
    owner: { id: owner.id, name: owner.name },
  };
}

export function presentPublicEvent(event: Event) {
  return {
    slug: event.slug,
    name: event.name,
    description: event.description,
    placeName: event.placeName,
    address: event.address,
    mapUrl: event.mapUrl,
    latitude: event.latitude,
    longitude: event.longitude,
    startsOn: toDateOnly(event.startsOn),
    endsOn: toDateOnly(event.endsOn),
    status: event.status,
  };
}

export function presentBaseCost(cost: BaseCostWithPayer) {
  return {
    id: cost.id,
    label: cost.label,
    amountCents: cost.amountCents,
    paidBy: cost.paidBy ? { id: cost.paidBy.id, name: cost.paidBy.name } : null,
  };
}

export function presentPurchaseItem(item: PurchaseItem) {
  return { id: item.id, name: item.name, notes: item.notes };
}

export function presentActivity(activity: Activity) {
  return { id: activity.id, name: activity.name, description: activity.description };
}

export function presentViewer(
  role: ViewerRole,
  registration: { id: string; status: 'ACTIVE' | 'DROPPED' } | null,
) {
  return { role, registration };
}
