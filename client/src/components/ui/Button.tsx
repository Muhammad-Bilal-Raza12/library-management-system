'use client';

import React from 'react';
import { CircleNotch } from '@phosphor-icons/react';

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'error'
  | 'warning'
  | 'outline'
  | 'danger'
  | 'ghost';

type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-action-primary text-txt-on-primary border border-line-action-primary hover:bg-action-primary-hover active:bg-action-primary-click',
  secondary:
    'bg-action-secondary text-txt-primary border border-line-action-secondary hover:bg-action-secondary-hover active:bg-action-secondary-click',
  tertiary:
    'bg-action-tertiary text-txt-primary border border-line-secondary hover:bg-action-tertiary-hover active:bg-action-tertiary-click',
  outline:
    'bg-action-tertiary text-txt-primary border border-line-secondary hover:bg-action-tertiary-hover active:bg-action-tertiary-click',
  error:
    'bg-action-error text-txt-on-error border border-line-error hover:bg-action-error-hover active:bg-action-error-click',
  danger:
    'bg-action-error text-txt-on-error border border-line-error hover:bg-action-error-hover active:bg-action-error-click',
  warning:
    'bg-action-warning text-txt-on-warning border border-line-warning hover:bg-action-warning-hover active:bg-action-warning-click',
  ghost:
    'bg-transparent text-txt-secondary border border-transparent hover:bg-surface-secondary hover:text-txt-primary active:bg-surface-secondary-hover',
};

const disabledClasses: Record<ButtonVariant, string> = {
  primary:
    'disabled:bg-action-primary-disabled disabled:border-line-action-disabled disabled:text-txt-primary-disabled',
  secondary:
    'disabled:bg-action-secondary-disabled disabled:border-line-primary-disabled disabled:text-txt-primary-disabled',
  tertiary:
    'disabled:bg-action-tertiary-disabled disabled:border-line-primary-disabled disabled:text-txt-primary-disabled',
  outline:
    'disabled:bg-action-tertiary-disabled disabled:border-line-primary-disabled disabled:text-txt-primary-disabled',
  error:
    'disabled:bg-action-error-disabled disabled:border-line-error-disabled disabled:text-txt-error-disabled',
  danger:
    'disabled:bg-action-error-disabled disabled:border-line-error-disabled disabled:text-txt-error-disabled',
  warning:
    'disabled:bg-action-warning-disabled disabled:border-line-warning-disabled disabled:text-txt-warning-disabled',
  ghost: 'disabled:text-txt-primary-disabled',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3 py-2 button-sm',
  md: 'min-h-[44px] px-3 py-2 button-md',
  lg: 'min-h-[48px] px-4 py-2 button-lg',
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
    const stateClasses = isLoading
      ? 'cursor-wait opacity-90'
      : `disabled:cursor-not-allowed disabled:active:scale-100 ${disabledClasses[variant]}`;

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg transition-[background-color,border-color,color,opacity,transform] duration-300 ease-curve active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${variantClasses[variant]} ${stateClasses} ${sizeClasses[size]} ${className}`}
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
