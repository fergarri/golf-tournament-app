import { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

export interface PointsColumn {
  id: number;
  label: string;
  title?: string;
  /** Fecha doble: se destaca */
  highlight?: boolean;
}

export interface PointsRow {
  id: number;
  name: string;
  position: number;
  total: number;
  points: Record<number, number | undefined>;
  /** Color de los clasificados */
  positionStyle?: CSSProperties;
}

interface PointsTableProps {
  columns: PointsColumn[];
  rows: PointsRow[];
  emptyMessage: string;
}

const Position = ({ row }: { row: PointsRow }) => (
  <span
    className={cn(
      'inline-flex size-11 shrink-0 items-center justify-center rounded-md text-xl font-extrabold tabular-nums',
      row.position === 1 ? 'bg-tee' : 'bg-mist'
    )}
    style={row.positionStyle}
  >
    <span className="sr-only">Posición </span>
    {row.position}
  </span>
);

/** Puntos por fecha o etapa: lista en celular y tabla con el jugador fijo en escritorio. */
const PointsTable = ({ columns, rows, emptyMessage }: PointsTableProps) => {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-line bg-white px-4 py-10 text-lg text-pencil-soft">{emptyMessage}</p>
    );
  }

  return (
    <div className="text-pencil">
      <ul className="divide-y divide-line rounded-md border border-line bg-white md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="p-4">
            <div className="flex items-start gap-3">
              <Position row={row} />
              <p className="min-w-0 flex-1 break-words pt-1.5 text-lg font-bold leading-snug">{row.name}</p>
              <p className="shrink-0 text-right leading-none">
                <span className="block text-3xl font-extrabold tabular-nums">{row.total}</span>
                <span className="text-base text-pencil-soft">puntos</span>
              </p>
            </div>
            <dl className="mt-3 flex flex-wrap gap-x-2 gap-y-2 text-base tabular-nums">
              {columns.map((column) => (
                <div
                  key={column.id}
                  title={column.title}
                  className={cn('flex gap-1.5 rounded-sm px-2 py-0.5', column.highlight ? 'bg-tee/40' : 'bg-mist')}
                >
                  <dt>{column.label}</dt>
                  <dd className="font-bold">{row.points[column.id] ?? 0}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-md border border-line bg-white md:block">
        <table className="w-full border-separate border-spacing-0 text-base tabular-nums [&_td]:border-t [&_td]:border-line">
          <thead>
            <tr className="[&_th]:bg-mist [&_th]:px-3 [&_th]:py-3 [&_th]:font-bold">
              <th scope="col">Pos</th>
              <th scope="col" className="sticky left-0 z-10 text-left">Jugador</th>
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  title={column.title}
                  className={cn('min-w-20 whitespace-nowrap', column.highlight && 'bg-tee!')}
                >
                  {column.label}
                </th>
              ))}
              <th scope="col">Puntos</th>
            </tr>
          </thead>
          <tbody className="text-center">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="w-px px-3 py-1.5"><Position row={row} /></td>
                <th scope="row" className="sticky left-0 z-10 border-t border-line bg-white px-3 py-2 text-left font-bold">
                  <span className="block max-w-72 truncate" title={row.name}>{row.name}</span>
                </th>
                {columns.map((column) => (
                  <td key={column.id} className={cn('px-3 py-2', column.highlight && 'bg-tee/25 font-bold')}>
                    {row.points[column.id] ?? 0}
                  </td>
                ))}
                <td className="px-3 py-2 text-xl font-extrabold">{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {columns.some((column) => column.highlight) && (
        <p className="mt-3 flex items-center gap-2 text-base">
          <span className="size-4 rounded-sm bg-tee" aria-hidden="true" /> Fecha doble
        </p>
      )}
    </div>
  );
};

export default PointsTable;
