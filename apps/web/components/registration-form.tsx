'use client';

import { FormEvent, useEffect, useState } from 'react';
import { EventDetail, Registration, RegistrationPayload, RegistrationStatus } from '../lib/types';

export function RegistrationForm({
  event,
  initial,
  defaults,
  submitLabel,
  locked,
  showStatus,
  onSubmit,
}: {
  event: EventDetail;
  initial?: Registration | null;
  defaults?: { parentName: string; email: string };
  submitLabel: string;
  locked?: boolean;
  showStatus?: boolean;
  onSubmit: (payload: RegistrationPayload) => Promise<void>;
}) {
  const [parentName, setParentName] = useState(initial?.parentName ?? defaults?.parentName ?? '');
  const [email, setEmail] = useState(initial?.email ?? defaults?.email ?? '');
  const [children, setChildren] = useState<string[]>(initial?.children.map((child) => child.name) ?? ['']);
  const [purchases, setPurchases] = useState<string[]>(initial?.purchases.map((item) => item.id) ?? []);
  const [activities, setActivities] = useState<string[]>(initial?.activities.map((item) => item.id) ?? []);
  const [alias, setAlias] = useState(initial?.bankAlias ?? '');
  const [status, setStatus] = useState<RegistrationStatus>(initial?.status ?? 'ACTIVE');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initial) return;
    setParentName(initial.parentName);
    setEmail(initial.email);
    setChildren(initial.children.map((child) => child.name));
    setPurchases(initial.purchases.map((item) => item.id));
    setActivities(initial.activities.map((item) => item.id));
    setAlias(initial.bankAlias ?? '');
    setStatus(initial.status);
  }, [initial]);

  function toggle(list: string[], id: string, setList: (next: string[]) => void) {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    const names = children.map((name) => name.trim()).filter(Boolean);
    if (!parentName.trim()) {
      setError('Falta el nombre del adulto.');
      return;
    }
    if (!names.length) {
      setError('Agregá al menos un hijo.');
      return;
    }
    if (purchases.length && alias.trim().length < 4) {
      setError('Si te encargás de compras, cargá un alias o CBU.');
      return;
    }
    setBusy(true);
    try {
      await onSubmit({
        parentName: parentName.trim(),
        email: email.trim(),
        children: names,
        purchaseItemIds: purchases,
        activityIds: activities,
        bankAlias: alias.trim() || undefined,
        status: showStatus ? status : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="grid-2">
        <label className="field">
          <span>Adulto</span>
          <input value={parentName} onChange={(ev) => setParentName(ev.target.value)} disabled={locked} required />
        </label>
        <label className="field">
          <span>Email de contacto</span>
          <input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} disabled={locked} required />
        </label>
      </div>

      <div className="field">
        <span>Hijos</span>
        <div className="stack">
          {children.map((name, index) => (
            <div className="row" key={index}>
              <input
                value={name}
                aria-label={`Hijo ${index + 1}`}
                onChange={(ev) => setChildren(children.map((item, i) => (i === index ? ev.target.value : item)))}
                disabled={locked}
              />
              {children.length > 1 ? (
                <button
                  className="btn ghost"
                  type="button"
                  disabled={locked}
                  onClick={() => setChildren(children.filter((_, i) => i !== index))}
                >
                  Quitar
                </button>
              ) : null}
            </div>
          ))}
          <button className="btn secondary" type="button" disabled={locked} onClick={() => setChildren([...children, ''])}>
            Agregar hijo
          </button>
        </div>
        <small>Una familia es un adulto con uno o más hijos. La cuota es una sola, no importa cuántos vengan.</small>
      </div>

      <div className="grid-2">
        <fieldset className="field">
          <span>Me encargo de comprar</span>
          {event.purchaseItems.length === 0 ? (
            <small>Todavía no hay ítems cargados.</small>
          ) : (
            <div className="check-list">
              {event.purchaseItems.map((item) => (
                <label key={item.id}>
                  <input
                    type="checkbox"
                    checked={purchases.includes(item.id)}
                    disabled={locked}
                    onChange={() => toggle(purchases, item.id, setPurchases)}
                  />
                  <span>
                    {item.name}
                    {item.notes ? <small style={{ display: 'block' }}>{item.notes}</small> : null}
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <fieldset className="field">
          <span>Me encargo de una actividad</span>
          {event.activities.length === 0 ? (
            <small>Todavía no hay actividades cargadas.</small>
          ) : (
            <div className="check-list">
              {event.activities.map((activity) => (
                <label key={activity.id}>
                  <input
                    type="checkbox"
                    checked={activities.includes(activity.id)}
                    disabled={locked}
                    onChange={() => toggle(activities, activity.id, setActivities)}
                  />
                  <span>
                    {activity.name}
                    {activity.description ? <small style={{ display: 'block' }}>{activity.description}</small> : null}
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      </div>

      <label className="field">
        <span>Alias o CBU para el reintegro</span>
        <input
          value={alias}
          onChange={(ev) => setAlias(ev.target.value)}
          disabled={locked}
          placeholder="ana.perez.mp"
          autoComplete="off"
        />
        <small>Obligatorio si marcaste alguna compra. Lo ve quien te tiene que transferir.</small>
      </label>

      {showStatus ? (
        <label className="field">
          <span>Estado</span>
          <select value={status} disabled={locked} onChange={(ev) => setStatus(ev.target.value as RegistrationStatus)}>
            <option value="ACTIVE">Activa</option>
            <option value="DROPPED">Baja</option>
          </select>
        </label>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
      <div>
        <button className="btn" type="submit" disabled={locked || busy}>
          {busy ? 'Guardando…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
