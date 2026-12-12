import React from 'react';
import { Loader2 } from 'lucide-react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-primary text-ink-inverse border border-brand-primary hover:bg-brand-primaryHover active:bg-brand-primaryHover',
  secondary:
    'bg-bg-subtle text-ink-primary border border-border-default hover:bg-bg-muted active:bg-bg-muted',
  outline:
    'bg-bg-surface text-ink-primary border border-border-default hover:border-border-strong hover:bg-bg-subtle',
  danger:
    'bg-status-overdue-fg text-ink-inverse border border-status-overdue-fg hover:opacity-90 active:opacity-95',
  ghost:
    'bg-transparent text-ink-secondary border border-transparent hover:bg-bg-subtle hover:text-ink-primary',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3 py-2 text-sm',
  md: 'min-h-[44px] px-4 py-2 text-base',
  lg: 'min-h-[48px] px-6 py-3 text-base',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { variant = 'primary', size = 'md', isLoading = false, disabled, className = '', children, ...props },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={`inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:shadow-focus disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {isLoading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';
