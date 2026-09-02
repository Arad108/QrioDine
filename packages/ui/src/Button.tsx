import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@qriodine/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'gold';
type ButtonSize = 'sm' | 'md' | 'lg';

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-qrio-teal)] text-[var(--color-midnight-navy)] hover:brightness-110',
  secondary:
    'bg-[var(--color-deep-navy)] text-[var(--color-white)] border border-[var(--color-soft-gray)]/20 hover:border-[var(--color-qrio-teal)]/50',
  ghost: 'text-[var(--color-white)] hover:bg-white/5',
  outline:
    'border border-[var(--color-qrio-teal)] text-[var(--color-qrio-teal)] hover:bg-[var(--color-qrio-teal)]/10',
  gold: 'bg-[var(--color-warm-gold)] text-[var(--color-midnight-navy)] hover:brightness-110',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-6 text-sm',
  lg: 'h-12 px-8 text-base',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-qrio-teal)] disabled:opacity-50 disabled:pointer-events-none',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}
