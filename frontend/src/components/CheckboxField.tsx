import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface CheckboxFieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

/** Casilla con toda la fila tocable. */
const CheckboxField = ({ checked, onChange, children, disabled, className, ...props }: CheckboxFieldProps) => (
  <label
    className={cn(
      'flex min-h-11 cursor-pointer items-center gap-3 text-base text-pencil',
      disabled && 'cursor-not-allowed text-pencil-soft',
      className
    )}
  >
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      disabled={disabled}
      className="size-6 shrink-0 cursor-[inherit] accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      {...props}
    />
    {children}
  </label>
);

export default CheckboxField;
