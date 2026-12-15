'use client';

import { useState } from 'react';

export interface Bar {
  key: string;
  /** Under the axis. Only as many as fit are shown. */
  label: string;
  /** In the tooltip and for screen readers. */
  title: string;
  value: number;
}

/** The smallest 1, 2 or 5 × 10ⁿ step that covers `max` in four or fewer steps. */
function niceStep(max: number): number {
  const rough = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((multiple) => multiple * power).find((step) => step >= rough)!;
}

/** One series, so one colour and no legend: the card's title says what it shows. */
export function BarChart({
  bars,
  format,
  axisFormat,
}: {
  bars: Bar[];
  format: (value: number) => string;
  axisFormat: (value: number) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...bars.map(({ value }) => value));
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => index * step);
  const labelEvery = Math.ceil(bars.length / 8);
  const shown = active === null ? null : bars[active];

  return (
    <div className="flex text-xs text-[var(--color-soft-gray)]">
      <div aria-hidden className="relative mr-3 h-52 w-12 shrink-0 text-right tabular-nums">
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute right-0 translate-y-1/2 leading-none"
            style={{ bottom: `${(tick / top) * 100}%` }}
          >
            {axisFormat(tick)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-52" onPointerLeave={() => setActive(null)}>
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 border-t border-white/10"
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <ul className="absolute inset-0 flex gap-[2px]">
            {bars.map((bar, index) => (
              <li
                key={bar.key}
                tabIndex={0}
                aria-label={`${bar.title}: ${format(bar.value)}`}
                onPointerEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className="flex h-full min-w-0 flex-1 items-end justify-center rounded-sm focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/60"
              >
                <span
                  className="w-full max-w-[24px] rounded-t-[4px] bg-[#009E97]"
                  style={{
                    height: `${(bar.value / top) * 100}%`,
                    filter: active === index ? 'brightness(1.3)' : undefined,
                  }}
                />
              </li>
            ))}
          </ul>
          {shown && active !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded-lg bg-[var(--color-midnight-navy)] px-3 py-2 shadow-xl"
              style={{
                left: `${((active + 0.5) / bars.length) * 100}%`,
                // Leans inwards near the edges, so it never leaves the card.
                transform: `translateX(-${((active + 0.5) / bars.length) * 100}%)`,
              }}
            >
              <span className="block">{shown.title}</span>
              <span className="text-sm font-semibold text-[var(--color-white)]">
                {format(shown.value)}
              </span>
            </div>
          )}
        </div>
        <div aria-hidden className="mt-2 flex gap-[2px]">
          {bars.map((bar, index) => (
            <span key={bar.key} className="flex min-w-0 flex-1 justify-center">
              {index % labelEvery === 0 && <span className="whitespace-nowrap">{bar.label}</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
