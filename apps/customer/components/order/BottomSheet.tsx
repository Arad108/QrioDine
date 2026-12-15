'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** A native dialog: the browser traps focus, closes on Escape and hides the page behind it. */
export function BottomSheet({
  title,
  onClose,
  footer,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Stays in reach while the content scrolls. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-xl overflow-hidden rounded-t-3xl bg-[var(--color-midnight-navy)] p-0 text-[var(--color-white)] backdrop:bg-black/70 open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-center justify-between gap-4 px-5 pb-3 pt-5">
        <h2 className="font-heading text-xl font-semibold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-2xl text-[var(--color-soft-gray)]"
        >
          ×
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">{children}</div>
      {footer && (
        <footer className="shrink-0 border-t border-white/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          {footer}
        </footer>
      )}
    </dialog>
  );
}

export const PRIMARY =
  'flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-[var(--color-qrio-teal)] px-5 font-semibold text-[var(--color-midnight-navy)] transition-transform active:scale-[0.98] disabled:opacity-50';

export const FIELD =
  'h-12 w-full rounded-xl border border-white/15 bg-[var(--color-deep-navy)] px-4 text-base text-[var(--color-white)] placeholder:text-[var(--color-medium-gray)] focus:border-[var(--color-qrio-teal)] focus:outline-none';

export function Stepper({
  name,
  quantity,
  onChange,
}: {
  name: string;
  quantity: number;
  onChange: (quantity: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className="flex h-11 w-28 shrink-0 items-center justify-between rounded-xl border border-[var(--color-qrio-teal)] text-sm font-semibold text-[var(--color-aqua-teal)]"
    >
      <button
        type="button"
        aria-label={`Remove one ${name}`}
        className="h-full w-1/3 text-lg"
        onClick={() => onChange(quantity - 1)}
      >
        −
      </button>
      <span aria-live="polite">{quantity}</span>
      <button
        type="button"
        aria-label={`Add one more ${name}`}
        className="h-full w-1/3 text-lg"
        onClick={() => onChange(quantity + 1)}
      >
        +
      </button>
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-[#f16b6b]/15 px-4 py-3 text-sm text-[#ffb0b0]">
      {children}
    </p>
  );
}
