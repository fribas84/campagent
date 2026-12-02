# campagent

Plataforma para organizar un campamento anual de padres e hijos. Reemplaza la planilla: inscripción de familias, encargos de compras y actividades, gastos con comprobante, y una liquidación al cierre.

La interfaz está en español rioplatense (es-AR). Los montos son pesos argentinos y se guardan en centavos.

## Qué hace

- Cualquier persona logueada puede **crear un evento**. Queda como **dueño**.
- El dueño suma y saca **admins** por email. Un admin organiza el evento (ítems, familias, gastos, cierre) pero **no** puede agregar ni sacar admins. El dueño no se puede sacar.
- Cada evento tiene un **slug** y un link de inscripción: `/e/<slug>/registro`.
- La familia entra con Google, carga el adulto, uno o más hijos, si se ofrece para compras y/o actividades, y el alias o CBU si va a comprar.
- Después puede editar eso, o darse de baja.
- Quien compra carga el gasto (descripción, monto, ítem opcional, foto del ticket opcional). Los admins ven y editan todo.
- Al cerrar, la **liquidación** reparte el total en partes iguales por familia activa y arma las transferencias.

## Stack

- `apps/web`: Next.js (App Router) + TypeScript.
- `apps/api`: NestJS + TypeScript.
- PostgreSQL + Prisma.
- `docker-compose.yml` levanta Postgres para desarrollo.
- Auth: Google OpenID Connect. En local hay un login de desarrollo, apagado si `NODE_ENV=production`.

Los comprobantes se guardan en disco (`UPLOAD_DIR`) detrás de `FileStorage` (`apps/api/src/files`). Para S3 u otro backend se implementa esa clase y se cambia el provider del módulo.

## Cómo correrlo

Requisitos: Node 20+, pnpm, Docker (o un Postgres 16 ya escuchando en el puerto 5432).

```bash
cp .env.example .env
docker compose up -d

# Si vas a correr los tests de API, hace falta una base aparte:
# docker compose exec postgres psql -U campagent -c 'CREATE DATABASE campagent_test OWNER campagent;'
# Sin Docker, con Postgres local:
# createuser / createdb, o:
#   sudo -u postgres psql -c "CREATE USER campagent WITH PASSWORD 'campagent' SUPERUSER;"
#   sudo -u postgres psql -c "CREATE DATABASE campagent OWNER campagent;"
#   sudo -u postgres psql -c "CREATE DATABASE campagent_test OWNER campagent;"

pnpm install
pnpm db:setup          # migraciones + evento de ejemplo
pnpm dev               # API en :3001 y web en :3000
```

Abrí http://localhost:3000. Sin credenciales de Google, usá **Entrar sin Google** o uno de los usuarios del seed:

| Email | Rol en el ejemplo |
| --- | --- |
| fernando@campamento.test | Dueño y familia (2 hijos) |
| lucia@campamento.test | Admin. No puede tocar la lista de admins |
| ana@campamento.test | Familia, compras |
| martin@campamento.test | Familia, actividades |
| carla@campamento.test | Familia, 3 hijos, misma cuota que el resto |
| pedro@campamento.test | Baja, con un gasto que hay que reintegrarle |

El evento de ejemplo es `campamento-verano-2026`.

```bash
pnpm test    # liquidación, permisos y un flujo HTTP contra campagent_test
```

`pnpm dev` levanta las dos cosas: Nest en el puerto 3001 y Next en el 3000. En la terminal tiene que aparecer `[campagent api] escuchando en http://127.0.0.1:3001`. Si solo ves a Next, el login va a fallar.

## Si el login dice connection refused

La web puede estar bien y la API no. El browser pega a `NEXT_PUBLIC_API_URL` (por defecto `http://127.0.0.1:3001`).

