'use client';

import { useEffect, useState } from 'react';
import { RegistrationForm } from '../../../../components/registration-form';
import { useEvent } from '../../../../components/event-context';
import { api } from '../../../../lib/api';
import { formatArs, isStaff } from '../../../../lib/money';
import { Registration, RegistrationPayload } from '../../../../lib/types';

export default function ParticipantesPage() {
  const { event, reload } = useEvent();
  const [rows, setRows] = useState<Registration[]>([]);
  const [editing, setEditing] = useState<Registration | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function load(slug: string) {
    const data = await api<Registration[]>(`/events/${slug}/registrations`);
    setRows(data);
  }

  useEffect(() => {
    if (!event || !isStaff(event.viewer.role)) return;
    load(event.slug).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Error'));
  }, [event]);

  if (!event) return null;
  const current = event;
  if (!isStaff(current.viewer.role)) return <p>Esta lista es solo para la organización.</p>;

  const filtered = rows.filter((row) => {
    const haystack = `${row.parentName} ${row.children.map((child) => child.name).join(' ')} ${row.email}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  async function save(payload: RegistrationPayload) {
    if (!editing) return;
    const saved = await api<Registration>(`/events/${current.slug}/registrations/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setEditing(saved);
    setMessage('Familia actualizada.');
    await load(current.slug);
    await reload();
  }

  async function remove(row: Registration) {
    if (!confirm(`¿Eliminar a ${row.parentName} y sus compras? No se puede deshacer.`)) return;
    setError(null);
    try {
      await api(`/events/${current.slug}/registrations/${row.id}`, { method: 'DELETE' });
      if (editing?.id === row.id) setEditing(null);
      await load(current.slug);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar');
    }
  }

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <p className="kicker">Planilla</p>
          <h2>Familias</h2>
        </div>
        <label className="field">
          <span>Buscar</span>
          <input value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Nombre" />
        </label>
      </div>
      {message ? <p className="banner">{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      {editing ? (
        <section className="panel stack">
          <div className="spread">
            <h3>Editar {editing.parentName}</h3>
            <button className="btn ghost" type="button" onClick={() => setEditing(null)}>
              Cerrar
            </button>
          </div>
            <RegistrationForm
            event={current}
            initial={editing}
            showStatus
            locked={current.status === 'CLOSED'}
            submitLabel="Guardar familia"
            onSubmit={save}
          />
        </section>
      ) : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Adulto</th>
              <th>Hijos</th>
              <th>Compras</th>
              <th>Actividades</th>
              <th>Alias</th>
              <th>Gastó</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.parentName}</strong>
                  {row.status === 'DROPPED' ? <div className="chip">Baja</div> : null}
                  <div className="muted">{row.email}</div>
                </td>
                <td>{row.children.map((child) => child.name).join(', ') || '—'}</td>
                <td>{row.purchases.map((item) => item.name).join(', ') || '—'}</td>
                <td>{row.activities.map((item) => item.name).join(', ') || '—'}</td>
                <td>{row.bankAlias ? <span className="alias">{row.bankAlias}</span> : '—'}</td>
                <td className="num">{formatArs(row.spentCents)}</td>
                <td>
                  <button className="btn ghost" type="button" onClick={() => setEditing(row)}>
                    Editar
                  </button>
                  <button className="btn ghost" type="button" onClick={() => remove(row)} disabled={current.status === 'CLOSED'}>
                    Eliminar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
