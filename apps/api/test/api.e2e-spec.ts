import { execSync } from 'child_process';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('API', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    execSync('pnpm exec prisma migrate deploy', {
      cwd: process.cwd(),
      env: process.env,
      stdio: 'inherit',
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE "Expense", "ActivityCommitment", "PurchaseCommitment", "Child", "Registration", "Activity", "PurchaseItem", "BaseCost", "EventMembership", "Event", "User" RESTART IDENTITY CASCADE`,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string, name: string) {
    const res = await request(app.getHttpServer()).post('/auth/dev-login').send({ email, name });
    expect(res.status).toBe(200);
    return res.body as { token: string; user: { id: string; email: string; name: string } };
  }

  function bearer(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  it('exige sesión y no habilita Google si no hay credenciales', async () => {
    const health = await request(app.getHttpServer()).get('/health');
    expect(health.status).toBe(200);

    const events = await request(app.getHttpServer()).get('/events');
    expect(events.status).toBe(401);

    const google = await request(app.getHttpServer()).get('/auth/google');
    expect(google.status).toBe(501);
  });

  it('separa dueño de admin y liquida por familia', async () => {
    const fernando = await login('fernando@campamento.test', 'Fernando López');
    const created = await request(app.getHttpServer())
      .post('/events')
      .set(bearer(fernando.token))
      .send({
        name: 'Campamento de prueba',
        description: 'Prueba',
        placeName: 'El Durazno',
        address: 'Sierras de Córdoba',
        startsOn: '2026-01-10',
        endsOn: '2026-01-12',
        baseCosts: [{ label: 'Entrada', amountCents: 10_000 }],
        adminEmails: ['lucia@campamento.test'],
      });
    expect(created.status).toBe(201);
    const slug = created.body.slug as string;
    expect(created.body.viewer.role).toBe('OWNER');
    expect(created.body.baseCosts[0].paidBy.id).toBe(fernando.user.id);

    const lucia = await login('lucia@campamento.test', 'Lucía Fernández');
    const luciaAdds = await request(app.getHttpServer())
      .post(`/events/${slug}/admins`)
      .set(bearer(lucia.token))
      .send({ email: 'otra@campamento.test' });
    expect(luciaAdds.status).toBe(403);

    const added = await request(app.getHttpServer())
      .post(`/events/${slug}/admins`)
      .set(bearer(fernando.token))
      .send({ email: 'extra@campamento.test' });
    expect(added.status).toBe(201);
    expect(added.body.role).toBe('ADMIN');

    const luciaRemoves = await request(app.getHttpServer())
      .delete(`/events/${slug}/admins/${added.body.id}`)
      .set(bearer(lucia.token));
    expect(luciaRemoves.status).toBe(403);

    const admins = await request(app.getHttpServer()).get(`/events/${slug}/admins`).set(bearer(fernando.token));
    const ownerRow = (admins.body as Array<{ id: string; role: string }>).find((row) => row.role === 'OWNER');
    const removeOwner = await request(app.getHttpServer())
      .delete(`/events/${slug}/admins/${ownerRow?.id}`)
      .set(bearer(fernando.token));
    expect(removeOwner.status).toBe(409);

    const item = await request(app.getHttpServer())
      .post(`/events/${slug}/purchase-items`)
      .set(bearer(lucia.token))
      .send({ name: 'Carbón', notes: '' });
    expect(item.status).toBe(201);

    const ana = await login('ana@campamento.test', 'Ana Pérez');
    const outsider = await request(app.getHttpServer())
      .patch(`/events/${slug}`)
      .set(bearer(ana.token))
      .send({ name: 'Hackeado' });
    expect(outsider.status).toBe(403);

    const hiddenList = await request(app.getHttpServer())
      .get(`/events/${slug}/registrations`)
      .set(bearer(ana.token));
    expect(hiddenList.status).toBe(403);

    const anaReg = await request(app.getHttpServer())
      .put(`/events/${slug}/registration`)
      .set(bearer(ana.token))
      .send({
        parentName: 'Ana Pérez',
        email: 'ana@campamento.test',
        children: ['Juana', 'Pedro'],
        purchaseItemIds: [item.body.id],
        activityIds: [],
        bankAlias: 'ana.perez.mp',
      });
    expect(anaReg.status).toBe(200);
    expect(anaReg.body.children).toHaveLength(2);

    const martin = await login('martin@campamento.test', 'Martín Gómez');
    const martinReg = await request(app.getHttpServer())
      .put(`/events/${slug}/registration`)
      .set(bearer(martin.token))
      .send({
        parentName: 'Martín Gómez',
        email: 'martin@campamento.test',
        children: ['Luna'],
        purchaseItemIds: [],
        activityIds: [],
      });
    expect(martinReg.status).toBe(200);

    const before = await request(app.getHttpServer())
      .get(`/events/${slug}/settlement`)
      .set(bearer(fernando.token));
    expect(before.status).toBe(200);
    expect(before.body.scope).toBe('full');
    expect(before.body.familyCount).toBe(2);
    expect(before.body.totalCents).toBe(10_000);
    expect(before.body.reconciliation.balanced).toBe(true);
    const shares = (before.body.parties as Array<{ shareCents: number; kind: string }>).filter(
      (party) => party.kind === 'family',
    );
    expect(shares.map((party) => party.shareCents).sort()).toEqual([5_000, 5_000]);

    const expense = await request(app.getHttpServer())
      .post(`/events/${slug}/expenses`)
      .set(bearer(ana.token))
      .field('description', 'Bolsa de carbón')
      .field('amountCents', '2500')
      .field('purchaseItemId', item.body.id)
      .attach('receipt', PNG, { filename: 'ticket.png', contentType: 'image/png' });
    expect(expense.status).toBe(201);
    expect(expense.body.receiptKey).toEqual(expect.any(String));

    const fileAsAna = await request(app.getHttpServer())
      .get(`/files/${expense.body.receiptKey}`)
      .set(bearer(ana.token));
    expect(fileAsAna.status).toBe(200);

    const fileAsMartin = await request(app.getHttpServer())
      .get(`/files/${expense.body.receiptKey}`)
      .set(bearer(martin.token));
    expect(fileAsMartin.status).toBe(404);

    const martinExpense = await request(app.getHttpServer())
      .patch(`/events/${slug}/expenses/${expense.body.id}`)
      .set(bearer(martin.token))
      .send({ description: 'No es mío' });
    expect(martinExpense.status).toBe(404);

    const ownView = await request(app.getHttpServer())
      .get(`/events/${slug}/settlement`)
      .set(bearer(ana.token));
    expect(ownView.body.scope).toBe('own');
    expect(ownView.body.parties).toHaveLength(1);
    expect(ownView.body.parties[0].name).toBe('Ana Pérez');
    expect(ownView.body.transfers.every((row: { fromName: string; toName: string }) => {
      return row.fromName === 'Ana Pérez' || row.toName === 'Ana Pérez';
    })).toBe(true);
    expect(JSON.stringify(ownView.body)).not.toContain('martin');

    const dropped = await request(app.getHttpServer())
      .post(`/events/${slug}/registration/dropout`)
      .set(bearer(martin.token));
    expect(dropped.status).toBe(200);
    expect(dropped.body.status).toBe('DROPPED');

    const blocked = await request(app.getHttpServer())
      .post(`/events/${slug}/expenses`)
      .set(bearer(martin.token))
      .send({ description: 'Después de la baja', amountCents: 100 });
    expect(blocked.status).toBe(403);

    const afterDrop = await request(app.getHttpServer())
      .get(`/events/${slug}/settlement`)
      .set(bearer(fernando.token));
    expect(afterDrop.body.familyCount).toBe(1);
    expect(afterDrop.body.totalCents).toBe(12_500);
    expect(afterDrop.body.reconciliation.balanced).toBe(true);
    const martinParty = (afterDrop.body.parties as Array<{ name: string }>).find((party) => party.name === 'Martín Gómez');
    expect(martinParty).toBeUndefined();
    const anaParty = (afterDrop.body.parties as Array<{ name: string; shareCents: number; paidCents: number }>).find(
      (party) => party.name === 'Ana Pérez',
    );
    expect(anaParty?.shareCents).toBe(12_500);
    expect(anaParty?.paidCents).toBe(2_500);

    const closed = await request(app.getHttpServer()).post(`/events/${slug}/close`).set(bearer(lucia.token));
    expect(closed.status).toBe(200);
    const late = await request(app.getHttpServer())
      .post(`/events/${slug}/expenses`)
      .set(bearer(ana.token))
      .send({ description: 'Tarde', amountCents: 100 });
    expect(late.status).toBe(403);
  });
});
