'use client';

import { useCallback, useEffect, useState } from 'react';
import { LOGO_MARK_SRC } from '@qriodine/ui';
import { ApiError, fetchTable, type MenuItem, type TableData } from '@/lib/api';
import { loadDish, type DishAsset } from '@/lib/reveal/dish';
import type { Family } from '@/lib/reveal/families';
import { createRandom, randomSeed } from '@/lib/reveal/random';
import { selectDish } from '@/lib/select-dish';
import { MenuView } from './MenuView';
import { Notice } from './Notice';
import { RevealStage, type RevealResult } from './RevealStage';

const ERRORS: Record<string, { title: string; message: string }> = {
  QR_INVALID: {
    title: "We don't recognise this QR code",
    message: 'Please scan the code on your table again, or ask a member of staff.',
  },
  QR_REVOKED: {
    title: 'This QR code has been replaced',
    message: 'Please scan the newest code on your table, or ask a member of staff.',
  },
  TABLE_INACTIVE: {
    title: 'This table is not in service',
    message: 'Please ask a member of staff to help you.',
  },
  RESTAURANT_INACTIVE: {
    title: 'This menu is not available right now',
    message: 'Please ask a member of staff for a menu.',
  },
  TOO_MANY_REQUESTS: { title: 'One moment', message: 'Too many scans at once. Try again in a minute.' },
};
const UNKNOWN_ERROR = {
  title: "We couldn't load the menu",
  message: 'Check your connection and try again.',
};
const FINAL_ERRORS = ['QR_INVALID', 'QR_REVOKED', 'TABLE_INACTIVE'];

/** Last featured dish per restaurant. Storage can be blocked; the reveal works without it. */
const lastDish = {
  get: (slug: string): string | null => {
    try {
      return localStorage.getItem(`qriodine:last-dish:${slug}`);
    } catch {
      return null;
    }
  },
  set: (slug: string, id: string): void => {
    try {
      localStorage.setItem(`qriodine:last-dish:${slug}`, id);
    } catch {
      // Private mode: the same dish may simply repeat.
    }
  },
};

interface Featured {
  item: MenuItem | null;
  asset: DishAsset;
}

interface GuestExperienceProps {
  token: string;
  seed: number | undefined;
  family: Family | undefined;
  debug: boolean;
}

export function GuestExperience({ token, seed: fixedSeed, family, debug }: GuestExperienceProps) {
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<TableData | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [featured, setFeatured] = useState<Featured | null>(null);
  /** Set on the client only: whether to animate, with which seed and which URL. */
  const [run, setRun] = useState<{ seed: number; url: string } | null>(null);
  const [result, setResult] = useState<RevealResult | null>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setResult({ dishRect: null, stats: null, motion: null });
    }
    setRun({ seed: fixedSeed ?? randomSeed(), url: `${window.location.origin}/q/${token}` });
  }, [fixedSeed, token]);

  const seed = run?.seed;
  useEffect(() => {
    if (seed === undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    setErrorCode(null);

    void (async () => {
      let table: TableData;
      try {
        table = await fetchTable(token, signal);
      } catch (error) {
        if (!signal.aborted) setErrorCode(error instanceof ApiError ? error.code : 'UNKNOWN');
        return;
      }
      if (signal.aborted) return;
      setData(table);

      const { slug } = table.context.restaurant;
      const previous = fixedSeed === undefined ? lastDish.get(slug) : null;
      const item = selectDish(table.menu, previous, createRandom(seed ^ 0x5eed));
      let next: Featured | null = null;
      if (item?.imageUrl) {
        next = await loadDish(item.imageUrl).then((asset) => ({ item, asset }), () => null);
      }
      // No usable photo: the cubes form the QrioDine mark instead.
      next ??= await loadDish(LOGO_MARK_SRC).then((asset) => ({ item: null, asset }), () => null);
      if (signal.aborted) return;
      if (next?.item) lastDish.set(slug, next.item.id);
      setFeatured(next);
    })();

    return () => controller.abort();
  }, [token, seed, fixedSeed, attempt]);

  const finish = useCallback((next: RevealResult) => setResult((current) => current ?? next), []);

  if (errorCode) {
    const copy = ERRORS[errorCode] ?? UNKNOWN_ERROR;
    const retry = { label: 'Try again', onClick: () => setAttempt((count) => count + 1) };
    return <Notice {...copy} {...(FINAL_ERRORS.includes(errorCode) ? {} : { action: retry })} />;
  }

  if (!result) {
    return run ? (
      <RevealStage
        url={run.url}
        seed={run.seed}
        family={family}
        debug={debug}
        dish={featured?.asset ?? null}
        restaurantName={data?.context.restaurant.name ?? null}
        dishName={featured?.item?.name ?? null}
        onFinish={finish}
      />
    ) : null;
  }

  if (!data) {
    return (
      <p role="status" className="grid min-h-dvh place-items-center text-[var(--color-soft-gray)]">
        Opening the menu…
      </p>
    );
  }

  return (
    <>
      <MenuView
        data={data}
        featured={featured?.item ? { item: featured.item, asset: featured.asset } : null}
        dishFrom={result.dishRect}
      />
      {debug && (
        <pre className="fixed inset-x-0 bottom-0 z-30 overflow-x-auto bg-black/90 p-3 text-xs">
          {JSON.stringify({ seed: run?.seed, ...result, dishRect: undefined, mask: featured?.asset.silhouette.source })}
        </pre>
      )}
    </>
  );
}
