import { Fragment, InputHTMLAttributes, ReactNode, useEffect, useRef } from 'react';
import { Input } from './ui/input';
import { getScoreShapeClassName, getScoreShapeKind, ScoreShapeColorMode } from '../utils/scoreShape';
import { cn } from '@/lib/utils';
import '../styles/scoreShape.css';

/* Piezas de las tarjetas que cargan los jugadores en la cancha: apaisada como la de papel,
   con el nombre fijo a la izquierda y los totales y la entrega siempre a mano. */

interface ScoreInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number | null | undefined;
  onChange: (value: string) => void;
  /** Con el par, el casillero toma la forma de la tarjeta de papel (círculo o recuadro) */
  par?: number;
  shapeColor?: ScoreShapeColorMode;
}

export const ScoreInput = ({ value, onChange, par, shapeColor = 'semantic', className, ...props }: ScoreInputProps) => (
  <Input
    type="number"
    inputMode="numeric"
    min="1"
    max="15"
    value={value || ''}
    onChange={(e) => onChange(e.target.value)}
    // Al volver a un hoyo cargado, el número nuevo reemplaza al anterior
    onFocus={(e) => e.target.select()}
    className={cn(
      'mx-auto h-14 w-12 scroll-mb-40 scroll-ml-28 scroll-mr-16 scroll-mt-24 sm:scroll-ml-48 border-2 border-pencil-soft/60 bg-white p-0 text-center text-2xl font-bold tabular-nums',
      'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-ring focus-visible:ring-0 focus-visible:ring-offset-0',
      'disabled:border-line disabled:bg-transparent disabled:text-pencil disabled:opacity-100',
      par !== undefined && getScoreShapeClassName(getScoreShapeKind(value || null, par), shapeColor),
      className
    )}
    {...props}
  />
);

export interface GridHole {
  key: number;
  number: number;
  par: number;
  handicap?: number | null;
  distance?: number | null;
  /** Hoyo de desempate */
  extra?: boolean;
}

export interface GridGroup<H extends GridHole> {
  /** Encabezado del subtotal: Ida, Vuelta o Desempate */
  title: string;
  holes: H[];
}

export interface GridRow<H extends GridHole> {
  key: string;
  label: string;
  renderCell: (hole: H) => ReactNode;
  cellClassName?: (hole: H) => string | undefined;
  total: (holes: H[]) => ReactNode;
}

interface ScoreGridProps<H extends GridHole> {
  groups: GridGroup<H>[];
  rows: GridRow<H>[];
  /** Hoyo que queda a la vista al abrir la tarjeta */
  startKey?: number;
}

const sumPar = (holes: GridHole[]) => holes.reduce((sum, hole) => sum + hole.par, 0);

/* La primera columna queda fija: siempre se ve de quién es la fila */
const LABEL_CELL = 'sticky left-0 z-10 w-24 min-w-24 border-r px-2 text-left sm:w-44 sm:min-w-44 sm:px-3';
const TOTAL_CELL = 'min-w-16 bg-mist px-2 font-extrabold';