1. **No hay `.env` en la raíz.** `cp .env.example .env`. Nest lo lee aunque el proceso arranque desde `apps/api`. Sin `JWT_SECRET` o `DATABASE_URL` el proceso sale antes de abrir el puerto y la terminal dice qué falta.
2. **Postgres todavía no acepta conexiones.** `docker compose up -d` vuelve enseguida. `pnpm db:setup` espera el puerto y, si no aparece, lo dice. Si migrate falló, repetilo cuando `docker compose ps` marque healthy.
3. **Prisma no se generó.** pnpm 10 a veces no corre postinstall. `pnpm dev` corre `prisma generate` antes de Nest. Si igual ves `did not initialize yet`: `pnpm --filter @campagent/api exec prisma generate`.
4. **El puerto 3001 está ocupado.** La API loguea `EADDRINUSE`. Cerrá el otro proceso o cambiá `API_PORT` y `NEXT_PUBLIC_API_URL` juntos. Si cambiaste el puerto, reiniciá `pnpm dev` para que Next tome la variable.
5. **macOS y `localhost`.** Si `curl http://127.0.0.1:3001/health` responde y el browser no, dejá `NEXT_PUBLIC_API_URL=http://127.0.0.1:3001`. `localhost` a veces es `::1` y nada escucha ahí.
6. **Login de desarrollo deshabilitado.** Tiene que ser `AUTH_DEV_LOGIN=true` y `NODE_ENV` distinto de `production`. Con `NODE_ENV=production` el endpoint responde 403 aunque el flag esté en true.
7. **Extensiones del browser (Grammarly, LastPass).** Tocan `<html>` y `<body>` y Next avisa un hydration mismatch. El layout ya tiene `suppressHydrationWarning` en los dos. Si el aviso nombra otro nodo, no es eso.

La pantalla de login, si no llega a la API, muestra el mismo aviso en vez de un `Failed to fetch` pelado.

## Variables

Están en `.env.example`. La API y Prisma leen el `.env` de la raíz. Next también, vía `apps/web/next.config.mjs`.

| Variable | Para qué |
| --- | --- |
| `DATABASE_URL` | Postgres de la app |
| `DATABASE_URL_TEST` | Postgres de los tests. Los tests lo pisan a `campagent_test` |
| `API_PORT` | Puerto de Nest. Default 3001 |
| `WEB_ORIGIN` | Origen del front, para CORS y el redirect de Google |
| `JWT_SECRET` | Firma de la sesión. Cambialo |
| `JWT_EXPIRES_IN` | Default `7d` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Credenciales de Google. Si faltan, el botón avisa y no arranca el flujo |
| `GOOGLE_CALLBACK_URL` | `http://localhost:3001/auth/google/callback` en local. Tiene que coincidir con la consola de Google |
| `AUTH_DEV_LOGIN` | `true` habilita `POST /auth/dev-login`. Tiene que ser exactamente `true` |
| `NODE_ENV` | Si es `production`, el login de desarrollo se rechaza **aunque** `AUTH_DEV_LOGIN=true` |
| `UPLOAD_DIR` | Carpeta de comprobantes. Default `./uploads` (relativo a `apps/api` cuando corrés la API desde ahí) |
| `NEXT_PUBLIC_API_URL` | URL de la API que usa el browser |
| `NEXT_PUBLIC_AUTH_DEV_LOGIN` | Muestra el formulario de desarrollo. El servidor igual decide |

La sesión es un JWT en `localStorage` (`Authorization: Bearer`). Alcanza para el MVP local. No es la forma más segura contra XSS; si esto sale de localhost, conviene pasarlo a una cookie httpOnly.

Google: en la consola de Cloud, origen `http://localhost:3000` y redirect `http://localhost:3001/auth/google/callback`. Scope `openid email profile`.

## Arquitectura

```
browser  --Bearer JWT-->  apps/web (Next, :3000)
                              |
                              v
                         apps/api (Nest, :3001)
                              |
                    Prisma    v
                         Postgres
                         uploads/   (FileStorage local)
```

Roles, por evento:

- `OWNER`: el creador. Una fila en `EventMembership` con rol `OWNER`, además de `Event.ownerId`. Único que administra admins.
- `ADMIN`: todo lo de organización, menos el roster de admins.
- `PARTICIPANT`: su inscripción y sus gastos.
- `VISITOR`: logueado, todavía no inscripto. Puede ver el evento e inscribirse.

