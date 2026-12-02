import { settlementFromCamp, Settlement, SettlementParty } from './settlement.math';
import { FamilyInput, PayerProfile } from './settlement.math';

function profile(userId: string, name: string, bankAlias: string | null = null): PayerProfile {
  return { userId, name, bankAlias };
}

function family(
  partial: Partial<FamilyInput> & Pick<FamilyInput, 'id' | 'userId' | 'name'>,
): FamilyInput {
  return {
    bankAlias: null,
    status: 'ACTIVE',
    childCount: 1,
    ...partial,
  };
}

function party(result: Settlement, name: string): SettlementParty {
  const found = result.parties.find((item) => item.name === name);
  if (!found) throw new Error(`No está ${name}`);
  return found;
}

function nets(result: Settlement): Map<string, number> {
  const net = new Map<string, number>();
  for (const item of result.parties) net.set(item.id, 0);
  for (const transfer of result.transfers) {
    net.set(transfer.fromId, (net.get(transfer.fromId) ?? 0) - transfer.amountCents);
    net.set(transfer.toId, (net.get(transfer.toId) ?? 0) + transfer.amountCents);
  }
  return net;
}

describe('settlementFromCamp', () => {
  const owner = profile('owner', 'Fernando', 'fer.mp');

  it('reparte igual por familia y no mira la cantidad de hijos', () => {
    const result = settlementFromCamp({
      owner,
      profiles: [owner, profile('ana', 'Ana', 'ana.mp')],
      baseCosts: [{ amountCents: 10_000, paidByUserId: null }],
      expenses: [],
      families: [
        family({ id: 'reg-fer', userId: 'owner', name: 'Fernando', bankAlias: 'fer.mp', childCount: 4 }),
        family({ id: 'reg-ana', userId: 'ana', name: 'Ana', bankAlias: 'ana.mp', childCount: 1 }),
      ],
    });

    expect(result.familyCount).toBe(2);
    expect(result.totalCents).toBe(10_000);
    expect(party(result, 'Fernando').shareCents).toBe(5_000);
    expect(party(result, 'Ana').shareCents).toBe(5_000);
    expect(party(result, 'Fernando').balanceCents).toBe(5_000);
    expect(party(result, 'Ana').balanceCents).toBe(-5_000);
    expect(result.transfers).toEqual([
      expect.objectContaining({
        fromName: 'Ana',
        toName: 'Fernando',
        amountCents: 5_000,
        toBankAlias: 'fer.mp',
      }),
    ]);
    expect(result.reconciliation.balanced).toBe(true);
  });

  it('asigna el resto de centavos a las familias de menor id y cierra en cero', () => {
    const result = settlementFromCamp({
      owner,
      profiles: [owner, profile('ana', 'Ana'), profile('martin', 'Martín')],
      baseCosts: [{ amountCents: 100, paidByUserId: 'owner' }],
      expenses: [],
      families: [
        family({ id: 'c', userId: 'martin', name: 'Martín' }),
        family({ id: 'a', userId: 'owner', name: 'Fernando', bankAlias: 'fer.mp' }),
        family({ id: 'b', userId: 'ana', name: 'Ana' }),
      ],
    });

    expect(result.baseShareCents).toBe(33);
    expect(result.remainderCents).toBe(1);
    expect(party(result, 'Fernando').shareCents).toBe(34);
    expect(party(result, 'Ana').shareCents).toBe(33);
    expect(party(result, 'Martín').shareCents).toBe(33);
    expect(result.parties.reduce((sum, item) => sum + item.shareCents, 0)).toBe(100);
    expect(result.reconciliation.balanceSumCents).toBe(0);
    expect(result.reconciliation.balanced).toBe(true);

    const net = nets(result);
    for (const item of result.parties) {
      expect(net.get(item.id)).toBe(item.balanceCents);
    }
  });

  it('deja afuera a la familia en baja, pero le reintegra lo que ya pagó', () => {
    const result = settlementFromCamp({
      owner,
      profiles: [owner, profile('ana', 'Ana'), profile('pedro', 'Pedro', 'pedro.mp')],
      baseCosts: [{ amountCents: 7_000, paidByUserId: 'owner' }],
      expenses: [{ amountCents: 3_000, payerUserId: 'pedro' }],
      families: [
        family({ id: 'fer', userId: 'owner', name: 'Fernando', bankAlias: 'fer.mp' }),
        family({ id: 'ana', userId: 'ana', name: 'Ana' }),
        family({
          id: 'pedro',
          userId: 'pedro',
          name: 'Pedro',
          bankAlias: 'pedro.mp',
          status: 'DROPPED',
          childCount: 2,
        }),
      ],
    });

    expect(result.familyCount).toBe(2);
    expect(result.totalCents).toBe(10_000);
    expect(result.parties.find((item) => item.name === 'Pedro')?.shareCents).toBe(0);
    expect(party(result, 'Pedro').balanceCents).toBe(3_000);
    expect(party(result, 'Fernando').shareCents).toBe(5_000);
    expect(party(result, 'Ana').shareCents).toBe(5_000);
    expect(party(result, 'Fernando').paidCents).toBe(7_000);
    expect(result.reconciliation.balanced).toBe(true);

    const pedroInbound = result.transfers.filter((transfer) => transfer.toName === 'Pedro');
    expect(pedroInbound).toEqual([
      expect.objectContaining({ fromName: 'Ana', amountCents: 3_000, toBankAlias: 'pedro.mp' }),
    ]);
  });

  it('no incluye a una baja que no puso plata', () => {
    const result = settlementFromCamp({
      owner,
      profiles: [owner, profile('pedro', 'Pedro')],
      baseCosts: [{ amountCents: 50, paidByUserId: 'owner' }],
      expenses: [],
      families: [
        family({ id: 'fer', userId: 'owner', name: 'Fernando' }),
        family({ id: 'pedro', userId: 'pedro', name: 'Pedro', status: 'DROPPED' }),
      ],
    });

    expect(result.familyCount).toBe(1);
    expect(result.parties.map((item) => item.name)).toEqual(['Fernando']);
    expect(party(result, 'Fernando').shareCents).toBe(50);
    expect(party(result, 'Fernando').balanceCents).toBe(0);
    expect(result.transfers).toEqual([]);
    expect(result.reconciliation.balanced).toBe(true);
  });

  it('trata al admin que pagó un costo base y no se anotó como acreedor puro', () => {
    const lucia = profile('lucia', 'Lucía', null);
    const result = settlementFromCamp({
      owner,
      profiles: [owner, lucia, profile('ana', 'Ana', 'ana.mp')],
      baseCosts: [
        { amountCents: 8_000, paidByUserId: 'lucia' },
        { amountCents: 2_000, paidByUserId: null },
      ],
      expenses: [],
      families: [family({ id: 'ana', userId: 'ana', name: 'Ana', bankAlias: 'ana.mp' })],
    });

    expect(result.familyCount).toBe(1);
    expect(party(result, 'Lucía').kind).toBe('external');
    expect(party(result, 'Lucía').shareCents).toBe(0);
    expect(party(result, 'Lucía').balanceCents).toBe(8_000);
    expect(party(result, 'Fernando').kind).toBe('external');
    expect(party(result, 'Fernando').balanceCents).toBe(2_000);
    expect(party(result, 'Ana').shareCents).toBe(10_000);
    expect(result.reconciliation.balanced).toBe(true);
    expect(result.transfers).toHaveLength(2);
    expect(result.transfers.reduce((sum, transfer) => sum + transfer.amountCents, 0)).toBe(10_000);
  });

  it('minimiza con greedy: varios deudores le pagan al que cubrió todo', () => {
    const result = settlementFromCamp({
      owner,
      profiles: [owner, profile('ana', 'Ana'), profile('martin', 'Martín'), profile('carla', 'Carla')],
      baseCosts: [],
      expenses: [{ amountCents: 90, payerUserId: 'owner' }],
      families: [
        family({ id: 'fer', userId: 'owner', name: 'Fernando', bankAlias: 'fer.mp' }),
        family({ id: 'ana', userId: 'ana', name: 'Ana' }),
        family({ id: 'martin', userId: 'martin', name: 'Martín' }),
        family({ id: 'carla', userId: 'carla', name: 'Carla' }),
      ],
    });

    expect(result.parties.every((item) => item.shareCents === 22 || item.shareCents === 23)).toBe(true);
    expect(result.reconciliation.shareSumCents).toBe(90);
    expect(result.transfers).toHaveLength(3);
    expect(result.transfers.every((transfer) => transfer.toName === 'Fernando')).toBe(true);
    expect(result.reconciliation.balanced).toBe(true);

    const net = nets(result);
    for (const item of result.parties) {
      expect(net.get(item.id)).toBe(item.balanceCents);
    }
  });

  it('no arma transferencias si cada familia ya puso su cuota', () => {
    const result = settlementFromCamp({
      owner,
      profiles: [owner, profile('ana', 'Ana')],
      baseCosts: [],
      expenses: [
        { amountCents: 40, payerUserId: 'owner' },
        { amountCents: 40, payerUserId: 'ana' },
      ],
      families: [
        family({ id: 'fer', userId: 'owner', name: 'Fernando' }),
        family({ id: 'ana', userId: 'ana', name: 'Ana' }),
      ],
    });

    expect(result.transfers).toEqual([]);
    expect(result.parties.every((item) => item.balanceCents === 0)).toBe(true);
    expect(result.reconciliation.balanced).toBe(true);
  });

  it('avisa que no cierra si no hay familias activas a quienes cobrar', () => {
    const result = settlementFromCamp({
      owner,
      profiles: [owner],
      baseCosts: [{ amountCents: 500, paidByUserId: 'owner' }],
      expenses: [],
      families: [],
    });

    expect(result.familyCount).toBe(0);
    expect(result.transfers).toEqual([]);
    expect(result.reconciliation.balanced).toBe(false);
    expect(party(result, 'Fernando').balanceCents).toBe(500);
  });

  it('rechaza centavos que no son enteros', () => {
    expect(() =>
      settlementFromCamp({
        owner,
        profiles: [owner],
        baseCosts: [{ amountCents: 10.5, paidByUserId: null }],
        expenses: [],
        families: [],
      }),
    ).toThrow(/entero/);
  });
});
