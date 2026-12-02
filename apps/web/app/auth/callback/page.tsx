'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { safeReturnTo, setToken } from '../../../lib/api';

function Callback() {
  const params = useSearchParams();
  useEffect(() => {
    const token = params.get('token');
    const returnTo = safeReturnTo(params.get('returnTo'));
    if (token) setToken(token);
    window.location.replace(token ? returnTo : '/?error=google');
  }, [params]);
  return <p className="sheet">Entrando…</p>;
}

export default function CallbackPage() {
  return (
    <Suspense fallback={<p className="sheet">Entrando…</p>}>
      <Callback />
    </Suspense>
  );
}
