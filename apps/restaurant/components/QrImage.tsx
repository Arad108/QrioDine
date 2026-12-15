'use client';

import { useEffect, useState } from 'react';
import { useSession } from '@qriodine/ui/portal';
import { ME } from '@/lib/types';

/** The QR picture needs a signed-in request, so a plain <img src> cannot load it. */
export function QrImage({
  tableId,
  version,
  label,
  className,
  onReady,
}: {
  tableId: string;
  /** Changes when the code is replaced, so the picture loads again. */
  version: string;
  label: string;
  className?: string;
  onReady?: () => void;
}) {
  const { api } = useSession();
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let isGone = false;
    api.blob(`${ME}/tables/${tableId}/qr-download?format=svg`).then(
      (blob) => {
        if (isGone) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      },
      () => undefined, // the empty square stays; downloading shows the reason
    );
    return () => {
      isGone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, tableId, version]);

  return (
    <span className={`block aspect-square overflow-hidden bg-white ${className ?? ''}`}>
      {src && <img src={src} alt={label} className="h-full w-full" onLoad={onReady} />}
    </span>
  );
}
