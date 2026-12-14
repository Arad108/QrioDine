'use client';

import { useEffect, useState } from 'react';
import { OpeningExperience, type OpeningItem, type OpeningResult } from '@/components/opening';
import { fetchTable, type MenuItem, type TableData } from '@/lib/api';
import type { Family } from '@/lib/reveal/families';
import { createRandom, randomSeed } from '@/lib/reveal/random';
import { eligibleDishes, selectDish } from '@/lib/select-dish';

interface OpeningPreviewProps {
  token: string;
  seed: number | undefined;
  family: Family | undefined;
  dishName: string | undefined;
  debug: boolean;
}

/** Stands in for the main app: loads data, chooses a dish, keeps a throwaway cart. */
export function OpeningPreview({ token, seed, family, dishName, debug }: OpeningPreviewProps) {
  const [table, setTable] = useState<{ data: TableData; dish: MenuItem | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [result, setResult] = useState<OpeningResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchTable(token, controller.signal).then(
      (data) => {
        const wanted = eligibleDishes(data.menu).find(
          (item) => item.name.toLowerCase() === dishName?.toLowerCase(),
        );
        const random = createRandom((seed ?? randomSeed()) ^ 0x5eed);
        setTable({ data, dish: wanted ?? selectDish(data.menu, null, random) });
      },
      (reason: Error) => {
        if (!controller.signal.aborted) setError(reason.message);
      },
    );
    return () => controller.abort();
  }, [token, seed, dishName]);

  if (error) return <p className="p-6">{error}</p>;

  const setQuantity = (item: OpeningItem, quantity: number) =>
    setQuantities((current) => ({ ...current, [item.id]: quantity }));

  return (
    <>
      <OpeningExperience
        restaurant={table?.data.context.restaurant ?? null}
        tableName={table?.data.context.table.name ?? null}
        menu={table?.data.menu ?? null}
        dish={table ? table.dish : undefined}
        cart={{ quantities, onChange: setQuantity }}
        seed={seed}
        family={family}
        debug={debug}
        onFinish={setResult}
      />
      {debug && result && (
        <pre className="fixed inset-x-0 bottom-0 z-40 overflow-x-auto bg-black/90 p-3 text-xs">
          {JSON.stringify({ outcome: result.outcome, family: result.family, ...result.frames })}
        </pre>
      )}
    </>
  );
}
