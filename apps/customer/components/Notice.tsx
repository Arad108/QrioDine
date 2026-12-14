import { Logo } from '@qriodine/ui';

/** Full-screen message for landing, error and not-found states. */
export function Notice({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
      <Logo className="h-14" />
      <h1 className="font-heading text-2xl font-semibold">{title}</h1>
      <p className="max-w-xs text-[var(--color-soft-gray)]">{message}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-2 h-12 rounded-xl bg-[var(--color-qrio-teal)] px-6 font-medium text-[var(--color-midnight-navy)]"
        >
          {action.label}
        </button>
      )}
    </main>
  );
}
