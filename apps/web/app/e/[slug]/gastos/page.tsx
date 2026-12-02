'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ReceiptView } from '../../../../components/receipt';
import { useEvent } from '../../../../components/event-context';
import { api } from '../../../../lib/api';
import { formatArs, formatDate, isStaff, parseArsToCents } from '../../../../lib/money';
import { Expense, Registration } from '../../../../lib/types';

export default function GastosPage() {
  const { event } = useEvent();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [families, setFamilies] = useState<Registration[]>([]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [purchaseItemId, setPurchaseItemId] = useState('');
  const [registrationId, setRegistrationId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const staff = event ? isStaff(event.viewer.role) : false;

  async function load(slug: string, asStaff: boolean) {
    const [list, regs] = await Promise.all([
      api<Expense[]>(`/events/${slug}/expenses`),
      asStaff ? api<Registration[]>(`/events/${slug}/registrations`) : Promise.resolve([]),
    ]);
    setExpenses(list);
    setFamilies(regs);
  }

  useEffect(() => {
    if (!event) return;
    load(event.slug, isStaff(event.viewer.role)).catch((err: unknown) =>
      setError(err instanceof Error ? err.message : 'Error'),
    );
  }, [event]);

  if (!event) return null;
  const current = event;
  const locked = current.status === 'CLOSED';
  const dropped = current.viewer.registration?.status === 'DROPPED';
  const canAdd = !locked && (staff || (current.viewer.registration && !dropped));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    const amountCents = parseArsToCents(amount);
    if (!description.trim() || amountCents === null) {
      setError('Completá descripción y un monto válido.');
      return;
    }
    if (staff && !editing && !registrationId && !current.viewer.registration) {
      setError('Elegí la familia que pagó.');
      return;
    }
    const body = new FormData();
    body.set('description', description.trim());
    body.set('amountCents', String(amountCents));
    if (purchaseItemId) body.set('purchaseItemId', purchaseItemId);
    if (staff && registrationId) body.set('registrationId', registrationId);
    if (file) body.set('receipt', file);
    setBusy(true);
    try {
      if (editing) {
        await api(`/events/${current.slug}/expenses/${editing.id}`, { method: 'PATCH', body });
      } else {
        await api(`/events/${current.slug}/expenses`, { method: 'POST', body });
      }
      setDescription('');
      setAmount('');
      setPurchaseItemId('');
      setFile(null);
      setEditing(null);
      await load(current.slug, staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  function startEdit(expense: Expense) {
    setEditing(expense);
    setDescription(expense.description);
    setAmount((expense.amountCents / 100).toLocaleString('es-AR', { minimumFractionDigits: 2 }));
    setPurchaseItemId(expense.purchaseItem?.id ?? '');
    setRegistrationId(expense.registration.id);
  }

  async function remove(expense: Expense) {
    if (!confirm('¿Borrar esta compra?')) return;
    setError(null);
    try {
      await api(`/events/${current.slug}/expenses/${expense.id}`, { method: 'DELETE' });
      await load(current.slug, staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar');
    }
  }

  return (
    <div className="stack">
      <div>
        <p className="kicker">{staff ? 'Todas las compras' : 'Mis compras'}</p>
        <h2>Lo que se pagó</h2>
        <p className="muted">El ticket es opcional. Si la compra corresponde a un ítem de la lista, vinculala.</p>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {!event.viewer.registration && !staff ? (
        <p className="banner">Inscribite para poder cargar compras.</p>
      ) : null}
      {dropped && !staff ? <p className="banner">Estás de baja: no podés cargar compras nuevas. Las que ya cargaste siguen en la cuenta.</p> : null}
      {canAdd || editing ? (
        <form className="panel stack" onSubmit={submit}>
          <h3>{editing ? 'Editar compra' : 'Cargar compra'}</h3>
          {staff ? (
            <label className="field">
              <span>Familia que pagó</span>
              <select value={registrationId} onChange={(ev) => setRegistrationId(ev.target.value)} required={!event.viewer.registration}>
                <option value="">{event.viewer.registration ? 'Yo' : 'Elegir'}</option>
                {families.map((family) => (
                  <option key={family.id} value={family.id}>
                    {family.parentName}
                    {family.status === 'DROPPED' ? ' (baja)' : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="grid-2">
            <label className="field">
              <span>Descripción</span>
              <input value={description} onChange={(ev) => setDescription(ev.target.value)} required />
            </label>
            <label className="field">
              <span>Monto ARS</span>
              <input value={amount} onChange={(ev) => setAmount(ev.target.value)} inputMode="decimal" placeholder="18.450,00" required />
            </label>
          </div>
          <label className="field">
            <span>Ítem (opcional)</span>
            <select value={purchaseItemId} onChange={(ev) => setPurchaseItemId(ev.target.value)}>
              <option value="">Sin ítem</option>
              {event.purchaseItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Comprobante (opcional)</span>
            <span className="btn secondary" style={{ width: 'fit-content' }}>
              {file ? file.name : 'Adjuntar ticket'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                hidden
                onChange={(ev) => setFile(ev.target.files?.[0] ?? null)}
              />
            </span>
          </label>
          <div className="row">
            <button className="btn" type="submit" disabled={busy || locked}>
              {busy ? 'Guardando…' : editing ? 'Guardar' : 'Cargar'}
            </button>
            {editing ? (
              <button
                className="btn ghost"
                type="button"
                onClick={() => {
                  setEditing(null);
                  setDescription('');
                  setAmount('');
                  setPurchaseItemId('');
                  setRegistrationId('');
                }}
              >
                Cancelar
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
      <div className="stack">
        {expenses.length === 0 ? <p className="muted">Todavía no hay compras cargadas.</p> : null}
        {expenses.map((expense) => (
          <article className="panel" key={expense.id}>
            <div className="spread">
              <div>
                <strong>{expense.description}</strong>
                <div className="muted">
                  {expense.registration.parentName}
                  {expense.purchaseItem ? ` · ${expense.purchaseItem.name}` : ''} · {formatDate(expense.createdAt)}
                </div>
              </div>
              <span className="num">{formatArs(expense.amountCents)}</span>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              {expense.receiptKey ? <ReceiptView fileKey={expense.receiptKey} /> : null}
              <button className="btn ghost" type="button" onClick={() => startEdit(expense)} disabled={locked}>
                Editar
              </button>
              <button className="btn ghost" type="button" onClick={() => remove(expense)} disabled={locked}>
                Borrar
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