El chequeo está en la API (`AccessService` + `src/authz/policy.ts`), no solo en la UI. Un participante que pide la lista de familias, el comprobante de otro o editar un gasto ajeno recibe 403 o 404. Un admin que intenta `POST /admins` recibe 403.

Cerrar el evento (`POST /events/:slug/close`) bloquea inscripciones, catálogo y gastos. Reabrirlo los vuelve a habilitar. La liquidación se calcula siempre en vivo sobre los datos actuales: con el evento cerrado, esos datos no se mueven.

## Reglas de liquidación

Implementadas en `apps/api/src/settlement/settlement.math.ts` y cubiertas por tests.

1. **Total** = suma de costos base + suma de compras cargadas.
2. **Familia** = una inscripción (un adulto con cuenta) más cualquier cantidad de hijos. Los hijos no multiplican la cuota.
3. Entran al reparto solo las familias `ACTIVE`. Una baja no paga cuota.
4. Si una baja igual había cargado un gasto, ese gasto sigue en el total y la familia entra como acreedora con cuota 0. No se borra plata que ya se gastó. Si querés sacarla, borrala el gasto.
5. **Costos base**: cada ítem puede decir quién lo pagó. Si no dice, se le atribuye al **dueño** (se asume que lo puso de su bolsillo y hay que devolvérselo). Si quien pagó no está inscripto como familia, entra a la liquidación como acreedor puro, sin cuota.
6. La cuota base es `floor(total / familias)`. Los centavos que sobran (`total % familias`) se reparten de a 1, en orden de id de inscripción, para que la suma de cuotas sea exactamente el total.
7. Saldo = pagado − cuota. Positivo: le deben. Negativo: debe.
8. Las transferencias salen de un emparejamiento **greedy**: el mayor deudor con el mayor acreedor, y así. No es el mínimo matemático (eso es más caro de calcular), pero cierra en cero y queda en a lo sumo n − 1 movimientos. Cada transferencia muestra el alias del que cobra.
9. Si la plata está toda atribuida y hay al menos una familia activa, los saldos suman 0, las cuotas suman el total y las transferencias cubren el crédito. La pantalla lo marca como «Cierra en cero».
10. Una familia ve el total, su cuota, su saldo y solo las transferencias en las que participa (con el alias de a quien le tiene que pagar). No ve los saldos del resto. La organización ve todo.

Montos en enteros de centavos. Nada de `number` con decimales en la cuenta.

## Supuestos

- Un login = una familia. No hay dos adultos compartiendo la misma inscripción.
- El email de contacto de la inscripción puede diferir del email de Google.
- El alias es obligatorio solo si la familia se anota a comprar.
- Cualquier familia activa puede cargar un gasto, aunque no se haya ofrecido en la lista. La lista es el encargo, el gasto es la plata.
- Borrar una familia desde la organización también borra sus gastos y comprobantes.
- Darse de baja no borra los gastos ni los hijos: se puede volver a anotar.
- Un dueño o admin puede además estar inscripto como familia. Su plata y su cuota se juntan en una sola línea.
- No hay cuota distinta por día, por hijo ni por edad.
- No hay presupuesto estimado por ítem de compra.
- Las actividades no tienen cupo.
- No se puede borrar el evento desde la UI.
- El slug es el nombre normalizado más 4 caracteres. El del seed es fijo: `campamento-verano-2026`.

## Preguntas abiertas

- ¿La baja debería anular también los gastos de esa familia, en vez de reintegrarlos?
- ¿Un costo base lo puede pagar alguien que no es admin ni familia?
- ¿Al cerrar hay que congelar un snapshot de la liquidación, por si más adelante se reabre y se toca un número?
- ¿Varios adultos pueden compartir una familia (pareja con dos cuentas)?
- ¿Hace falta un tope de responsables por actividad, o un presupuesto por ítem?
- ¿El dueño debería poder transferir el ownership?
