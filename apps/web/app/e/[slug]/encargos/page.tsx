'use client';

import { useEffect, useState } from 'react';
import { useEvent } from '../../../../components/event-context';
import { api } from '../../../../lib/api';
import { isStaff } from '../../../../lib/money';
import { Registration } from '../../../../lib/types';

export default function EncargosPage() {
  const { event } = useEvent();
  const [rows, setRows] = useState<Registration[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!event || !isStaff(event.viewer.role)) return;
    api<Registration[]>(`/events/${event.slug}/registrations`)
      .then(setRows)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Error'));
  }, [event]);

  if (!event) return null;
  if (!isStaff(event.viewer.role)) return <p>Los encargos los ve la organización.</p>;

  const active = rows.filter((row) => row.status === 'ACTIVE');
  const droppedNotes = rows.filter(
    (row) => row.status === 'DROPPED' && (row.purchases.length > 0 || row.activities.length > 0),
  );

  function peopleForPurchase(id: string) {
    return active.filter((row) => row.purchases.some((item) => item.id === id));
  }
  function peopleForActivity(id: string) {
    return active.filter((row) => row.activities.some((item) => item.id === id));
  }

  return (
    <div className="stack">
      <div>
        <p className="kicker">En vez de las dos pestañas</p>
        <h2>Quién se encarga</h2>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="grid-2">
        <section className="panel stack">
          <h3>Compras</h3>
          {event.purchaseItems.length === 0 ? <p className="muted">Cargá ítems en Ajustes.</p> : null}
          {event.purchaseItems.map((item) => {
            const people = peopleForPurchase(item.id);
            return (
              <div key={item.id}>
                <strong>{item.name}</strong>
                {item.notes ? <div className="muted">{item.notes}</div> : null}
                {people.length === 0 ? (
                  <div className="chip">Nadie</div>
                ) : (
                  <div className="row">
                    {people.map((person) => (
                      <span className="chip" key={person.id}>
                        {person.parentName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
        <section className="panel stack">
          <h3>Actividades</h3>
          {event.activities.length === 0 ? <p className="muted">Cargá actividades en Ajustes.</p> : null}
          {event.activities.map((activity) => {
            const people = peopleForActivity(activity.id);
            return (
              <div key={activity.id}>
                <strong>{activity.name}</strong>
                {activity.description ? <div className="muted">{activity.description}</div> : null}
                {people.length === 0 ? (
                  <div className="chip">Nadie</div>
                ) : (
                  <div className="row">
                    {people.map((person) => (
                      <span className="chip" key={person.id}>
                        {person.parentName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>
      {droppedNotes.length ? (
        <p className="muted">
          De baja, ya no figuran como encargados:{' '}
          {droppedNotes.map((row) => row.parentName).join(', ')}.
        </p>
      ) : null}
    </div>
  );
}
