'use client';

import { useEffect, useState } from 'react';
import { useEvent } from '../../../../components/event-context';
import { api } from '../../../../lib/api';
import { formatArs, isStaff } from '../../../../lib/money';
import { Settlement } from '../../../../lib/types';

export default function LiquidacionPage() {
  const { event, reload } = useEvent();
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(slug: string) {
    setSettlement(await api<Settlement>(`/events/${slug}/settlement`));
  }

  useEffect(() => {
    if (!event) return;
    load(event.slug).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Error'));
  }, [event]);

  if (!event || !settlement) return error ? <p className="error">{error}</p> : <p className="muted">Calculando…</p>;

  const staff = isStaff(event.viewer.role);
  const mine = settlement.parties[0];

  async function setStatus(action: 'close' | 'reopen') {
    setBusy(true);
    setError(null);
    try {
      await api(`/events/${event!.slug}/${action}`, { method: 'POST' });
      await reload();
      await load(event!.slug);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <p className="kicker">{settlement.scope === 'full' ? 'Vista de organización' : 'Tu parte'}</p>
          <h2>Liquidación</h2>
        </div>
        {settlement.reconciliation.balanced ? <span className="stamp ok">Cierra en cero</span> : <span className="stamp warn">No cierra</span>}
      </div>
      <p className="lede">
        El total es costos base más compras. Se divide en partes iguales entre las familias activas: un hijo o varios
        pagan la misma cuota. Las bajas no entran al reparto; si ya habían pagado algo, se les devuelve.
      </p>
      <div className="grid-3">
        <div className="stat">
          <span className="muted">Total</span>
          <b>{formatArs(settlement.totalCents)}</b>
          <small className="muted">
            base {formatArs(settlement.baseCostsCents)} + compras {formatArs(settlement.expensesCents)}
          </small>
        </div>
        <div className="stat">
          <span className="muted">Familias</span>
          <b>{settlement.familyCount}</b>
        </div>
        <div className="stat">
          <span className="muted">Cuota</span>
          <b>{settlement.familyCount ? formatArs(settlement.baseShareCents) : '—'}</b>
          {settlement.remainderCents > 0 ? (
            <small className="muted">{settlement.remainderCents} centavo{settlement.remainderCents === 1 ? '' : 's'} de ajuste</small>
          ) : null}
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {settlement.scope === 'own' && mine ? (
        <section className="panel">
          <h3>Tu saldo</h3>
          <p>
            Pagaste <span className="num">{formatArs(mine.paidCents)}</span>, tu cuota es{' '}
            <span className="num">{formatArs(mine.shareCents)}</span>.
          </p>
          <p className={mine.balanceCents >= 0 ? 'pos' : 'neg'}>
            {mine.balanceCents > 0
              ? `Te tienen que devolver ${formatArs(mine.balanceCents)}.`
              : mine.balanceCents < 0
                ? `Tenés que transferir ${formatArs(-mine.balanceCents)}.`
                : 'Estás al día.'}
          </p>
        </section>
      ) : null}
      {settlement.scope === 'own' && !mine ? <p className="muted">Todavía no entrás en la liquidación.</p> : null}
      {settlement.scope === 'full' ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Quién</th>
                <th>Pagó</th>
                <th>Cuota</th>
                <th>Saldo</th>
              </tr>
            </thead>
            <tbody>
              {settlement.parties.map((party) => (
                <tr key={party.id}>
                  <td data-label="Quién">
                    <strong>{party.name}</strong>
                    <div className="muted">{party.kind === 'external' ? 'Pagó y no está inscripto' : party.sharesCost ? 'Familia' : 'Baja'}</div>
                    {party.bankAlias ? <span className="alias">{party.bankAlias}</span> : null}
                  </td>
                  <td data-label="Pagó" className="num">{formatArs(party.paidCents)}</td>
                  <td data-label="Cuota" className="num">{formatArs(party.shareCents)}</td>
                  <td data-label="Saldo" className={`num ${party.balanceCents > 0 ? 'pos' : party.balanceCents < 0 ? 'neg' : ''}`}>
                    {formatArs(party.balanceCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">Saldo positivo: hay que devolverle. Negativo: tiene que transferir.</p>
        </div>
      ) : null}
      <section>
        <h3>Transferencias</h3>
        {settlement.transfers.length === 0 ? <p className="muted">No hace falta mover plata.</p> : null}
        {settlement.transfers.map((transfer, index) => (
          <div className="transfer" key={`${transfer.fromName}-${transfer.toName}-${index}`}>
            <div>
              <strong>{transfer.fromName}</strong> le transfiere a <strong>{transfer.toName}</strong>
              <div>
                {transfer.toBankAlias ? (
                  <button
                    className="alias"
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(transfer.toBankAlias ?? '');
                      setCopied(transfer.toBankAlias);
                    }}
                  >
                    {transfer.toBankAlias}
                    {copied === transfer.toBankAlias ? ' · copiado' : ''}
                  </button>
                ) : (
                  <span className="muted">sin alias cargado</span>
                )}
              </div>
            </div>
            <span className="num">{formatArs(transfer.amountCents)}</span>
          </div>
        ))}
      </section>
      {staff ? (
        <div className="row">
          {event.status === 'OPEN' ? (
            <button className="btn" type="button" disabled={busy} onClick={() => setStatus('close')}>
              Cerrar campamento
            </button>
          ) : (
            <button className="btn secondary" type="button" disabled={busy} onClick={() => setStatus('reopen')}>
              Reabrir
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
