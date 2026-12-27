import { isValidElement, ReactNode } from 'react';
import ActionMenu, { ActionMenuItem } from './ActionMenu';
import { getAriaSort, SortButton, SortColumn, SortSelect, useTableSort } from './TableSort';
import { cn } from '@/lib/utils';

export interface Column<T> {
  header: string;
  accessor: keyof T | ((row: T) => ReactNode);
  /** Valor usado para ordenar cuando el accessor devuelve JSX */
  sortValue?: (row: T) => string | number;
  width?: string;
  /** Corta el texto en una línea y muestra el valor completo al pasar el mouse */
  truncate?: boolean;
  /**
   * Lugar en la lista de celular: `lead` (puesto, a la izquierda), `title` (nombre),
   * `trailing` (dato destacado, a la derecha) o `detail` (rótulo y valor).
   * Por defecto, "Pos" es `lead`, "To Par" es `trailing` y la primera restante es `title`.
   */
  mobile?: 'lead' | 'title' | 'trailing' | 'detail';
}

export interface TableAction<T> {
  label: string | ((row: T) => string);
  onClick: (row: T) => void;
  variant?: 'default' | 'primary' | 'secondary' | 'danger';
  icon?: string;
  show?: (row: T) => boolean;
}

interface TableProps<T> {
  data: T[];
  columns: Column<T>[];
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  customActions?: (row: T) => ReactNode;
  actions?: TableAction<T>[];
  emptyMessage?: string;
  getRowKey?: (row: T, index: number) => string | number;
  /** Índice de columna ordenada al abrir la tabla */
  defaultSortColumn?: number;
  defaultSortDirection?: 'asc' | 'desc';
}

/** Texto visible de una celda, para ordenar y para saber si está vacía. */
const nodeText = (node: ReactNode): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return nodeText(node.props.children);
  return '';
};

const toSortable = (value: unknown): string | number | null => {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').trim();
  if (text === '' || text === '-') return null;
  const date = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (date) return Number(date[3]) * 10000 + Number(date[2]) * 100 + Number(date[1]);
  // Importes: "$1.500,00"
  if (/^\$-?[\d.]+(,\d+)?$/.test(text)) return Number(text.slice(1).replace(/\./g, '').replace(',', '.'));
  // "9.5", "+3" y "12 (DA)" se ordenan como números; "E" es el par
  if (text === 'E') return 0;
  const match = text.match(/^([+-]?\d+(?:\.\d+)?)(?: \(DA\))?$/);
  return match ? Number(match[1]) : text;
};

const isPixelWidth = (width?: string) => Boolean(width && /^\d+(\.\d+)?px$/.test(width));

const defaultMobile = <T,>(column: Column<T>) => {
  if (column.mobile) return column.mobile;
  if (/^pos/i.test(column.header)) return 'lead';
  if (/^to par$/i.test(column.header)) return 'trailing';
  return null;
};

