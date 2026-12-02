'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Authed } from '../../../components/shell';
import { api } from '../../../lib/api';
import { parseArsToCents } from '../../../lib/money';
import { EventDetail } from '../../../lib/types';

function CreateForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [address, setAddress] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [costs, setCosts] = useState<Array<{ label: string; amount: string }>>([{ label: 'Entrada', amount: '' }]);
  const [admins, setAdmins] = useState<string[]>(['']);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    const baseCosts = [];
    for (const cost of costs) {
      if (!cost.label.trim() && !cost.amount.trim()) continue;
      const amountCents = parseArsToCents(cost.amount);
      if (!cost.label.trim() || amountCents === null) {
        setError('Cada costo base necesita nombre y un monto en pesos.');
        return;
      }
      baseCosts.push({ label: cost.label.trim(), amountCents });
    }
    const adminEmails = admins.map((email) => email.trim()).filter(Boolean);
    setBusy(true);
    try {
      const created = await api<EventDetail>('/events', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          placeName,
          address,
          mapUrl: mapUrl.trim() || undefined,
          latitude: latitude.trim() ? Number(latitude) : undefined,
          longitude: longitude.trim() ? Number(longitude) : undefined,
          startsOn,
          endsOn,
          baseCosts,
          adminEmails,
        }),
      });
      router.push(`/e/${created.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div>
        <p className="kicker">01 · Nuevo</p>
        <h1>Armar el campamento</h1>
        <p className="lede">Quien lo crea queda como dueño. Solo el dueño puede sumar o sacar admins.</p>
      </div>

      <section className="panel stack">
        <h2>Datos</h2>
        <label className="field">
          <span>Nombre</span>
          <input value={name} onChange={(ev) => setName(ev.target.value)} required />
        </label>
        <label className="field">
          <span>Descripción</span>
          <textarea value={description} onChange={(ev) => setDescription(ev.target.value)} />
        </label>
      </section>

      <section className="panel stack">
        <h2>Lugar</h2>
        <div className="grid-2">
          <label className="field">
            <span>Nombre del lugar</span>
            <input value={placeName} onChange={(ev) => setPlaceName(ev.target.value)} required />
          </label>
          <label className="field">
            <span>Dirección</span>
            <input value={address} onChange={(ev) => setAddress(ev.target.value)} required />
          </label>
        </div>
        <label className="field">
          <span>Link del mapa</span>
          <input type="url" value={mapUrl} onChange={(ev) => setMapUrl(ev.target.value)} placeholder="https://" />
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Latitud</span>
            <input value={latitude} onChange={(ev) => setLatitude(ev.target.value)} inputMode="decimal" />
          </label>
          <label className="field">
            <span>Longitud</span>
            <input value={longitude} onChange={(ev) => setLongitude(ev.target.value)} inputMode="decimal" />
          </label>
        </div>
      </section>

      <section className="panel stack">
        <h2>Fechas</h2>
        <div className="grid-2">
          <label className="field">
            <span>Desde</span>
            <input type="date" value={startsOn} onChange={(ev) => setStartsOn(ev.target.value)} required />
          </label>
          <label className="field">
            <span>Hasta</span>
            <input type="date" value={endsOn} onChange={(ev) => setEndsOn(ev.target.value)} required />
          </label>
        </div>
      </section>

      <section className="panel stack">
        <h2>Costos base</h2>
        <p className="muted">Entrada, estacionamiento, seguro. Se suman al total y, si no decís otra cosa, se toman como pagados por vos.</p>
        {costs.map((cost, index) => (
          <div className="grid-2" key={index}>
            <label className="field">
              <span>Concepto</span>
              <input
                value={cost.label}
                onChange={(ev) => setCosts(costs.map((row, i) => (i === index ? { ...row, label: ev.target.value } : row)))}
              />
            </label>
            <label className="field">
              <span>Monto ARS</span>
              <input
                value={cost.amount}
                inputMode="decimal"
                placeholder="45.000"
                onChange={(ev) => setCosts(costs.map((row, i) => (i === index ? { ...row, amount: ev.target.value } : row)))}
              />
            </label>
          </div>
        ))}
        <div className="row">
          <button className="btn secondary" type="button" onClick={() => setCosts([...costs, { label: '', amount: '' }])}>
            Agregar costo
          </button>
          {costs.length > 1 ? (
            <button className="btn ghost" type="button" onClick={() => setCosts(costs.slice(0, -1))}>
              Quitar último
            </button>
          ) : null}
        </div>
      </section>

      <section className="panel stack">
        <h2>Admins</h2>
        <p className="muted">Por email. Pueden organizar el evento, pero no pueden agregar ni sacar otros admins.</p>
        {admins.map((email, index) => (
          <label className="field" key={index}>
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(ev) => setAdmins(admins.map((row, i) => (i === index ? ev.target.value : row)))}
            />
          </label>
        ))}
        <button className="btn secondary" type="button" onClick={() => setAdmins([...admins, ''])}>
          Agregar admin
        </button>
      </section>

      {error ? <p className="error">{error}</p> : null}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? 'Creando…' : 'Crear campamento'}
      </button>
    </form>
  );
}

export default function NuevoPage() {
  return (
    <Authed>
      <CreateForm />
    </Authed>
  );
}
