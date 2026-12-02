/**
 * Liquidación estilo Splitwise.
 *
 * Una familia = una inscripción (un adulto + cualquier cantidad de hijos).
 * Cada familia ACTIVE paga la misma cuota, sin importar cuántos hijos trae.
 * Las familias DROPPED no entran al reparto. Si igual pagaron algo (un gasto
 * o un costo base), se les reintegra: cuota 0, saldo a favor.
 *
 * Los costos base sin pagador se atribuyen al dueño del evento: se asume que
 * los puso de su bolsillo y hay que devolvérselos. Si el pagador no está
 * inscripto como familia activa, entra como acreedor puro (cuota 0).
 *
 * Los centavos que sobran de `total % familias` se reparten de a 1, en orden
 * de id de inscripción, para que la suma de cuotas sea exactamente el total.
 *
 * Las transferencias salen de un emparejamiento greedy (mayor deudor con
 * mayor acreedor). No es el mínimo absoluto, pero cierra en cero y queda en
 * a lo sumo n - 1 movimientos cuando los saldos suman cero.
 */

export interface PayerProfile {
  userId: string;
  name: string;
  bankAlias: string | null;
}

export interface BaseCostInput {
  amountCents: number;
  /** null = lo pagó el dueño */
  paidByUserId: string | null;
}

export interface ExpenseInput {
  amountCents: number;
  payerUserId: string;
}

export interface FamilyInput {
  id: string;
  userId: string;
  name: string;
  bankAlias: string | null;
  status: 'ACTIVE' | 'DROPPED';
  /** No entra en la cuenta. Una familia es una cuota, tenga 1 hijo o 5. */
  childCount: number;
}

export interface CampSettlementInput {
  owner: PayerProfile;
  baseCosts: BaseCostInput[];
  expenses: ExpenseInput[];
  families: FamilyInput[];
  profiles: PayerProfile[];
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
  /** paid - share. Positivo: le deben. Negativo: debe. */
  balanceCents: number;
}

export interface SettlementTransfer {
  fromId: string;
  fromUserId: string;
  fromName: string;
  toId: string;
  toUserId: string;
  toName: string;
  toBankAlias: string | null;
  amountCents: number;
}

export interface SettlementReconciliation {
  shareSumCents: number;
  paidSumCents: number;
  balanceSumCents: number;
  transferSumCents: number;
  /** Cuotas suman el total, saldos suman 0 y las transferencias cubren el crédito. */
  balanced: boolean;
}

export interface Settlement {
  totalCents: number;
  baseCostsCents: number;
  expensesCents: number;
  familyCount: number;
  baseShareCents: number;
  remainderCents: number;
  parties: SettlementParty[];
  transfers: SettlementTransfer[];
  reconciliation: SettlementReconciliation;
}

