import { LeaderboardEntry, TournamentScore } from '../types';
import { TableAction } from './Table';
import ActionMenu, { ActionMenuItem } from './ActionMenu';
import CheckboxField from './CheckboxField';
import { getAriaSort, SortButton, SortColumn, SortSelect, useTableSort } from './TableSort';
import { canViewPublicScorecard } from '../utils/publicScorecard';
import { getScorecardStatusLabel } from '../utils/scorecardStatusLabel';
import { cn } from '@/lib/utils';

interface LeaderboardTableProps {
  entries: LeaderboardEntry[];
  actions: TableAction<LeaderboardEntry>[];
  scores: Map<number, TournamentScore>;
  /** Jugadores con desempate: se muestran con (DA) */
  tieBreakPlayerIds: Set<number>;
  showPoints: boolean;
  showBirdies: boolean;
  showEagles: boolean;
  showAces: boolean;
  getToPar: (entry: LeaderboardEntry) => number;
  isPaid: (entry: LeaderboardEntry) => boolean;
  onPaidChange: (inscriptionId: number, paid: boolean) => void;
  onOpenScorecard: (entry: LeaderboardEntry) => void;
}

const STATUS_TEXT: Record<string, string> = {
  DS: 'Descalificado',
  CA: 'Tarjeta cancelada',
  INA: 'Inactivo',
  NM: 'Tarjeta sin entregar',
};

// Con las columnas de puntos la tabla entra justa a 1280 px
const compactClass = 'gap-1 px-1 2xl:gap-1.5 2xl:px-2';

const isDelivered = (entry: LeaderboardEntry) => entry.status === 'DELIVERED';

const getStatusCode = (entry: LeaderboardEntry) =>
  getScorecardStatusLabel(entry.status, Boolean(entry.scorecardId))?.code;

const formatToPar = (toPar: number) => (toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : `${toPar}`);

const toParColor = (toPar: number) =>
  toPar < 0 ? 'text-green-800' : toPar > 0 ? 'text-red-700' : 'text-pencil';

const Position = ({ entry }: { entry: LeaderboardEntry }) => {
  const code = getStatusCode(entry);
  const position = isDelivered(entry) && entry.position > 0 ? entry.position : null;
  return (
    <span
      title={code && STATUS_TEXT[code]}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-md font-extrabold tabular-nums',
        position ? 'text-xl' : 'text-base text-pencil-soft',
        position === 1 ? 'bg-tee' : position && 'bg-mist'
      )}
    >
      {position ?? code ?? '-'}
    </span>
  );
};

