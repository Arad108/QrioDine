import { GuestExperience } from '@/components/GuestExperience';
import { isFamily } from '@/lib/reveal/families';

interface PageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** ?seed=123&motion=vortex replays a run; ?debug=1 shows the seed, motion and frame times. */
export default async function TablePage({ params, searchParams }: PageProps) {
  const { token } = await params;
  const { seed, motion, debug } = await searchParams;
  return (
    <GuestExperience
      token={token}
      seed={typeof seed === 'string' && /^\d{1,10}$/.test(seed) ? Number(seed) : undefined}
      family={typeof motion === 'string' && isFamily(motion) ? motion : undefined}
      debug={debug === '1'}
    />
  );
}