function assertCents(value: number, label: string): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${label} tiene que ser un entero de centavos`);
  }
  if (value < 0) {
    throw new Error(`${label} no puede ser negativo`);
  }
}

export function minimizeTransfers(parties: SettlementParty[]): SettlementTransfer[] {
  const debtors = parties
    .filter((party) => party.balanceCents < 0)
    .map((party) => ({ party, remaining: -party.balanceCents }))
    .sort((a, b) => b.remaining - a.remaining || a.party.id.localeCompare(b.party.id));

  const creditors = parties
    .filter((party) => party.balanceCents > 0)
    .map((party) => ({ party, remaining: party.balanceCents }))
    .sort((a, b) => b.remaining - a.remaining || a.party.id.localeCompare(b.party.id));

  const transfers: SettlementTransfer[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amountCents = Math.min(debtor.remaining, creditor.remaining);
    if (amountCents > 0) {
      transfers.push({
        fromId: debtor.party.id,
        fromUserId: debtor.party.userId,
        fromName: debtor.party.name,
        toId: creditor.party.id,
        toUserId: creditor.party.userId,
        toName: creditor.party.name,
        toBankAlias: creditor.party.bankAlias,
        amountCents,
      });
    }
    debtor.remaining -= amountCents;
    creditor.remaining -= amountCents;
    if (debtor.remaining === 0) debtorIndex += 1;
    if (creditor.remaining === 0) creditorIndex += 1;
  }

  return transfers;
}

export function settlementFromCamp(input: CampSettlementInput): Settlement {
  const profiles = new Map<string, PayerProfile>();
  for (const profile of input.profiles) profiles.set(profile.userId, profile);
  profiles.set(input.owner.userId, input.owner);

  const familyByUser = new Map<string, FamilyInput>();
  for (const family of input.families) {
    if (family.childCount < 0 || !Number.isInteger(family.childCount)) {
      throw new Error('childCount inválido');
    }
    if (familyByUser.has(family.userId)) {
      throw new Error('Hay más de una familia para el mismo usuario');
    }
    familyByUser.set(family.userId, family);
  }

  let baseCostsCents = 0;
  let expensesCents = 0;
  const paidByUser = new Map<string, number>();

  const addPaid = (userId: string, amountCents: number) => {
    paidByUser.set(userId, (paidByUser.get(userId) ?? 0) + amountCents);
  };

  for (const cost of input.baseCosts) {
    assertCents(cost.amountCents, 'Costo base');
    baseCostsCents += cost.amountCents;
    addPaid(cost.paidByUserId ?? input.owner.userId, cost.amountCents);
  }

  for (const expense of input.expenses) {
    assertCents(expense.amountCents, 'Gasto');
    expensesCents += expense.amountCents;
    addPaid(expense.payerUserId, expense.amountCents);
  }

  const totalCents = baseCostsCents + expensesCents;

  const activeFamilies = input.families
    .filter((family) => family.status === 'ACTIVE')
    .sort((a, b) => a.id.localeCompare(b.id));

  const familyCount = activeFamilies.length;
  const baseShareCents = familyCount === 0 ? 0 : Math.floor(totalCents / familyCount);
  const remainderCents = familyCount === 0 ? 0 : totalCents - baseShareCents * familyCount;

  const extraCent = new Map<string, number>();
  activeFamilies.forEach((family, index) => {
    extraCent.set(family.id, index < remainderCents ? 1 : 0);
  });

  const partyUsers = new Set<string>(activeFamilies.map((family) => family.userId));
  for (const userId of paidByUser.keys()) partyUsers.add(userId);

  const parties: SettlementParty[] = [];

  for (const userId of partyUsers) {
    const paidCents = paidByUser.get(userId) ?? 0;
    const family = familyByUser.get(userId);
    const profile = profiles.get(userId);
    const active = family?.status === 'ACTIVE';

    if (!active && paidCents === 0) continue;

    const shareCents =
      family && family.status === 'ACTIVE' ? baseShareCents + (extraCent.get(family.id) ?? 0) : 0;
    const name = family?.name ?? profile?.name ?? 'Sin nombre';
    const bankAlias = family?.bankAlias ?? profile?.bankAlias ?? null;

    parties.push({
      id: family ? `reg:${family.id}` : `user:${userId}`,
      userId,
      name,
      bankAlias,
      kind: family ? 'family' : 'external',
      sharesCost: active,
      paidCents,
      shareCents,
      balanceCents: paidCents - shareCents,
    });
  }

  parties.sort((a, b) => a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id));

  const transfers = minimizeTransfers(parties);
  const shareSumCents = parties.reduce((sum, party) => sum + party.shareCents, 0);
  const paidSumCents = parties.reduce((sum, party) => sum + party.paidCents, 0);
  const balanceSumCents = parties.reduce((sum, party) => sum + party.balanceCents, 0);
  const transferSumCents = transfers.reduce((sum, transfer) => sum + transfer.amountCents, 0);
  const creditCents = parties.reduce(
    (sum, party) => sum + Math.max(party.balanceCents, 0),
    0,
  );

  return {
    totalCents,
    baseCostsCents,
    expensesCents,
    familyCount,
    baseShareCents,
    remainderCents,
    parties,
    transfers,
    reconciliation: {
      shareSumCents,
      paidSumCents,
      balanceSumCents,
      transferSumCents,
      balanced:
        shareSumCents === totalCents &&
        paidSumCents === totalCents &&
        balanceSumCents === 0 &&
        transferSumCents === creditCents,
    },
  };
}