/** Tabla del torneo: lista en pantallas chicas y tabla ordenable desde `xl`. */
const LeaderboardTable = ({
  entries,
  actions,
  scores,
  tieBreakPlayerIds,
  showPoints,
  showBirdies,
  showEagles,
  showAces,
  getToPar,
  isPaid,
  onPaidChange,
  onOpenScorecard,
}: LeaderboardTableProps) => {
  const scoreOf = (entry: LeaderboardEntry) => scores.get(entry.playerId);
  const whenDelivered = (value: (entry: LeaderboardEntry) => number) => (entry: LeaderboardEntry) =>
    isDelivered(entry) ? value(entry) : null;

  // Columnas numéricas del escritorio, en orden de lectura
  const numberColumns: SortColumn<LeaderboardEntry>[] = [
    { key: 'handicapIndex', label: 'HCP I', value: (e) => e.handicapIndex },
    { key: 'handicapCourse', label: 'HCP C', value: (e) => e.handicapCourse },
    { key: 'gross', label: 'Gross', value: whenDelivered((e) => e.scoreGross) },
    { key: 'neto', label: 'Neto', value: whenDelivered((e) => e.scoreNeto) },
    { key: 'toPar', label: 'To par', value: whenDelivered(getToPar) },
    ...(showBirdies ? [{ key: 'birdies', label: 'Birdie', value: (e: LeaderboardEntry) => scoreOf(e)?.birdieCount }] : []),
    ...(showEagles ? [{ key: 'eagles', label: 'Águila', value: (e: LeaderboardEntry) => scoreOf(e)?.eagleCount }] : []),
    ...(showAces ? [{ key: 'aces', label: 'Ace', value: (e: LeaderboardEntry) => scoreOf(e)?.aceCount }] : []),
    ...(showPoints ? [{ key: 'points', label: 'Puntos', value: (e: LeaderboardEntry) => scoreOf(e)?.totalPoints }] : []),
  ];

  const columns: SortColumn<LeaderboardEntry>[] = [
    { key: 'position', label: 'Pos', value: whenDelivered((e) => e.position) },
    { key: 'playerName', label: 'Jugador', value: (e) => e.playerName },
    { key: 'clubOrigen', label: 'Club', value: (e) => e.clubOrigen },
    { key: 'matricula', label: 'Matrícula', value: (e) => e.matricula },
    ...numberColumns,
    // Usa el valor guardado para que las filas no se muevan mientras se marcan pagos
    { key: 'pagado', label: 'Pagado', value: (e) => (e.pagado ? 1 : 0) },
  ];

  const { rows, sort, setSort } = useTableSort(entries, columns);

  const getMenuItems = (entry: LeaderboardEntry): ActionMenuItem[] =>
    actions
      .filter((action) => !action.show || action.show(entry))
      .map((action) => ({
        label: typeof action.label === 'function' ? action.label(entry) : action.label,
        onClick: () => action.onClick(entry),
        variant: action.variant,
      }));

  const renderName = (entry: LeaderboardEntry, className: string) =>
    canViewPublicScorecard(entry.status, entry.scorecardId) ? (
      <button
        type="button"
        onClick={() => onOpenScorecard(entry)}
        title="Ver tarjeta"
        className={cn(
          'rounded-sm text-left font-bold text-fairway underline decoration-line decoration-2 underline-offset-4 hover:decoration-fairway focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className
        )}
      >
        {entry.playerName}
      </button>
    ) : (
      <span className={cn('font-bold', className)}>{entry.playerName}</span>
    );

  const renderPoints = (entry: LeaderboardEntry) => {
    const score = scoreOf(entry);
    if (!score) return '-';
    return `${score.totalPoints}${tieBreakPlayerIds.has(entry.playerId) ? ' (DA)' : ''}`;
  };

  const renderNumber = (entry: LeaderboardEntry, column: SortColumn<LeaderboardEntry>) => {
    if (column.key === 'points') return <strong>{renderPoints(entry)}</strong>;
    const value = column.value(entry);
    if (typeof value !== 'number') return '-';
    switch (column.key) {
      case 'handicapIndex':
      case 'handicapCourse':
        return value.toFixed(1);
      case 'gross':
      case 'neto':
        return <strong>{value}</strong>;
      case 'toPar':
        return <strong className={cn('text-lg', toParColor(value))}>{formatToPar(value)}</strong>;
      default:
        return value || '-';
    }
  };

  if (entries.length === 0) {
    return (
      <p className="rounded-md border border-line bg-white px-4 py-10 text-center text-lg text-pencil-soft">
        Ningún jugador coincide con la búsqueda.
      </p>
    );
  }

  return (
    <>
      {/* Celular y tablet */}
      <div className="xl:hidden">
        {entries.length > 1 && (
          <SortSelect
            id="leaderboard-sort"
            columns={columns.filter((column) => column.key !== 'position')}
            sort={sort}
            onChange={setSort}
            defaultLabel="Posición"
          />
        )}
        <ul className="divide-y divide-line rounded-md border border-line bg-white">
          {rows.map((entry) => {
            const delivered = isDelivered(entry);
            const code = getStatusCode(entry);
            const toPar = delivered ? getToPar(entry) : null;
            const score = scoreOf(entry);
            const extras = [
              showBirdies && score?.birdieCount ? `Birdies: ${score.birdieCount}` : null,
              showEagles && score?.eagleCount ? `Águilas: ${score.eagleCount}` : null,
              showAces && score?.aceCount ? `Aces: ${score.aceCount}` : null,
            ].filter(Boolean);
            return (
              <li key={entry.playerId} className="p-4">
                <div className="flex items-start gap-3">
                  <Position entry={entry} />
                  <div className="min-w-0 flex-1">
                    {renderName(entry, 'block w-full break-words text-lg leading-snug')}
                    <p className="mt-0.5 break-words text-base leading-snug text-pencil-soft">
                      Matrícula {entry.matricula}
                      {entry.clubOrigen && `, ${entry.clubOrigen}`}
                    </p>
                  </div>
                  {toPar !== null && (
                    <span className={cn('shrink-0 text-3xl font-extrabold leading-tight tabular-nums', toParColor(toPar))}>
                      <span className="sr-only">To par </span>
                      {formatToPar(toPar)}
                    </span>
                  )}
                </div>

                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-base tabular-nums [&_dd]:font-bold [&_div]:flex [&_div]:gap-1.5 [&_dt]:text-pencil-soft">
                  {delivered && (
                    <>
                      <div><dt>Gross</dt><dd>{entry.scoreGross}</dd></div>
                      <div><dt>Neto</dt><dd>{entry.scoreNeto}</dd></div>
                    </>
                  )}
                  {showPoints && score && <div><dt>Puntos</dt><dd>{renderPoints(entry)}</dd></div>}
                  <div><dt>HCP I</dt><dd>{entry.handicapIndex?.toFixed(1) || '-'}</dd></div>
                  <div><dt>HCP C</dt><dd>{entry.handicapCourse?.toFixed(1) || '-'}</dd></div>
                </dl>
                {extras.length > 0 && <p className="mt-1 text-base">{extras.join(', ')}</p>}
                {!delivered && (
                  <p className="mt-1 text-base font-semibold">{code ? STATUS_TEXT[code] : 'Sin tarjeta'}</p>
                )}

                <div className="mt-2 flex items-center justify-between gap-3">
                  <CheckboxField
                    checked={isPaid(entry)}
                    onChange={(paid) => onPaidChange(entry.inscriptionId, paid)}
                    className="pr-4"
                  >
                    Pagado
                  </CheckboxField>
                  <ActionMenu items={getMenuItems(entry)} appearance="brand" subject={entry.playerName} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Escritorio */}
      <div className="hidden overflow-x-auto rounded-md border border-line bg-white xl:block">
        <table className="w-full text-left text-base">
          <thead className="bg-mist">
            <tr>
              <th scope="col" aria-sort={getAriaSort(sort, 'position')} className="pl-2">
                <SortButton columnKey="position" label="Pos" sort={sort} onChange={setSort} className={compactClass} />
              </th>
              <th scope="col" aria-sort={getAriaSort(sort, 'playerName')} className="whitespace-nowrap px-1">
                <SortButton columnKey="playerName" label="Jugador" sort={sort} onChange={setSort} className={compactClass} />
                <SortButton columnKey="clubOrigen" label="Club" sort={sort} onChange={setSort} className={compactClass} />
              </th>
              <th scope="col" aria-sort={getAriaSort(sort, 'matricula')}>
                <SortButton columnKey="matricula" label="Matrícula" sort={sort} onChange={setSort} className={compactClass} />
              </th>
              {numberColumns.map((column) => (
                <th key={column.key} scope="col" aria-sort={getAriaSort(sort, column.key)}>
                  <SortButton columnKey={column.key} label={column.label} sort={sort} onChange={setSort} className={compactClass} />
                </th>
              ))}
              <th scope="col" aria-sort={getAriaSort(sort, 'pagado')}>
                <SortButton columnKey="pagado" label="Pagado" sort={sort} onChange={setSort} className={compactClass} />
              </th>
              <th scope="col" className="px-1 font-bold 2xl:px-2">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((entry) => (
              <tr key={entry.playerId} className="hover:bg-mist/40">
                <td className="py-2 pl-3"><Position entry={entry} /></td>
                <td className="px-2 py-2 2xl:px-3">
                  {renderName(entry, 'max-w-[18rem] break-words leading-snug')}
                  {entry.clubOrigen && <span className="block text-pencil-soft">{entry.clubOrigen}</span>}
                </td>
                <td className="px-1 py-2 2xl:px-2 tabular-nums">{entry.matricula}</td>
                {numberColumns.map((column) => (
                  <td key={column.key} className="whitespace-nowrap px-1 py-2 2xl:px-2 tabular-nums">
                    {renderNumber(entry, column)}
                  </td>
                ))}
                <td className="px-1 py-2 2xl:px-2">
                  <CheckboxField
                    checked={isPaid(entry)}
                    onChange={(paid) => onPaidChange(entry.inscriptionId, paid)}
                    aria-label={`Pagado, ${entry.playerName}`}
                  >
                    {null}
                  </CheckboxField>
                </td>
                <td className="px-1 py-2 2xl:px-2">
                  <ActionMenu items={getMenuItems(entry)} appearance="brand" subject={entry.playerName} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default LeaderboardTable;
