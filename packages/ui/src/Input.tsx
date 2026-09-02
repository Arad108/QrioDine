import * as React from 'react';
import { cn } from '@qriodine/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ className, label, error, id, ...props }: InputProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[var(--color-soft-gray)]">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          'w-full rounded-xl border border-[var(--color-soft-gray)]/20 bg-[var(--color-deep-navy)] px-4 py-3 text-[var(--color-white)] placeholder:text-[var(--color-medium-gray)] focus:border-[var(--color-qrio-teal)] focus:outline-none focus:ring-1 focus:ring-[var(--color-qrio-teal)]',
          error && 'border-[var(--color-error)]',
          className,
        )}
        {...props}
      />
      {error && <p className="text-sm text-[var(--color-error)]">{error}</p>}
    </div>
  );
}
