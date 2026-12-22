'use client';

import React from 'react';
import { CircleNotch } from '@phosphor-icons/react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'tertiary';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-ink border border-transparent hover:bg-primary-hover',
  secondary:
    'bg-surface text-ink border border-line hover:bg-surface-2',
  outline:
    'bg-transparent text-ink border border-line-strong hover:bg-surface',
  tertiary:
    'bg-transparent text-ink border border-line-strong hover:bg-surface',
  danger:
    'bg-danger text-danger-ink border border-transparent hover:bg-danger-hover',
  ghost:
    'bg-transparent text-ink-muted border border-transparent hover:bg-surface hover:text-ink',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm font-semibold',
  md: 'min-h-[44px] px-5 py-2.5 text-base font-semibold',
  lg: 'min-h-[50px] px-7 py-3 text-base font-semibold',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      className = '',
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 active:translate-y-px disabled:cursor-not-allowed ${
          isLoading ? 'cursor-wait opacity-90' : 'disabled:opacity-50'
        } ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {isLoading && (
          <CircleNotch className="h-4 w-4 animate-spin" weight="regular" aria-hidden="true" />
        )}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';
