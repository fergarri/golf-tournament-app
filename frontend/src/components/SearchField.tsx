import { useId } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { cn } from '@/lib/utils';

interface SearchFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Resultado de la búsqueda; se muestra solo mientras hay texto */
  summary?: string;
  className?: string;
}

const SearchField = ({ label, value, onChange, summary, className }: SearchFieldProps) => {
  const id = useId();
  return (
    <div className={cn('w-full md:max-w-lg', className)}>
      <Label htmlFor={id} className="mb-2 block">{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type="text"
          inputMode="search"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="bg-white pr-12"
        />
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-0.5 top-0.5 text-pencil-soft [&_svg]:size-5"
            onClick={() => onChange('')}
            aria-label="Borrar búsqueda"
          >
            <X />
          </Button>
        )}
      </div>
      {summary && value && <p className="mt-2 text-base text-pencil-soft" aria-live="polite">{summary}</p>}
    </div>
  );
};

export default SearchField;
