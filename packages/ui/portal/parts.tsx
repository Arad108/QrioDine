'use client';

import * as React from 'react';
import { cn } from '@qriodine/utils';
import { Button, Dialog, DialogContent, DialogTitle, Input, Select, Textarea } from '../src';
import type { InputProps } from '../src/Input';
import type { SelectProps } from '../src/Select';
import type { TextareaProps } from '../src/Textarea';

export function Page({
  title,
  intro,
  actions,
  children,
}: {
  title: string;
  intro?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-balance">{title}</h1>
          {intro && <p className="mt-1 max-w-prose text-sm text-[var(--color-soft-gray)]">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </main>
  );
}

export function Card({
  title,
  actions,
  className,
  children,
}: {
  title?: string;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn('rounded-2xl bg-[var(--color-deep-navy)] p-5', className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="font-heading text-base font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'teal';
const TONES: Record<Tone, string> = {
  neutral: 'bg-white/10 text-[var(--color-soft-gray)]',
  good: 'bg-[#38C98A]/15 text-[var(--color-success)]',
  warn: 'bg-[#F2B84B]/15 text-[var(--color-warning)]',
  bad: 'bg-[#F16B6B]/15 text-[#FF9B9B]',
  teal: 'bg-[#00C2B8]/15 text-[var(--color-aqua-teal)]',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Notice({
  tone = 'warn',
  children,
}: {
  tone?: 'warn' | 'bad' | 'teal';
  children: React.ReactNode;
}) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : undefined}
      className={cn('mb-5 rounded-xl px-4 py-3 text-sm print:hidden', TONES[tone])}
    >
      {children}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 px-6 py-12 text-center">
      <p className="font-heading font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-[var(--color-soft-gray)]">{children}</div>}
    </div>
  );
}

/** Shows a page's data once it is here, and says what went wrong when it is not. */
export function Loaded<T>({
  source,
  children,
}: {
  source: { data: T | null; error: string | null; reload: () => unknown };
  children: (data: T) => React.ReactNode;
}) {
  if (source.data !== null) {
    return (
      <>
        {source.error && <Notice tone="bad">{source.error}</Notice>}
        {children(source.data)}
      </>
    );
  }
  if (source.error) {
    return (
      <Empty title="This did not load">
        <p>{source.error}</p>
        <Button size="sm" variant="secondary" className="mt-4" onClick={() => source.reload()}>
          Try again
        </Button>
      </Empty>
    );
  }
  return (
    <p role="status" className="py-12 text-center text-sm text-[var(--color-soft-gray)]">
      Loading…
    </p>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl bg-[var(--color-deep-navy)] p-5">
      <p className="text-sm text-[var(--color-soft-gray)]">{label}</p>
      <p className="mt-1 font-heading text-2xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-xs text-[var(--color-soft-gray)]">{note}</p>}
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-[var(--color-deep-navy)]">
      <table className="w-full text-left text-sm [&_tbody_tr]:border-t [&_tbody_tr]:border-white/5 [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
        <thead className="text-[var(--color-soft-gray)]">
          <tr>
            {head.map((title) => (
              <th key={title} scope="col" className="whitespace-nowrap font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Modal({
  title,
  onClose,
  width = '32rem',
  children,
}: {
  title: string;
  onClose: () => void;
  width?: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        style={{ maxWidth: `min(${width}, calc(100vw - 1.5rem))` }}
        className="max-h-[92dvh] overflow-y-auto overscroll-contain"
      >
        <DialogTitle className="mb-5 pr-8 font-heading">{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

/** A form that shows its own error and cannot be sent twice. */
export function Form({
  onSubmit,
  submitLabel,
  onCancel,
  children,
}: {
  onSubmit: () => Promise<void>;
  submitLabel: string;
  onCancel?: () => void;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation(); // a form inside a dialog must not also send the one behind it
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {children}
      {error && (
        <p role="alert" className="rounded-xl bg-[#F16B6B]/15 px-4 py-3 text-sm text-[#FF9B9B]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** The shared inputs build an id from their label, which would clash in repeated rows. */
export function TextField({ hint, ...props }: InputProps & { hint?: string }) {
  const id = React.useId();
  return (
    <div className="min-w-0 flex-1">
      <Input id={id} {...props} />
      {hint && <p className="mt-1.5 text-xs text-[var(--color-soft-gray)]">{hint}</p>}
    </div>
  );
}

export function SelectField(props: SelectProps) {
  const id = React.useId();
  return (
    <div className="min-w-0 flex-1">
      <Select id={id} {...props} />
    </div>
  );
}

export function TextareaField(props: TextareaProps) {
  const id = React.useId();
  return <Textarea id={id} {...props} className={cn('!min-h-[5rem]', props.className)} />;
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={cn('relative flex cursor-pointer items-start gap-3', disabled && 'opacity-50')}>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden
        className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-white/20 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[var(--color-qrio-teal)] peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-aqua-teal)]"
      />
      <span className="text-sm">
        <span className="font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[var(--color-soft-gray)]">{hint}</span>}
      </span>
    </label>
  );
}

/** A password or key that will never be shown again. */
export function SecretOnce({
  label,
  value,
  copyText = value,
}: {
  label: string;
  value: string;
  copyText?: string;
}) {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="rounded-xl bg-[var(--color-deep-navy)] p-4">
      <p className="text-sm text-[var(--color-soft-gray)]">{label}</p>
      <p className="mt-1 select-all break-all font-mono text-lg">{value}</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-3"
        onClick={() => navigator.clipboard?.writeText(copyText).then(() => setCopied(true))}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
      <p className="mt-3 text-xs text-[var(--color-warning)]">
        Save it now. It cannot be shown again.
      </p>
    </div>
  );
}

interface ConfirmRequest {
  title: string;
  text: string;
  action: string;
}
interface Feedback {
  toast: (text: string, tone?: 'good' | 'bad') => void;
  confirm: (request: ConfirmRequest) => Promise<boolean>;
}
const FeedbackContext = React.createContext<Feedback | null>(null);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = React.useState<{ text: string; tone: 'good' | 'bad' } | null>(null);
  const [question, setQuestion] = React.useState<
    (ConfirmRequest & { answer: (yes: boolean) => void }) | null
  >(null);

  React.useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), message.tone === 'bad' ? 7000 : 3000);
    return () => clearTimeout(timer);
  }, [message]);

  const value = React.useMemo<Feedback>(
    () => ({
      toast: (text, tone = 'good') => setMessage({ text, tone }),
      confirm: (request) => new Promise((answer) => setQuestion({ ...request, answer })),
    }),
    [],
  );
  const settle = (yes: boolean) => {
    question?.answer(yes);
    setQuestion(null);
  };

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {question && (
        <Modal title={question.title} width="26rem" onClose={() => settle(false)}>
          <p className="text-sm text-[var(--color-soft-gray)]">{question.text}</p>
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="ghost" onClick={() => settle(false)}>
              Go back
            </Button>
            <Button onClick={() => settle(true)}>{question.action}</Button>
          </div>
        </Modal>
      )}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-5 z-[100] flex justify-center"
      >
        {message && (
          <p
            className={cn(
              'rounded-xl px-5 py-3 text-sm font-medium text-[var(--color-midnight-navy)] shadow-xl',
              message.tone === 'bad' ? 'bg-[#FF9B9B]' : 'bg-[var(--color-aqua-teal)]',
            )}
          >
            {message.text}
          </p>
        )}
      </div>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): Feedback {
  const feedback = React.useContext(FeedbackContext);
  if (!feedback) throw new Error('useFeedback needs a FeedbackProvider');
  return feedback;
}
