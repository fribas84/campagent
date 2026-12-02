'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from './auth-provider';

export function Logo() {
  return (
    <span className="brand">
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M8 42 L32 14 L56 42" fill="none" stroke="#F3ECDF" strokeWidth="5" />
        <path d="M16 42 H48 V52 H16 Z" fill="#E6B15A" />
        <path d="M28 52 V42 H36 V52" fill="#D85A32" />
      </svg>
      <span>
        campagent
        <small>cuaderno de campamento</small>
      </span>
    </span>
  );
}

export function Authed({ children }: { children: React.ReactNode }) {
  const { user, ready, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !user) {
      router.replace(`/?returnTo=${encodeURIComponent(pathname)}`);
    }
  }, [ready, user, pathname, router]);

  if (!ready || !user) return <p className="sheet muted">Cargando…</p>;

  return (
    <>
      <header className="topbar">
        <Link href="/eventos" aria-label="campagent, ir a mis eventos">
          <Logo />
        </Link>
        <span className="spacer" />
        <span className="who">{user.name}</span>
        <button className="btn secondary" type="button" onClick={logout}>
          Salir
        </button>
      </header>
      <main className="sheet">{children}</main>
    </>
  );
}
