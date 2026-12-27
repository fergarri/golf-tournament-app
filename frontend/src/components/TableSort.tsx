import { useId, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Select } from './ui/select';
import { cn } from '@/lib/utils';

export interface SortColumn<T> {
  key: string;
  label: string;
  value: (row: T) => string | number | null | undefined;
}

export type Sort = { key: string; direction: 'asc' | 'desc' } | null;

/** Orden compartido entre la lista de celular y la tabla de escritorio. */
export function useTableSort<T>(data: T[], columns: SortColumn<T>[], initialSort: Sort = null) {
  const [sort, setSort] = useState<Sort>(initialSort);
  const column = sort && columns.find((c) => c.key === sort.key);

  const rows =
    sort && column
      ? [...data].sort((a, b) => {
          const aValue = column.value(a);
          const bValue = column.value(b);
          // Los valores vacíos van siempre al final
          const aEmpty = aValue === null || aValue === undefined || aValue === '';
          const bEmpty = bValue === null || bValue === undefined || bValue === '';
          if (aEmpty || bEmpty) return Number(aEmpty) - Number(bEmpty);
          const result =
            typeof aValue === 'number' && typeof bValue === 'number'
              ? aValue - bValue
              : String(aValue).localeCompare(String(bValue), 'es', { sensitivity: 'accent' });
          return sort.direction === 'asc' ? result : -result;
        })
      : data;

  return { rows, sort, setSort };
}

interface SortSelectProps<T> {
  id?: string;
  columns: SortColumn<T>[];
  sort: Sort;
  onChange: (sort: Sort) => void;
  defaultLabel?: string;
}

export function SortSelect<T>({ id: customId, columns, sort, onChange, defaultLabel = 'Sin ordenar' }: SortSelectProps<T>) {
  const autoId = useId();
  const id = customId ?? autoId;
  return (
    <div className="mb-3 flex items-center gap-2">
      <Label htmlFor={id} className="shrink-0 text-base">Ordenar por</Label>
      <Select
        id={id}
        className="h-12 min-w-0 border-pencil-soft bg-white text-base"
        value={sort?.key ?? ''}
        onChange={(e) =>
          onChange(e.target.value ? { key: e.target.value, direction: sort?.direction ?? 'asc' } : null)
        }
      >
        <option value="">{defaultLabel}</option>
        {columns.map((column) => (
          <option key={column.key} value={column.key}>{column.label}</option>
        ))}
      </Select>
      {sort && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-12 shrink-0 border-pencil-soft [&_svg]:size-5"
          onClick={() => onChange({ ...sort, direction: sort.direction === 'asc' ? 'desc' : 'asc' })}
          aria-label={sort.direction === 'asc' ? 'Cambiar a orden descendente' : 'Cambiar a orden ascendente'}
        >
          {sort.direction === 'asc' ? <ArrowUp /> : <ArrowDown />}
        </Button>
      )}
    </div>
  );
}

export const getAriaSort = (sort: Sort, key: string) =>
  sort?.key !== key ? 'none' : sort.direction === 'asc' ? 'ascending' : 'descending';

interface SortButtonProps {
  columnKey: string;
  label: string;
  sort: Sort;
  onChange: (sort: Sort) => void;
  className?: string;
}

/** Botón de encabezado: ascendente, descendente y vuelta al orden original. */
export const SortButton = ({ columnKey, label, sort, onChange, className }: SortButtonProps) => {
  const direction = sort?.key === columnKey ? sort.direction : null;
  const Icon = direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ArrowUpDown;
  const handleClick = () => {
    if (!direction) onChange({ key: columnKey, direction: 'asc' });
    else onChange(direction === 'asc' ? { key: columnKey, direction: 'desc' } : null);
  };
  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        'inline-flex min-h-12 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 font-bold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className
      )}
    >
      {label}
      <Icon className={cn('h-4 w-4', direction ? 'text-pencil' : 'text-pencil-soft/60')} aria-hidden="true" />
    </button>
  );
};
