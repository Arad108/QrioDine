'use client';

import { useEffect, useRef, useState } from 'react';
import { chooseMotion, type Family } from '@/lib/reveal/families';
import { createRandom } from '@/lib/reveal/random';
import type { OpeningEngine } from './engine/engine';
import { LOGO_SRC } from './engine/logo';
import { chooseQuality } from './engine/quality';
import type { Beat } from './engine/timeline';
import type { OpeningOutcome, OpeningResult } from './types';
import type { DishState } from './useDish';

interface OpeningStageProps {
  seed: number;
  family?: Family | undefined;
  /** Exposes the engine as window.qriodineOpening, for scrubbing and screenshots. */
  debug?: boolean;
  dish: DishState;
  restaurantName: string | null;
  dishName: string | null;
  onFinish: (result: OpeningResult) => void;
}

async function loadLogo(): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = LOGO_SRC;
  await image.decode();
  return image;
}

/** Acts 1 and 2: ingredients to logo to dish. Covers the page until it calls onFinish once. */
export function OpeningStage({ seed, family, debug = false, dish, ...rest }: OpeningStageProps) {
  const { restaurantName, dishName } = rest;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nameRef = useRef<HTMLParagraphElement>(null);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(rest.onFinish);
  onFinishRef.current = rest.onFinish;
  const [engine, setEngine] = useState<OpeningEngine | null>(null);
  const [beat, setBeat] = useState<Beat>('brand');

  const finishEarly = (outcome: OpeningOutcome) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinishRef.current({ outcome, dishRect: null, nameRect: null, family: null, frames: null });
  };
  const finishEarlyRef = useRef(finishEarly);
  finishEarlyRef.current = finishEarly;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let created: OpeningEngine | null = null;
    finishedRef.current = false;

    // Three.js loads separately, so the page and Skip work immediately.
    Promise.all([import('./engine/engine'), loadLogo()])
      .then(async ([{ OpeningEngine }, logo]) => {
        if (disposed) return;
        const random = createRandom(seed);
        const motion = chooseMotion(random, family);
        const current = new OpeningEngine({
          canvas,
          logo,
          motion,
          random,
          quality: chooseQuality(),
          onBeat: (next) => {
            setBeat(next);
            if (next !== 'done' || finishedRef.current) return;
            finishedRef.current = true;
            const { frames: count, ...timing } = current.stats();
            onFinishRef.current({
              outcome: 'completed',
              dishRect: current.dishRect(),
              nameRect: nameRef.current?.getBoundingClientRect() ?? null,
              family: motion.family,
              frames: { count, ...timing },
            });
          },
          onAbort: () => finishEarlyRef.current('unavailable'),
        });
        created = current;
        if (debug) Object.assign(window, { qriodineOpening: current });
        setEngine(current);
        await current.start();
      })
      .catch(() => {
        if (!disposed) finishEarlyRef.current('unavailable'); // no WebGL, or a download failed
      });

    return () => {
      disposed = true;
      created?.dispose();
      setEngine(null);
    };
  }, [seed, family, debug]);

  useEffect(() => {
    if (engine && dish.status === 'ready') engine.setDish(dish.asset);
  }, [engine, dish]);

  // Without a dish there is nothing for the logo to become: go from the logo to the menu.
  const noDish = dish.status === 'none' && beat !== 'brand';
  useEffect(() => {
    if (noDish) finishEarlyRef.current('no-dish');
  }, [noDish]);

  const named = beat === 'name' || beat === 'done';
  return (
    <div className="fixed inset-0 z-10 bg-[#030b10]" role="region" aria-label="Opening animation">
      <canvas ref={canvasRef} className="h-full w-full" aria-hidden />

      <div
        className={`pointer-events-none absolute inset-x-6 top-[68%] text-center transition-[opacity,transform] duration-300 ease-out ${
          named ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
      >
        <p
          ref={nameRef}
          className="mx-auto w-fit font-heading text-[1.75rem] font-semibold leading-tight [text-wrap:balance]"
        >
          {restaurantName}
        </p>
        {dishName && <p className="mt-2 text-sm text-[var(--color-champagne)]">{dishName}</p>}
      </div>

      <button
        type="button"
        onClick={() => finishEarly('skipped')}
        className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 h-11 -translate-x-1/2 rounded-full px-5 text-sm text-[var(--color-soft-gray)] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-qrio-teal)]"
      >
        Skip to menu
      </button>
    </div>
  );
}
