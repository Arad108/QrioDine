'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@qriodine/ui';
import { PAGE_CTAS } from '@/lib/ctas';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-20 text-center">
      <h1 className="font-heading text-2xl font-semibold text-[var(--color-white)]">Something went wrong</h1>
      <p className="mt-3 text-[var(--color-medium-gray)]">We couldn&apos;t load this page. Please try again.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline"><Link href={PAGE_CTAS.notFoundHome.href!}>Back to Home</Link></Button>
        <Button asChild variant="secondary"><Link href="/contact">Contact support</Link></Button>
      </div>
    </section>
  );
}
