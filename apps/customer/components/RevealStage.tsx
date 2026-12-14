'use client';

import { useEffect, useRef, useState } from 'react';
import type { DishAsset } from '@/lib/reveal/dish';
import type { RevealEngine, RevealStats } from '@/lib/reveal/engine';
import { chooseMotion, type Family } from '@/lib/reveal/families';
import { layoutQr } from '@/lib/reveal/qr-layout';
import { CUBES_PER_MODULE, maxPixelRatio } from '@/lib/reveal/quality';
import { createRandom } from '@/lib/reveal/random';
import type { Beat } from '@/lib/reveal/timeline';

export interface RevealResult {
  /** Where the dish ended up on screen; null if the reveal was skipped or could not run. */
  dishRect: DOMRect | null;
  stats: RevealStats | null;
  motion: Family | null;
}

interface RevealStageProps {
  url: string;
  seed: number;
  family: Family | undefined;
  debug: boolean;
  dish: DishAsset | null;
  restaurantName: string | null;
  dishName: string | null;
  onFinish: (result: RevealResult) => void;
}

export function RevealStage(props: RevealStageProps) {
  const { url, seed, family, debug, dish, restaurantName, dishName } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<RevealEngine | null>(null);
  const [beat, setBeat] = useState<Beat>('qr');
  const finishRef = useRef(props.onFinish);
  finishRef.current = props.onFinish;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let created: RevealEngine | null = null;
    const giveUp = () => finishRef.current({ dishRect: null, stats: null, motion: null });

    // Three.js loads separately so the page itself, and Skip, work immediately.
    import('@/lib/reveal/engine')
      .then(({ RevealEngine }) => {
        if (disposed) return;
        const random = createRandom(seed);
        const motion = chooseMotion(random, family);
        created = new RevealEngine({
          canvas,
          qr: layoutQr(url, CUBES_PER_MODULE),
          motion,
          random,
          maxPixelRatio: maxPixelRatio(),
          onBeat: (next) => {
            setBeat(next);
            if (next !== 'done' || !created) return;
            finishRef.current({
              dishRect: created.dishRect(),
              stats: created.stats(),
              motion: motion.family,
            });
          },
          onAbort: giveUp,
        });
        if (debug) Object.assign(window, { qriodineReveal: created });
        created.start();
        setEngine(created);
      })
      .catch(() => {
        if (!disposed) giveUp(); // no WebGL, or the chunk failed to load
      });

    return () => {
      disposed = true;
      created?.dispose();
      setEngine(null);
    };
  }, [url, seed, family, debug]);

  useEffect(() => {
    if (engine && dish) engine.setDish(dish);
  }, [engine, dish]);

  const named = beat === 'brand' || beat === 'done';
  return (
    <div className="fixed inset-0 z-10 bg-[#0c0a09]">
      <canvas ref={canvasRef} className="h-full w-full" aria-hidden />

      <p className="pointer-events-none absolute inset-x-0 top-[max(1.5rem,env(safe-area-inset-top))] text-center font-heading text-base font-medium tracking-tight opacity-70">
        Qrio<span className="text-[var(--color-qrio-teal)]">Dine</span>
      </p>

      <div
        className={`pointer-events-none absolute inset-x-6 top-[68%] text-center transition-all duration-500 ease-out ${
          named ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        }`}
      >
        <p className="font-heading text-[1.75rem] font-semibold leading-tight [text-wrap:balance]">
          {restaurantName}
        </p>
        {dishName && <p className="mt-2 text-sm text-[var(--color-champagne)]">{dishName}</p>}
      </div>

      <button
        type="button"
        onClick={() => finishRef.current({ dishRect: null, stats: null, motion: null })}
        className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 h-11 -translate-x-1/2 rounded-full px-5 text-sm text-[var(--color-soft-gray)] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-qrio-teal)]"
      >
        Skip to menu
      </button>
    </div>
  );
}
