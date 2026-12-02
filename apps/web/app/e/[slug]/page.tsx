'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useEvent } from '../../../components/event-context';
import { formatArs, isStaff } from '../../../lib/money';

export default function EventHomePage() {
  const { event } = useEvent();
  const [copied, setCopied] = useState(false);
  if (!event) return null;
  const staff = isStaff(event.viewer.role);
  const base = event.baseCosts.reduce((sum, cost) => sum + cost.amountCents, 0);
  const link = typeof window !== 'undefined' ? `${window.location.origin}/e/${event.slug}/registro` : `/e/${event.slug}/registro`;

  return (
    <div className="stack">
      {event.description ? <p className="lede">{event.description}</p> : null}
      <div className="grid-3">
        <div className="stat">
          <span className="muted">Familias activas</span>
          <b>{event.summary.activeFamilies}</b>
        </div>
        <div className="stat">
          <span className="muted">Chicos</span>
          <b>{event.summary.children}</b>
        </div>
        <div className="stat">
          <span className="muted">Costos base</span>
          <b>{formatArs(base)}</b>
        </div>
      </div>
      <section className="panel stack">
        <h2>Lugar</h2>
        <p>
          <strong>{event.placeName}</strong>
          <br />
          {event.address}
        </p>
        {event.mapUrl ? (
          <a href={event.mapUrl} target="_blank" rel="noreferrer">
            Abrir mapa
          </a>
        ) : null}
        {event.latitude != null && event.longitude != null ? (
          <p className="muted">
            {event.latitude}, {event.longitude}
          </p>
        ) : null}
        <p className="muted">Organiza {event.owner.name}.</p>
      </section>
      <section className="panel stack">
        <h2>Costos base</h2>
        {event.baseCosts.length === 0 ? <p className="muted">Todavía no hay.</p> : null}
        {event.baseCosts.map((cost) => (
          <div className="spread" key={cost.id}>
            <span>
              {cost.label}
              <br />
              <small className="muted">{cost.paidBy ? `Lo pagó ${cost.paidBy.name}` : 'Se le asigna al dueño'}</small>
            </span>
            <span className="num">{formatArs(cost.amountCents)}</span>
          </div>
        ))}
      </section>
      <div className="row">
        <Link className="btn" href={`/e/${event.slug}/registro`}>
          {event.viewer.registration ? 'Ver mi inscripción' : 'Inscribir a mi familia'}
        </Link>
        {staff ? (
          <button
            className="btn secondary"
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              setCopied(true);
            }}
          >
            {copied ? 'Link copiado' : 'Copiar link de inscripción'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
