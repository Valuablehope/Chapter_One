import { ButtonHTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'role' | 'type'> {
  checked: boolean;
}

/** On/off switch in the picked theme's colour. Name it with aria-label or aria-labelledby. */
export default function Switch({ checked, className, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={clsx(
        'relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed',
        checked ? 'bg-action' : 'bg-gray-300',
        className
      )}
      {...props}
    >
      <span
        className={clsx(
          'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-[22px] rtl:-translate-x-[22px]' : 'translate-x-0.5 rtl:-translate-x-0.5'
        )}
      />
    </button>
  );
}
