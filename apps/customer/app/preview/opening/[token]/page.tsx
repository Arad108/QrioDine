import { notFound } from 'next/navigation';
import { isFamily } from '@/lib/reveal/families';
import { OpeningPreview } from './OpeningPreview';

interface PageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const dynamic = 'force-dynamic';

/**
 * Plays the new opening with a real table's menu, without touching the live /q/<token> page.
 * Off in production unless OPENING_PREVIEW=1. Accepts ?seed=, ?motion=, ?dish= and ?debug=1.
 */
export default async function PreviewPage({ params, searchParams }: PageProps) {
  if (process.env.NODE_ENV === 'production' && process.env.OPENING_PREVIEW !== '1') notFound();
  const { token } = await params;
  const { seed, motion, debug, dish } = await searchParams;
  return (
    <OpeningPreview
      token={token}
      seed={typeof seed === 'string' && /^\d{1,10}$/.test(seed) ? Number(seed) : undefined}
      family={typeof motion === 'string' && isFamily(motion) ? motion : undefined}
      dishName={typeof dish === 'string' ? dish : undefined}
      debug={debug === '1'}
    />
  );
}