/** Tarjeta apaisada, como la de papel: hoyos en columnas y jugadores en filas. */
export function ScoreGrid<H extends GridHole>({ groups, rows, startKey }: ScoreGridProps<H>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const allHoles = groups.flatMap((group) => group.holes);
  const hasSubtotals = groups.length > 1;

  // Solo al abrir: después el jugador maneja el desplazamiento
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || startKey === undefined || startKey === allHoles[0]?.key) return;
    const cell = container.querySelector<HTMLElement>(`[data-hole="${startKey}"]`);
    const label = container.querySelector<HTMLElement>('th');
    if (cell && label) container.scrollLeft = cell.offsetLeft - label.offsetWidth - 24;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderInfoRow = (
    label: string,
    value: (hole: H) => ReactNode,
    total?: (holes: H[]) => ReactNode,
    className?: string
  ) => (
    <tr className={className}>
      <th scope="row" className={cn(LABEL_CELL, 'bg-white py-1 font-normal')}>{label}</th>
      {groups.map((group) => (
        <Fragment key={group.title}>
          {group.holes.map((hole) => <td key={hole.key} className="py-1">{value(hole)}</td>)}
          {hasSubtotals && <td className={cn(TOTAL_CELL, 'py-1')}>{total?.(group.holes)}</td>}
        </Fragment>
      ))}
      <td className={cn(TOTAL_CELL, 'py-1')}>{total?.(allHoles)}</td>
    </tr>
  );

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label="Tarjeta hoyo por hoyo"
      tabIndex={0}
      className="overflow-x-auto overscroll-x-contain rounded-md border border-line bg-white focus-visible:outline-2 focus-visible:outline-ring"
    >
      <table className="min-w-full border-separate border-spacing-0 text-center text-base tabular-nums [&_:is(td,th)]:border-line [&_tbody_:is(td,th)]:border-t">
        <thead>
          <tr className="[&_th]:bg-pencil [&_th]:py-2 [&_th]:text-white">
            <th scope="col" className={cn(LABEL_CELL, 'text-lg font-extrabold')}>Hoyo</th>
            {groups.map((group) => (
              <Fragment key={group.title}>
                {group.holes.map((hole) => (
                  <th
                    key={hole.key}
                    scope="col"
                    data-hole={hole.key}
                    className="min-w-15 text-2xl font-extrabold leading-none"
                  >
                    {hole.extra && <span className="mb-1 block text-base font-normal leading-none">Extra</span>}
                    {hole.number}
                  </th>
                ))}
                {hasSubtotals && <th scope="col" className="px-2 font-bold">{group.title}</th>}
              </Fragment>
            ))}
            <th scope="col" className="px-2 font-bold">Total</th>
          </tr>
        </thead>
        <tbody>
          {renderInfoRow('Par', (hole) => hole.par, sumPar, 'font-bold')}
          {renderInfoRow('HCP', (hole) => hole.handicap ?? '-', undefined, 'text-pencil-soft')}
          {allHoles.some((hole) => hole.distance) &&
            renderInfoRow('Yardas', (hole) => hole.distance || '-', undefined, 'text-pencil-soft')}
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className={cn(LABEL_CELL, 'bg-white py-2 font-bold leading-tight')}>
                <span className="line-clamp-3 break-words" title={row.label}>{row.label}</span>
              </th>
              {groups.map((group) => (
                <Fragment key={group.title}>
                  {group.holes.map((hole) => (
                    <td key={hole.key} className={cn('px-1.5 py-2', row.cellClassName?.(hole))}>
                      {row.renderCell(hole)}
                    </td>
                  ))}
                  {hasSubtotals && <td className={cn(TOTAL_CELL, 'text-2xl')}>{row.total(group.holes)}</td>}
                </Fragment>
              ))}
              <td className={cn(TOTAL_CELL, 'text-2xl')}>{row.total(allHoles)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface ScorecardHeaderProps {
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}

export const ScorecardHeader = ({ title, subtitle, children }: ScorecardHeaderProps) => (
  <header className="bg-fairway text-white">
    <div className="mx-auto max-w-[94rem] px-4 pb-5 pt-4 sm:px-6">
      <h1 className="text-balance break-words text-2xl font-extrabold leading-tight sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 text-base text-emerald-100">{subtitle}</p>}
      {children}
    </div>
  </header>
);

export type SaveState = 'idle' | 'saving' | 'error';

interface SaveStatusProps {
  state: SaveState;
  lastSaved: Date | null;
}

export const SaveStatus = ({ state, lastSaved }: SaveStatusProps) => (
  <p className="text-base leading-tight" role="status">
    {state === 'saving'
      ? 'Guardando...'
      : state === 'error'
        ? <strong className="text-tee">Sin guardar</strong>
        : lastSaved
          ? `Guardado ${lastSaved.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`
          : 'Se guarda solo'}
  </p>
);

/** Barra fija al pie, con los totales a la izquierda y la acción principal a la derecha. */
export const ScorecardBar = ({ children, action }: { children: ReactNode; action: ReactNode }) => (
  <div className="fixed inset-x-0 bottom-0 z-30 bg-fairway pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-4px_16px_rgb(20_35_28/0.25)]">
    <div className="mx-auto flex max-w-[94rem] items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <div className="min-w-0">{children}</div>
      {action}
    </div>
  </div>
);

/** Pantalla de carga o de error de una tarjeta. */
export const ScorecardMessage = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 text-pencil">
    <div className="w-full max-w-md rounded-md border border-line bg-white p-6">
      {title && <h1 className="mb-1 text-2xl font-extrabold">{title}</h1>}
      <div className="text-lg text-pencil-soft">{children}</div>
    </div>
  </div>
);
