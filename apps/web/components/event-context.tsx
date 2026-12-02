'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatRange, isStaff, roleLabel } from '../lib/money';
import { EventDetail } from '../lib/types';

interface EventState {
  slug: string;
  event: EventDetail | null;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
}

const EventContext = createContext<EventState | null>(null);

export function EventProvider({ slug, children }: { slug: string; children: React.ReactNode }) {
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const data = await api<EventDetail>(`/events/${slug}`);
    setEvent(data);
    setError(null);
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload()
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar el evento');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  return <EventContext.Provider value={{ slug, event, error, loading, reload }}>{children}</EventContext.Provider>;
}

export function useEvent(): EventState {
  const ctx = useContext(EventContext);
  if (!ctx) throw new Error('useEvent fuera del evento');
  return ctx;
}

export function EventFrame({ children }: { children: React.ReactNode }) {
  const { event, error, loading } = useEvent();
  const pathname = usePathname();

  if (loading) return <p className="muted">Cargando el campamento…</p>;
  if (error || !event) return <p className="error">{error ?? 'Evento no encontrado'}</p>;

  const staff = isStaff(event.viewer.role);
  const links = [
    { href: `/e/${event.slug}`, label: 'Resumen' },
    { href: `/e/${event.slug}/registro`, label: 'Registro' },
    ...(staff
      ? [
          { href: `/e/${event.slug}/encargos`, label: 'Encargos' },
          { href: `/e/${event.slug}/participantes`, label: 'Familias' },
        ]
      : []),
    { href: `/e/${event.slug}/gastos`, label: 'Compras' },
    { href: `/e/${event.slug}/liquidacion`, label: 'Liquidación' },
    ...(staff ? [{ href: `/e/${event.slug}/ajustes`, label: 'Ajustes' }] : []),
  ];

  return (
    <div>
      <p className="kicker">{roleLabel(event.viewer.role)}</p>
      <div className="spread">
        <h1>{event.name}</h1>
        {event.status === 'CLOSED' ? <span className="stamp warn">Cerrado</span> : <span className="stamp ok">Abierto</span>}
      </div>
      <p className="hero-meta">
        <span>{event.placeName}</span>
        <span>{formatRange(event.startsOn, event.endsOn)}</span>
      </p>
      <nav className="tabs" aria-label="Secciones del evento">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className={pathname === link.href ? 'on' : ''}>
            {link.label}
          </Link>
        ))}
      </nav>
      {event.status === 'CLOSED' ? (
        <p className="banner">
          El campamento está cerrado: no se pueden cambiar inscripciones ni compras. La liquidación sigue los datos
          congelados. Quien organiza puede reabrirlo.
        </p>
      ) : null}
      {children}
    </div>
  );
}
