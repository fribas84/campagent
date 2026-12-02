'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Authed } from '../../components/shell';
import { api } from '../../lib/api';
import { formatRange, roleLabel } from '../../lib/money';
import { EventListItem } from '../../lib/types';

function List() {
  const [events, setEvents] = useState<EventListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<EventListItem[]>('/events')
      .then(setEvents)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudieron cargar los eventos'));
  }, []);

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <p className="kicker">Mis campamentos</p>
          <h1>Eventos</h1>
        </div>
        <Link className="btn" href="/eventos/nuevo">
          Crear evento
        </Link>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {events && events.length === 0 ? (
        <div className="panel">
          <h2>Todavía no hay ninguno.</h2>
          <p>Creá el campamento y pasale el link de inscripción a las familias. Si corriste el seed, entrá como Fernando.</p>
        </div>
      ) : null}
      <div className="event-list">
        {events?.map((event) => (
          <Link key={event.id} className="ticket" href={`/e/${event.slug}`}>
            <div className="spread">
              <strong>{event.name}</strong>
              <span className={event.status === 'CLOSED' ? 'stamp warn' : 'stamp ok'}>
                {event.status === 'CLOSED' ? 'Cerrado' : 'Abierto'}
              </span>
            </div>
            <p className="muted">
              {event.placeName} · {formatRange(event.startsOn, event.endsOn)}
            </p>
            <div className="row">
              <span className="chip">{roleLabel(event.role)}</span>
              {event.registrationStatus === 'DROPPED' ? <span className="chip">Baja</span> : null}
              {event.registrationStatus === 'ACTIVE' ? <span className="chip">Inscripto</span> : null}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function EventosPage() {
  return (
    <Authed>
      <List />
    </Authed>
  );
}
