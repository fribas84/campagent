'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Logo } from '../components/shell';
import { useAuth } from '../components/auth-provider';
import { ApiError, api, apiUrl, safeReturnTo } from '../lib/api';
import { formatRange } from '../lib/money';
import { PublicEvent } from '../lib/types';

const DEMOS = [
  ['fernando@campamento.test', 'Fernando López', 'Dueño'],
  ['lucia@campamento.test', 'Lucía Fernández', 'Admin'],
  ['ana@campamento.test', 'Ana Pérez', 'Familia'],
  ['martin@campamento.test', 'Martín Gómez', 'Actividades'],
  ['carla@campamento.test', 'Carla Díaz', 'Compras'],
  ['pedro@campamento.test', 'Pedro Ruiz', 'Baja'],
] as const;

function LoginScreen() {
  const { user, ready, loginDev } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = safeReturnTo(params.get('returnTo'));
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(params.get('error') === 'google' ? 'Google no pudo completar el ingreso.' : null);
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<{ google: boolean; devLogin: boolean } | null>(null);
  const [preview, setPreview] = useState<PublicEvent | null>(null);

  useEffect(() => {
    if (ready && user) router.replace(returnTo);
  }, [ready, user, returnTo, router]);

  useEffect(() => {
    api<{ google: boolean; devLogin: boolean }>('/auth/config')
      .then(setConfig)
      .catch((err: unknown) => {
        setConfig({ google: false, devLogin: process.env.NEXT_PUBLIC_AUTH_DEV_LOGIN === 'true' });
        if (err instanceof ApiError) setError(err.message);
      });
  }, []);

  useEffect(() => {
    const match = returnTo.match(/^\/e\/([^/]+)(?:\/|$)/);
    if (!match) return;
    api<PublicEvent>(`/events/${match[1]}/public`)
      .then(setPreview)
      .catch(() => setPreview(null));
  }, [returnTo]);

  async function enter(nextEmail: string, nextName: string) {
    setError(null);
    setBusy(true);
    try {
      await loginDev(nextEmail, nextName);
      router.replace(returnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar');
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    await enter(email, name);
  }

  return (
    <div className="landing">
      <section className="poster">
        <Logo />
        <div>
          <p className="kicker">Campamentos · Argentina</p>
          <h1>El campamento, sin la planilla.</h1>
          <p>
            Familias, compras, actividades y la liquidación al cierre. Una cuota por familia — vengan con un hijo o con
            cuatro.
          </p>
        </div>
        <div className="poster-foot">
          <span>Inscripción</span>
          <span>Encargos</span>
          <span>Liquidación</span>
        </div>
      </section>
      <section className="login-panel">
        <div className="card stack" style={{ width: 'min(440px, 100%)' }}>
          <h2>Entrar</h2>
          {preview ? (
            <p className="banner">
              Te estás anotando en <strong>{preview.name}</strong>
              <br />
              <span className="muted">
                {preview.placeName} · {formatRange(preview.startsOn, preview.endsOn)}
              </span>
            </p>
          ) : (
            <p className="muted">Con la cuenta de Google de la familia. En local también podés usar el ingreso de desarrollo.</p>
          )}
          <a className={`btn forest ${config && !config.google ? 'disabled' : ''}`} href={config?.google ? `${apiUrl('/auth/google')}?returnTo=${encodeURIComponent(returnTo)}` : undefined} aria-disabled={!config?.google} onClick={(ev) => { if (!config?.google) ev.preventDefault(); }}>
            Continuar con Google
          </a>
          {config && !config.google ? <small className="muted">Google SSO no está configurado en este entorno.</small> : null}

          {config?.devLogin ? (
            <>
              <p className="kicker" style={{ marginTop: 8 }}>
                Solo desarrollo
              </p>
              <form className="stack" onSubmit={onSubmit}>
                <label className="field">
                  <span>Nombre</span>
                  <input value={name} onChange={(ev) => setName(ev.target.value)} required minLength={2} />
                </label>
                <label className="field">
                  <span>Email</span>
                  <input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} required />
                </label>
                <button className="btn secondary" type="submit" disabled={busy}>
                  {busy ? 'Entrando…' : 'Entrar sin Google'}
                </button>
              </form>
              <div className="demos">
                {DEMOS.map(([demoEmail, demoName, label]) => (
                  <button key={demoEmail} type="button" disabled={busy} onClick={() => enter(demoEmail, demoName)}>
                    <strong>{label}</strong>
                    <span>{demoEmail}</span>
                  </button>
                ))}
              </div>
              <small className="muted">Estos usuarios salen del seed. En producción este bloque no existe.</small>
            </>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
        </div>
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<p className="sheet">Cargando…</p>}>
      <LoginScreen />
    </Suspense>
  );
}
