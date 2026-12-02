import { PrismaClient } from '@prisma/client';

const SLUG = 'campamento-verano-2026';

const prisma = new PrismaClient();

async function user(email: string, name: string) {
  return prisma.user.upsert({
    where: { email },
    update: { name },
    create: { email, name },
  });
}

async function main() {
  const existing = await prisma.event.findUnique({ where: { slug: SLUG } });
  if (existing) await prisma.event.delete({ where: { id: existing.id } });

  const fernando = await user('fernando@campamento.test', 'Fernando López');
  const lucia = await user('lucia@campamento.test', 'Lucía Fernández');
  const ana = await user('ana@campamento.test', 'Ana Pérez');
  const martin = await user('martin@campamento.test', 'Martín Gómez');
  const carla = await user('carla@campamento.test', 'Carla Díaz');
  const pedro = await user('pedro@campamento.test', 'Pedro Ruiz');

  const event = await prisma.event.create({
    data: {
      slug: SLUG,
      name: 'Campamento de verano 2026',
      description:
        'Tres días en las sierras. Cada familia se anota, elige si se encarga de alguna compra o actividad, y al final se liquida en partes iguales.',
      placeName: 'Predio El Durazno',
      address: 'Camino al Durazno s/n, Santa María de Punilla, Córdoba',
      mapUrl: 'https://maps.google.com/?q=El+Durazno+Cordoba',
      latitude: -31.266,
      longitude: -64.533,
      startsOn: new Date('2026-01-10T00:00:00.000Z'),
      endsOn: new Date('2026-01-12T00:00:00.000Z'),
      ownerId: fernando.id,
      memberships: {
        create: [
          { email: fernando.email, userId: fernando.id, role: 'OWNER' },
          { email: lucia.email, userId: lucia.id, role: 'ADMIN' },
        ],
      },
      baseCosts: {
        create: [
          { label: 'Entrada al predio', amountCents: 4_500_000, paidByUserId: fernando.id, sortOrder: 0 },
          { label: 'Estacionamiento', amountCents: 800_000, paidByUserId: fernando.id, sortOrder: 1 },
          { label: 'Seguro', amountCents: 1_200_000, paidByUserId: fernando.id, sortOrder: 2 },
        ],
      },
    },
  });

  const items = await Promise.all(
    [
      ['Verduras y frutas', 'Para los tres almuerzos'],
      ['Pan y facturas', 'Desayunos'],
      ['Carbón y encendido', ''],
      ['Agua y hielo', ''],
      ['Limpieza', 'Bolsas, lavandina, rollo'],
    ].map(([name, notes], sortOrder) =>
      prisma.purchaseItem.create({ data: { eventId: event.id, name, notes, sortOrder } }),
    ),
  );
  const [verduras, pan, carbon, agua, limpieza] = items;

  const activities = await Promise.all(
    [
      ['Fogón', 'Alguien que arme la ronda del sábado'],
      ['Juegos de agua', 'Pileta y manguera, domingo a la mañana'],
      ['Caminata al río', 'Salida del sábado, dificultad baja'],
      ['Cocina del mediodía', 'Turno de cocina, no hace falta ser chef'],
    ].map(([name, description], sortOrder) =>
      prisma.activity.create({ data: { eventId: event.id, name, description, sortOrder } }),
    ),
  );
  const [fogon, juegos, caminata] = activities;

  async function family(input: {
    account: { id: string };
    parentName: string;
    email: string;
    bankAlias: string | null;
    status: 'ACTIVE' | 'DROPPED';
    children: string[];
    purchases: string[];
    activities: string[];
  }) {
    return prisma.registration.create({
      data: {
        eventId: event.id,
        userId: input.account.id,
        parentName: input.parentName,
        email: input.email,
        bankAlias: input.bankAlias,
        status: input.status,
        children: { create: input.children.map((name, sortOrder) => ({ name, sortOrder })) },
        purchaseCommitments: {
          create: input.purchases.map((purchaseItemId) => ({ purchaseItemId })),
        },
        activityCommitments: {
          create: input.activities.map((activityId) => ({ activityId })),
        },
      },
    });
  }

  const regFernando = await family({
    account: fernando,
    parentName: 'Fernando López',
    email: fernando.email,
    bankAlias: 'fer.lopez.camp',
    status: 'ACTIVE',
    children: ['Sofía López', 'Mateo López'],
    purchases: [limpieza.id],
    activities: [],
  });
  const regAna = await family({
    account: ana,
    parentName: 'Ana Pérez',
    email: ana.email,
    bankAlias: 'ana.perez.mp',
    status: 'ACTIVE',
    children: ['Juana Pérez', 'Pedro Pérez'],
    purchases: [verduras.id, pan.id],
    activities: [juegos.id],
  });
  await family({
    account: martin,
    parentName: 'Martín Gómez',
    email: martin.email,
    bankAlias: null,
    status: 'ACTIVE',
    children: ['Luna Gómez'],
    purchases: [],
    activities: [fogon.id, caminata.id],
  });
  const regCarla = await family({
    account: carla,
    parentName: 'Carla Díaz',
    email: carla.email,
    bankAlias: 'carla.diaz.mp',
    status: 'ACTIVE',
    children: ['Olivia Díaz', 'Benicio Díaz', 'Rita Díaz'],
    purchases: [carbon.id, agua.id],
    activities: [],
  });
  const regPedro = await family({
    account: pedro,
    parentName: 'Pedro Ruiz',
    email: pedro.email,
    bankAlias: 'pedro.ruiz.mp',
    status: 'DROPPED',
    children: ['Tomás Ruiz'],
    purchases: [],
    activities: [caminata.id],
    });

  const expenses: Array<{
    registrationId: string;
    purchaseItemId: string;
    description: string;
    amountCents: number;
    createdById: string;
  }> = [
    {
      registrationId: regAna.id,
      purchaseItemId: verduras.id,
      description: 'Verdulería del pueblo',
      amountCents: 1_845_000,
      createdById: ana.id,
    },
    {
      registrationId: regAna.id,
      purchaseItemId: pan.id,
      description: 'Pan y facturas, sábado',
      amountCents: 620_000,
      createdById: ana.id,
    },
    {
      registrationId: regCarla.id,
      purchaseItemId: carbon.id,
      description: 'Bolsa de carbón 5 kg',
      amountCents: 1_130_000,
      createdById: carla.id,
    },
    {
      registrationId: regCarla.id,
      purchaseItemId: agua.id,
      description: 'Pack de agua y hielo',
      amountCents: 475_003,
      createdById: carla.id,
    },
    {
      registrationId: regFernando.id,
      purchaseItemId: limpieza.id,
      description: 'Lavandina, bolsas y rollo',
      amountCents: 389_000,
      createdById: fernando.id,
    },
    {
      registrationId: regPedro.id,
      purchaseItemId: agua.id,
      description: 'Hielo, antes de la baja',
      amountCents: 200_000,
      createdById: pedro.id,
    },
  ];

  await prisma.expense.createMany({ data: expenses.map((row) => ({ ...row, eventId: event.id })) });

  console.log('Evento de ejemplo listo.');
  console.log(`  Link:      http://localhost:3000/e/${SLUG}`);
  console.log(`  Registro:  http://localhost:3000/e/${SLUG}/registro`);
  console.log('  Login dev (email, sin Google):');
  console.log('    fernando@campamento.test   dueño y familia (2 hijos)');
  console.log('    lucia@campamento.test      admin, no puede tocar admins');
  console.log('    ana@campamento.test        familia, compras');
  console.log('    martin@campamento.test     familia, actividades');
  console.log('    carla@campamento.test      familia, compras (3 hijos, misma cuota)');
  console.log('    pedro@campamento.test      baja, con un gasto a reintegrar');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