/** Tabla ordenable en escritorio y lista en pantallas chicas. */
function Table<T>({
  data,
  columns,
  onEdit,
  onDelete,
  customActions,
  actions,
  emptyMessage = 'No hay datos disponibles',
  getRowKey,
  defaultSortColumn,
  defaultSortDirection = 'asc',
}: TableProps<T>) {
  const renderCell = (row: T, column: Column<T>): ReactNode =>
    typeof column.accessor === 'function' ? column.accessor(row) : String(row[column.accessor] ?? '-');

  const cellText = (row: T, column: Column<T>) =>
    column.sortValue ? String(column.sortValue(row) ?? '') : nodeText(renderCell(row, column));

  const sortColumns: SortColumn<T>[] = columns.map((column, index) => ({
    key: String(index),
    label: column.header,
    value: (row) => toSortable(column.sortValue ? column.sortValue(row) : nodeText(renderCell(row, column))),
  }));

  const { rows, sort, setSort } = useTableSort(
    data,
    sortColumns,
    defaultSortColumn === undefined ? null : { key: String(defaultSortColumn), direction: defaultSortDirection }
  );

  const getKey = (row: T, index: number): string | number =>
    getRowKey ? getRowKey(row, index) : (row as { id?: string | number }).id ?? index;

  const buildMenuItems = (row: T): ActionMenuItem[] => {
    if (actions) {
      return actions
        .filter((action) => !action.show || action.show(row))
        .map((action) => ({
          label: typeof action.label === 'function' ? action.label(row) : action.label,
          onClick: () => action.onClick(row),
          variant: action.variant,
        }));
    }
    const items: ActionMenuItem[] = [];
    if (onEdit) items.push({ label: 'Editar', onClick: () => onEdit(row), variant: 'primary' });
    if (onDelete) items.push({ label: 'Eliminar', onClick: () => onDelete(row), variant: 'danger' });
    return items;
  };

  const hasActions = Boolean(onEdit || onDelete || customActions || actions);

  const places = columns.map(defaultMobile);
  const explicitTitle = places.indexOf('title');
  const titleIndex = explicitTitle >= 0 ? explicitTitle : places.findIndex((place) => place === null);
  const leadColumn = columns[places.indexOf('lead')];
  const trailingColumn = columns[places.indexOf('trailing')];
  const titleColumn = columns[titleIndex];
  const detailColumns = columns.filter(
    (_, index) => index !== titleIndex && places[index] !== 'lead' && places[index] !== 'trailing'
  );

  const renderActions = (row: T) => {
    if (customActions) return customActions(row);
    const items = buildMenuItems(row);
    if (items.length === 0) return null;
    return <ActionMenu items={items} subject={titleColumn && cellText(row, titleColumn)} />;
  };

  if (data.length === 0) {
    return (
      <p className="rounded-md border border-line bg-white px-4 py-10 text-lg text-pencil-soft">{emptyMessage}</p>
    );
  }

  // Las tablas de pocas columnas entran bien desde tablet
  const isNarrow = columns.length <= 5;

  return (
    <div className="text-pencil">
      <div className={isNarrow ? 'md:hidden' : 'xl:hidden'}>
        {data.length > 1 && (
          <SortSelect
            columns={sortColumns}
            sort={sort}
            onChange={setSort}
            defaultLabel={leadColumn ? 'Posición' : undefined}
          />
        )}
        <ul className="divide-y divide-line rounded-md border border-line bg-white">
          {rows.map((row, index) => {
            const details = detailColumns.filter((column) => {
              const text = nodeText(renderCell(row, column)).trim();
              return text !== '-';
            });
            return (
              <li key={getKey(row, index)} className="p-4">
                <div className="flex items-start gap-3">
                  {leadColumn && (
                    <span className="flex min-w-9 shrink-0 justify-center text-xl font-extrabold leading-snug tabular-nums">
                      {renderCell(row, leadColumn)}
                    </span>
                  )}
                  {titleColumn && (
                    <div className="min-w-0 flex-1 break-words text-lg font-bold leading-snug">
                      {renderCell(row, titleColumn)}
                    </div>
                  )}
                  {trailingColumn && (
                    <span className="shrink-0 text-2xl font-extrabold leading-tight tabular-nums">
                      <span className="sr-only">{trailingColumn.header} </span>
                      {renderCell(row, trailingColumn)}
                    </span>
                  )}
                </div>
                {details.length > 0 && (
                  <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-base">
                    {details.map((column) => (
                      <div key={column.header} className="flex min-w-0 gap-1.5">
                        <dt className="shrink-0 text-pencil-soft">{column.header}</dt>
                        <dd className="min-w-0 break-words font-semibold tabular-nums">{renderCell(row, column)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {hasActions && <div className="mt-3 flex justify-end empty:hidden">{renderActions(row)}</div>}
              </li>
            );
          })}
        </ul>
      </div>

      <div
        className={cn(
          'hidden overflow-x-auto rounded-md border border-line bg-white',
          isNarrow ? 'md:block' : 'xl:block'
        )}
      >
        <table className="w-full text-left text-base">
          <thead className="bg-mist">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  aria-sort={getAriaSort(sort, String(index))}
                  style={{ width: isPixelWidth(column.width) ? '1%' : column.width }}
                  className="px-1"
                >
                  <SortButton columnKey={String(index)} label={column.header} sort={sort} onChange={setSort} />
                </th>
              ))}
              {hasActions && <th scope="col" className="w-px px-3 font-bold">Acciones</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row, index) => (
              <tr key={getKey(row, index)} className="hover:bg-mist/40">
                {columns.map((column, colIndex) => (
                  <td
                    key={colIndex}
                    className={cn(
                      'px-3 py-2.5 tabular-nums',
                      column === titleColumn && 'font-semibold',
                      column.truncate && 'cell-truncate'
                    )}
                  >
                    {column.truncate ? (
                      <span className="truncated-label" title={cellText(row, column)}>
                        {renderCell(row, column)}
                      </span>
                    ) : (
                      renderCell(row, column)
                    )}
                  </td>
                ))}
                {hasActions && <td className="px-3 py-2.5">{renderActions(row)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Table;
