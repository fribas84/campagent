'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useEvent } from '../../../../components/event-context';
import { api } from '../../../../lib/api';
import { formatArs, isStaff, parseArsToCents } from '../../../../lib/money';
import { AdminRow, Registration } from '../../../../lib/types';

export default function AjustesPage() {
  const { event, reload } = useEvent();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [families, setFamilies] = useState<Registration[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!event || !isStaff(event.viewer.role)) return;
    Promise.all([
      api<AdminRow[]>(`/events/${event.slug}/admins`),
      api<Registration[]>(`/events/${event.slug}/registrations`),
    ])
      .then(([adminRows, regs]) => {
        setAdmins(adminRows);
        setFamilies(regs);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Error'));
  }, [event]);

  if (!event) return null;
  if (!isStaff(event.viewer.role)) return <p>Los ajustes son de la organización.</p>;

  const locked = event.status === 'CLOSED';
  const owner = event.viewer.role === 'OWNER';
  const payers = new Map<string, string>();
  payers.set(event.owner.id, event.owner.name);
  for (const admin of admins) if (admin.user) payers.set(admin.user.id, admin.user.name);
  for (const family of families) payers.set(family.userId, family.parentName);

  async function refresh() {
    await reload();
    const [adminRows, regs] = await Promise.all([
      api<AdminRow[]>(`/events/${event!.slug}/admins`),
      api<Registration[]>(`/events/${event!.slug}/registrations`),
    ]);
    setAdmins(adminRows);
    setFamilies(regs);
  }

  return (
    <div className="stack">
      <div>
        <p className="kicker">Organización</p>
        <h2>Ajustes</h2>
      </div>
      {message ? <p className="banner">{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <EventFields locked={locked} onSaved={async () => { setMessage('Evento actualizado.'); await refresh(); }} onError={setError} />
      <BaseCosts locked={locked} payers={[...payers.entries()]} onChange={refresh} onError={setError} />
      <Catalog locked={locked} kind="purchase" onChange={refresh} onError={setError} />
      <Catalog locked={locked} kind="activity" onChange={refresh} onError={setError} />
      <Admins owner={owner} admins={admins} onChange={refresh} onError={setError} />
    </div>
  );
}

function EventFields({
  locked,
  onSaved,
  onError,
}: {
  locked: boolean;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { event } = useEvent();
  const [name, setName] = useState(event?.name ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [placeName, setPlaceName] = useState(event?.placeName ?? '');
  const [address, setAddress] = useState(event?.address ?? '');
  const [mapUrl, setMapUrl] = useState(event?.mapUrl ?? '');
  const [startsOn, setStartsOn] = useState(event?.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(event?.endsOn ?? '');

  useEffect(() => {
    if (!event) return;
    setName(event.name);
    setDescription(event.description);
    setPlaceName(event.placeName);
    setAddress(event.address);
    setMapUrl(event.mapUrl ?? '');
    setStartsOn(event.startsOn);
    setEndsOn(event.endsOn);
  }, [event]);

  if (!event) return null;

  async function save(ev: FormEvent) {
    ev.preventDefault();
    try {
      await api(`/events/${event!.slug}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          description,
          placeName,
          address,
          mapUrl: mapUrl.trim() ? mapUrl.trim() : null,
          startsOn,
          endsOn,
        }),
      });
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar');
    }
  }

  return (
    <form className="panel stack" onSubmit={save}>
      <h3>Datos del evento</h3>
      <label className="field">
        <span>Nombre</span>
        <input value={name} onChange={(ev) => setName(ev.target.value)} disabled={locked} required />
      </label>
      <label className="field">
        <span>Descripción</span>
        <textarea value={description} onChange={(ev) => setDescription(ev.target.value)} disabled={locked} />
      </label>
      <div className="grid-2">
        <label className="field">
          <span>Lugar</span>
          <input value={placeName} onChange={(ev) => setPlaceName(ev.target.value)} disabled={locked} required />
        </label>
        <label className="field">
          <span>Dirección</span>
          <input value={address} onChange={(ev) => setAddress(ev.target.value)} disabled={locked} required />
        </label>
      </div>
      <label className="field">
        <span>Mapa</span>
        <input value={mapUrl} onChange={(ev) => setMapUrl(ev.target.value)} disabled={locked} />
      </label>
      <div className="grid-2">
        <label className="field">
          <span>Desde</span>
          <input type="date" value={startsOn} onChange={(ev) => setStartsOn(ev.target.value)} disabled={locked} required />
        </label>
        <label className="field">
          <span>Hasta</span>
          <input type="date" value={endsOn} onChange={(ev) => setEndsOn(ev.target.value)} disabled={locked} required />
        </label>
      </div>
      <button className="btn secondary" disabled={locked} type="submit">
        Guardar datos
      </button>
    </form>
  );
}

function BaseCosts({
  locked,
  payers,
  onChange,
  onError,
}: {
  locked: boolean;
  payers: Array<[string, string]>;
  onChange: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { event } = useEvent();
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  if (!event) return null;

  async function add(ev: FormEvent) {
    ev.preventDefault();
    const amountCents = parseArsToCents(amount);
    if (!label.trim() || amountCents === null) {
      onError('El costo base necesita nombre y monto.');
      return;
    }
    try {
      await api(`/events/${event!.slug}/base-costs`, {
        method: 'POST',
        body: JSON.stringify({ label: label.trim(), amountCents }),
      });
      setLabel('');
      setAmount('');
      await onChange();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo agregar');
    }
  }

  return (
    <section className="panel stack">
      <h3>Costos base</h3>
      <p className="muted">Si no hay pagador, la liquidación se lo asigna al dueño.</p>
      {event.baseCosts.map((cost) => (
        <div className="grid-2" key={cost.id}>
          <div>
            <strong>{cost.label}</strong>
            <div className="num">{formatArs(cost.amountCents)}</div>
          </div>
          <div className="row">
            <select
              aria-label={`Quién pagó ${cost.label}`}
              value={cost.paidBy?.id ?? ''}
              disabled={locked}
              onChange={async (ev) => {
                try {
                  await api(`/events/${event.slug}/base-costs/${cost.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ paidByUserId: ev.target.value || null }),
                  });
                  await onChange();
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'No se pudo cambiar el pagador');
                }
              }}
            >
              <option value="">Dueño (por defecto)</option>
              {payers.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <button
              className="btn ghost"
              type="button"
              disabled={locked}
              onClick={async () => {
                await api(`/events/${event.slug}/base-costs/${cost.id}`, { method: 'DELETE' });
                await onChange();
              }}
            >
              Quitar
            </button>
          </div>
        </div>
      ))}
      <form className="grid-2" onSubmit={add}>
        <input value={label} onChange={(ev) => setLabel(ev.target.value)} placeholder="Concepto" disabled={locked} />
        <input value={amount} onChange={(ev) => setAmount(ev.target.value)} placeholder="Monto" disabled={locked} />
        <button className="btn secondary" type="submit" disabled={locked}>
          Agregar costo
        </button>
      </form>
    </section>
  );
}

