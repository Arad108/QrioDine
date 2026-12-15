const BUTTON =
  'h-11 w-11 rounded-xl text-xl font-semibold text-[var(--color-aqua-teal)] hover:bg-white/5 disabled:opacity-30';

export function Stepper({
  name,
  quantity,
  min = 0,
  onChange,
}: {
  name: string;
  quantity: number;
  min?: number;
  onChange: (quantity: number) => void;
}) {
  return (
    <div className="flex shrink-0 items-center rounded-xl border border-white/20">
      <button
        type="button"
        className={BUTTON}
        aria-label={`One less ${name}`}
        disabled={quantity <= min}
        onClick={() => onChange(quantity - 1)}
      >
        −
      </button>
      <span aria-live="polite" className="min-w-6 text-center font-semibold">
        {quantity}
      </span>
      <button
        type="button"
        className={BUTTON}
        aria-label={`One more ${name}`}
        onClick={() => onChange(quantity + 1)}
      >
        +
      </button>
    </div>
  );
}
