'use client';

import { useEffect, useState } from 'react';
import { apiBlob } from '../lib/api';

export function ReceiptView({ fileKey }: { fileKey: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    apiBlob(`/files/${fileKey}`)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileKey]);

  if (!url) return <span className="muted">comprobante</span>;
  if (fileKey.endsWith('.pdf')) {
    return (
      <a href={url} target="_blank" rel="noreferrer">
        Ver PDF
      </a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img className="receipt" src={url} alt="Comprobante de la compra" />
    </a>
  );
}