function Catalog({
  locked,
  kind,
  onChange,
  onError,
}: {
  locked: boolean;
  kind: 'purchase' | 'activity';
  onChange: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { event } = useEvent();
  const [name, setName] = useState('');
  const [extra, setExtra] = useState('');
  if (!event) return null;
  const items = kind === 'purchase' ? event.purchaseItems : event.activities;
  const path = kind === 'purchase' ? 'purchase-items' : 'activities';
  const title = kind === 'purchase' ? 'Lista de compras' : 'Actividades';

  async function add(ev: FormEvent) {
    ev.preventDefault();
    if (!name.trim()) return;
    try {
      await api(`/events/${event!.slug}/${path}`, {
        method: 'POST',
        body: JSON.stringify(
          kind === 'purchase' ? { name: name.trim(), notes: extra.trim() } : { name: name.trim(), description: extra.trim() },
        ),
      });
      setName('');
      setExtra('');
      await onChange();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo agregar');
    }
  }

  return (
    <section className="panel stack">
      <h3>{title}</h3>
      {items.map((item) => (
        <div className="spread" key={item.id}>
          <span>
            <strong>{item.name}</strong>
            <div className="muted">{'notes' in item ? item.notes : item.description}</div>
          </span>
          <button
            className="btn ghost"
            type="button"
            disabled={locked}
            onClick={async () => {
              await api(`/events/${event.slug}/${path}/${item.id}`, { method: 'DELETE' });
              await onChange();
            }}
          >
            Quitar
          </button>
        </div>
      ))}
      <form className="grid-2" onSubmit={add}>
        <input value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Nombre" disabled={locked} />
        <input
          value={extra}
          onChange={(ev) => setExtra(ev.target.value)}
          placeholder={kind === 'purchase' ? 'Notas' : 'Descripción'}
          disabled={locked}
        />
        <button className="btn secondary" type="submit" disabled={locked}>
          Agregar
        </button>
      </form>
    </section>
  );
}

function Admins({
  owner,
  admins,
  onChange,
  onError,
}: {
  owner: boolean;
  admins: AdminRow[];
  onChange: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { event } = useEvent();
  const [email, setEmail] = useState('');
  if (!event) return null;

  async function add(ev: FormEvent) {
    ev.preventDefault();
    try {
      await api(`/events/${event!.slug}/admins`, { method: 'POST', body: JSON.stringify({ email }) });
      setEmail('');
      await onChange();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo agregar');
    }
  }

  return (
    <section className="panel stack">
      <h3>Admins</h3>
      <p className="muted">
        {owner
          ? 'Solo vos, como dueño, podés sumar o sacar admins.'
          : 'Podés organizar el evento. Sumar o sacar admins lo hace el dueño.'}
      </p>
      {admins.map((admin) => (
        <div className="spread" key={admin.id}>
          <span>
            <strong>{admin.user?.name ?? admin.email}</strong>
            <div className="muted">{admin.email}</div>
          </span>
          <span className="row">
            <span className="chip">{admin.role === 'OWNER' ? 'Dueño' : 'Admin'}</span>
            {owner && admin.role === 'ADMIN' ? (
              <button
                className="btn ghost"
                type="button"
                onClick={async () => {
                  try {
                    await api(`/events/${event.slug}/admins/${admin.id}`, { method: 'DELETE' });
                    await onChange();
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'No se pudo sacar');
                  }
                }}
              >
                Sacar
              </button>
            ) : null}
          </span>
        </div>
      ))}
      {owner ? (
        <form className="row" onSubmit={add}>
          <input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} placeholder="email@ejemplo.com" required />
          <button className="btn secondary" type="submit">
            Agregar admin
          </button>
        </form>
      ) : null}
    </section>
  );
}
