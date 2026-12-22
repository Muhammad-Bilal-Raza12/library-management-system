import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, id, error, hint, className = '', ...props }, ref) => {
    const inputId = id ?? props.name ?? label.toLowerCase().replace(/\s+/g, '-');
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="body-5 text-txt-primary">
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`min-h-[44px] w-full rounded-lg border bg-surface-primary px-3 py-2 body-3 text-txt-primary placeholder:text-txt-tertiary transition-[background-color,border-color,color] duration-300 ease-curve focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus disabled:cursor-not-allowed disabled:border-line-primary-disabled disabled:bg-surface-secondary disabled:text-txt-primary-disabled ${
            error
              ? 'border-line-error hover:border-line-error'
              : 'border-line-secondary hover:border-line-tertiary'
          } ${className}`}
          {...props}
        />
        {error ? (
          <p id={errorId} role="alert" className="caption-1 text-txt-error">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="caption-5 text-txt-tertiary">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

Input.displayName = 'Input';
