import { ButtonHTMLAttributes, ReactNode } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * The one button used across the app. Colours come from the picked theme
 * (the `action` colours in tailwind.config.js, set per theme in themes.ts).
 *
 * primary       the main action of a screen or dialog
 * outline       a second choice next to it: Cancel, Previous, Refresh
 * ghost         quiet actions in rows and toolbars: Edit, Test, Back
 * danger        the final "yes, delete"
 * danger-quiet  a delete or sign-out that sits next to other actions
 * tab, choice   one of a set; pass `selected`
 *
 * For an icon with no words pass `iconOnly` and an `aria-label`.
 */
type Variant =
  | 'primary' | 'outline' | 'ghost' | 'danger' | 'danger-quiet' | 'tab' | 'choice'
  | 'secondary' | 'success';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  /** For `tab` and `choice`: this is the picked one */
  selected?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  children: ReactNode;
} & ({ iconOnly?: false } | { iconOnly: true; 'aria-label': string });

// Every kind has a border, so all kinds of one size have the same height.
// The focus outline comes from the global :focus-visible rule in index.css.
const base =
  'inline-flex items-center justify-center rounded-lg border border-transparent font-semibold ' +
  'transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed';

const variants: Record<Variant, string> = {
  primary: 'bg-action text-action-on shadow-sm hover:bg-action-hover active:bg-action-active',
  outline: 'bg-white border-action-border text-action hover:bg-action-soft hover:text-action-hover active:bg-action-tint',
  ghost: 'text-action hover:bg-action-soft hover:text-action-hover active:bg-action-tint',
  danger: 'bg-error-600 text-action-on shadow-sm hover:bg-error-700 active:bg-error-800',
  'danger-quiet': 'text-error-600 hover:bg-error-50 hover:text-error-700 active:bg-error-100',
  tab: 'text-gray-600 hover:bg-action-soft hover:text-action-hover',
  choice: 'border-2 border-gray-200 bg-white text-gray-700 hover:border-action-border hover:bg-action-soft',
  // Used by screens that are not converted yet
  secondary: 'bg-gray-200 text-gray-900 hover:bg-gray-300 active:bg-gray-400',
  success: 'bg-success-700 text-action-on hover:bg-success-800 active:bg-success-900',
};

const selectedStyles: Partial<Record<Variant, string>> = {
  tab: 'bg-action-soft text-action-hover border-action-border',
  choice: 'border-action bg-action-soft text-action-hover',
};

const sizes = {
  xs: 'px-2.5 py-1 text-xs',
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-base',
  lg: 'px-6 py-3 text-lg',
};

const iconSizes = { xs: 'p-1', sm: 'p-1.5', md: 'p-2', lg: 'p-3' };

export default function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  selected,
  iconOnly = false,
  leftIcon,
  rightIcon,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  const spinner = (
    <svg className="h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
  const start = isLoading ? spinner : leftIcon;

  return (
    <button
      className={twMerge(clsx(
        base,
        iconOnly ? iconSizes[size] : sizes[size],
        variants[variant],
        // Grey, so on red-toned themes Edit never looks like Delete
        iconOnly && variant === 'ghost' && 'text-gray-500',
        selected && selectedStyles[variant],
        className
      ))}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      aria-pressed={selected}
      {...props}
    >
      {iconOnly ? (isLoading ? spinner : children) : (
        <>
          {start && <span className={clsx('flex-shrink-0', size === 'xs' ? 'me-1.5' : 'me-2')}>{start}</span>}
          {children}
          {rightIcon && <span className={clsx('flex-shrink-0', size === 'xs' ? 'ms-1.5' : 'ms-2')}>{rightIcon}</span>}
        </>
      )}
    </button>
  );
}
