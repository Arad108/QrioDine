import * as React from 'react';
import { cn } from '@qriodine/utils';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
}

export function Select({ className, label, error, id, options, ...props }: SelectProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[var(--color-soft-gray)]">
          {label}
        </label>
      )}
      <select
        id={inputId}
        className={cn(
          'w-full rounded-xl border border-[var(--color-soft-gray)]/20 bg-[var(--color-deep-navy)] px-4 py-3 text-[var(--color-white)] focus:border-[var(--color-qrio-teal)] focus:outline-none focus:ring-1 focus:ring-[var(--color-qrio-teal)]',
          error && 'border-[var(--color-error)]',
          className,
        )}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {error && <p className="text-sm text-[var(--color-error)]">{error}</p>}
    </div>
  );
}
