export type Role = 'OWNER' | 'ADMIN' | 'PARTICIPANT' | 'VISITOR';
export type RegistrationStatus = 'ACTIVE' | 'DROPPED';
export type EventStatus = 'OPEN' | 'CLOSED';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  imageUrl: string | null;
}

export interface PublicEvent {
  slug: string;
  name: string;
  description: string;
  placeName: string;
  address: string;
  mapUrl: string | null;
  startsOn: string;
  endsOn: string;
  status: EventStatus;
}

export interface EventDetail {
  id: string;
  slug: string;
  name: string;
  description: string;
  placeName: string;
  address: string;
  mapUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  startsOn: string;
  endsOn: string;
  status: EventStatus;
  owner: { id: string; name: string };
  baseCosts: Array<{
    id: string;
    label: string;
    amountCents: number;
    paidBy: { id: string; name: string } | null;
  }>;
  purchaseItems: Array<{ id: string; name: string; notes: string }>;
  activities: Array<{ id: string; name: string; description: string }>;
  viewer: {
    role: Role;
    registration: { id: string; status: RegistrationStatus } | null;
  };
  summary: { activeFamilies: number; droppedFamilies: number; children: number };
}

export interface EventListItem {
  id: string;
  slug: string;
  name: string;
  placeName: string;
  startsOn: string;
  endsOn: string;
  status: EventStatus;
  owner: { id: string; name: string };
  role: Role;
  registrationStatus: RegistrationStatus | null;
}

export interface Registration {
  id: string;
  userId: string;
  parentName: string;
  email: string;
  loginEmail: string;
  bankAlias: string | null;
  status: RegistrationStatus;
  children: Array<{ id: string; name: string }>;
  purchases: Array<{ id: string; name: string }>;
  activities: Array<{ id: string; name: string }>;
  spentCents: number;
}

export interface RegistrationPayload {
  parentName: string;
  email: string;
  children: string[];
  purchaseItemIds: string[];
  activityIds: string[];
  bankAlias?: string;
  status?: RegistrationStatus;
}

export interface Expense {
  id: string;
  description: string;
  amountCents: number;
  receiptKey: string | null;
  createdAt: string;
  purchaseItem: { id: string; name: string } | null;
  registration: { id: string; parentName: string };
}

export interface SettlementParty {
  id: string;
  userId: string;
  name: string;
  bankAlias: string | null;
  kind: 'family' | 'external';
  sharesCost: boolean;
  paidCents: number;
  shareCents: number;
  balanceCents: number;
}

export interface Transfer {
  fromName: string;
  toName: string;
  toBankAlias: string | null;
  amountCents: number;
}

export interface Settlement {
  scope: 'full' | 'own';
  eventStatus: EventStatus;
  totalCents: number;
  baseCostsCents: number;
  expensesCents: number;
  familyCount: number;
  baseShareCents: number;
  remainderCents: number;
  reconciliation: {
    shareSumCents: number;
    paidSumCents: number;
    balanceSumCents: number;
    transferSumCents: number;
    balanced: boolean;
  };
  parties: SettlementParty[];
  transfers: Transfer[];
}

export interface AdminRow {
  id: string;
  email: string;
  role: 'OWNER' | 'ADMIN';
  user: { id: string; name: string } | null;
}
