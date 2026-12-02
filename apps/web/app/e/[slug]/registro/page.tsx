'use client';

import { useEffect, useState } from 'react';
import { RegistrationForm } from '../../../../components/registration-form';
import { useAuth } from '../../../../components/auth-provider';
import { useEvent } from '../../../../components/event-context';
import { api } from '../../../../lib/api';
import { Registration, RegistrationPayload } from '../../../../lib/types';

export default function RegistroPage() {
  const { event, reload } = useEvent();
  const { user } = useAuth();
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!event) return;
    api<{ registration: Registration | null }>(`/events/${event.slug}/registration/me`)
      .then((data) => setRegistration(data.registration))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar'))
      .finally(() => setLoaded(true));
  }, [event]);

  if (!event || !loaded) return <p className="muted">Cargando la inscripción…</p>;
  const locked = event.status === 'CLOSED';

  async function save(payload: RegistrationPayload) {
    if (!event) return;
    const saved = await api<Registration>(`/events/${event.slug}/registration`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setRegistration(saved);
    setMessage('Inscripción guardada.');
    await reload();
  }

  async function dropout() {
    if (!event) return;
    setError(null);
    try {
      const saved = await api<Registration>(`/events/${event.slug}/registration/dropout`, { method: 'POST' });
      setRegistration(saved);
      setMessage('Quedaste de baja. Si habías puesto plata, entra en la liquidación para reintegrarte.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo dar de baja');
    }
  }

  async function reactivate() {
    if (!event) return;
    setError(null);
    try {
      const saved = await api<Registration>(`/events/${event.slug}/registration/reactivate`, { method: 'POST' });
      setRegistration(saved);
      setMessage('Volviste a anotarte.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reactivar');
    }
  }

  return (
    <div className="stack">
      <div>
        <p className="kicker">Inscripción</p>
        <h2>{registration ? 'Tu familia' : 'Anotate'}</h2>
        {registration?.status === 'DROPPED' ? <p className="stamp warn">De baja</p> : null}
      </div>
      {message ? <p className="banner">{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <RegistrationForm
        event={event}
        initial={registration}
        defaults={{ parentName: user?.name ?? '', email: user?.email ?? '' }}
        submitLabel={registration ? 'Guardar cambios' : 'Inscribirme'}
        locked={locked}
        onSubmit={save}
      />
      {registration && !locked ? (
        <div className="row">
          {registration.status === 'ACTIVE' ? (
            <button className="btn secondary" type="button" onClick={dropout}>
              Darme de baja
            </button>
          ) : (
            <button className="btn forest" type="button" onClick={reactivate}>
              Volver a anotarme
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
