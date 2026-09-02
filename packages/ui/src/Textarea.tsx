import * as React from 'react';
import { cn } from '@qriodine/utils';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ className, label, error, id, ...props }: TextareaProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[var(--color-soft-gray)]">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        className={cn(
          'w-full min-h-[120px] rounded-xl border border-[var(--color-soft-gray)]/20 bg-[var(--color-deep-navy)] px-4 py-3 text-[var(--color-white)] placeholder:text-[var(--color-medium-gray)] focus:border-[var(--color-qrio-teal)] focus:outline-none focus:ring-1 focus:ring-[var(--color-qrio-teal)]',
          error && 'border-[var(--color-error)]',
          className,
        )}
        {...props}
      />
      {error && <p className="text-sm text-[var(--color-error)]">{error}</p>}
    </div>
  );
}
