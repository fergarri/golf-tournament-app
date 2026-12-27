import { Link } from 'react-router-dom';
import { Tournament } from '../types';
import { TableAction } from './Table';
import ActionMenu, { ActionMenuItem } from './ActionMenu';
import { Badge } from './ui/badge';
import { getAriaSort, SortButton, SortColumn, SortSelect, useTableSort } from './TableSort';
import { formatDateSafe } from '../utils/dateUtils';
import { getTournamentStatus } from '../utils/tournamentStatus';
import { cn } from '@/lib/utils';

interface TournamentTableProps {
  tournaments: Tournament[];
  actions: TableAction<Tournament>[];
  emptyMessage: string;
  showType?: boolean;
}

const COLUMNS: SortColumn<Tournament>[] = [
  { key: 'nombre', label: 'Torneo', value: (t) => t.nombre },
  { key: 'courseName', label: 'Campo', value: (t) => t.courseName },
  { key: 'tipo', label: 'Tipo', value: (t) => t.tipo },
  { key: 'fechaInicio', label: 'Fecha', value: (t) => t.fechaInicio },
  { key: 'estado', label: 'Estado', value: (t) => t.estado },
  { key: 'currentInscriptos', label: 'Inscriptos', value: (t) => t.currentInscriptos },
  { key: 'codigo', label: 'Código', value: (t) => t.codigo },
];

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const TYPES: Record<string, string> = { CLASICO: 'Clásico', FRUTALES: 'Frutales' };

const getLeaderboardPath = (tournament: Tournament) =>
  tournament.tipo === 'FRUTALES'
    ? `/tournaments/${tournament.id}/frutales-leaderboard`
    : `/tournaments/${tournament.id}/leaderboard`;

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const Occupancy = ({ tournament }: { tournament: Tournament }) => {
  const { currentInscriptos, limiteInscriptos } = tournament;
  const percentage = limiteInscriptos ? Math.round((currentInscriptos / limiteInscriptos) * 100) : 0;
  return (
    <>
      {currentInscriptos}
      {limiteInscriptos ? ` de ${limiteInscriptos}` : ''}
      {percentage >= 80 && (
        <span className={cn('font-semibold', percentage >= 100 ? 'text-red-700' : 'text-amber-800')}>
          {' '}{percentage >= 100 ? '(lleno)' : `(${percentage}% lleno)`}
        </span>
      )}
    </>
  );
};

const DateBlock = ({ tournament }: { tournament: Tournament }) => {
  const [year, month, day] = (tournament.fechaInicio ?? '').split('T')[0].split('-');
  return (
    <div
      className={cn(
        'flex w-14 shrink-0 flex-col items-center self-start rounded-md py-2 leading-none',
        getTournamentStatus(tournament.estado).className
      )}
    >
      {day ? (
        <time dateTime={`${year}-${month}-${day}`} className="flex flex-col items-center gap-1">
          <span className="text-2xl font-extrabold leading-none tabular-nums">{Number(day)}</span>
          <span className="text-base font-semibold leading-none">{MONTHS[Number(month) - 1]}</span>
          <span className="text-sm leading-none tabular-nums">{year}</span>
        </time>
      ) : (
        <span className="px-1 text-center text-sm">Sin fecha</span>
      )}
    </div>
  );
};

/** Torneos: lista en pantallas chicas y tabla ordenable desde `xl`. */
const TournamentTable = ({ tournaments, actions, emptyMessage, showType = false }: TournamentTableProps) => {
  const columns = COLUMNS.filter((column) => showType || column.key !== 'tipo');

  const { rows, sort, setSort } = useTableSort(tournaments, columns);

  const getMenuItems = (tournament: Tournament): ActionMenuItem[] =>
    actions
      .filter((action) => !action.show || action.show(tournament))
      .map((action) => ({
        label: typeof action.label === 'function' ? action.label(tournament) : action.label,
        onClick: () => action.onClick(tournament),
        variant: action.variant,
        icon: action.icon,
      }));

  if (tournaments.length === 0) {
    return (
      <p className="rounded-md border border-line bg-white px-4 py-10 text-center text-lg text-pencil-soft">
        {emptyMessage}
      </p>
    );
  }

  return (
    <>
      {/* Celular y tablet */}
      <div className="xl:hidden">
        {tournaments.length > 1 && (
          <SortSelect id="tournament-sort" columns={columns} sort={sort} onChange={setSort} />
        )}

        <ul className="divide-y divide-line rounded-md border border-line bg-white">
          {rows.map((tournament) => (
            <li key={tournament.id} className="flex gap-4 p-4">
              <DateBlock tournament={tournament} />
              <div className="min-w-0 flex-1">
                <Link
                  to={getLeaderboardPath(tournament)}
                  className={cn(
                    'block break-words rounded-sm text-xl font-bold leading-snug text-fairway underline decoration-line decoration-2 underline-offset-4',
                    focusRing
                  )}
                >
                  {tournament.nombre}
                </Link>
                <p className="mt-1 break-words text-base text-pencil-soft">{tournament.courseName || '-'}</p>
                <p className="mt-2 text-base font-semibold">
                  {getTournamentStatus(tournament.estado).label}
                  {showType && `, ${(TYPES[tournament.tipo] ?? tournament.tipo).toLowerCase()}`}
                </p>
                <p className="text-base">Inscriptos: <Occupancy tournament={tournament} /></p>
                <p className="text-base">Código: <span className="font-semibold">{tournament.codigo}</span></p>
                <div className="mt-3">
                  <ActionMenu items={getMenuItems(tournament)} appearance="brand" subject={tournament.nombre} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Escritorio */}
      <div className="hidden overflow-x-auto rounded-md border border-line bg-white xl:block">
        <table className="w-full text-left text-base">
          <thead className="bg-mist">
            <tr>
              {columns.map(({ key, label }) => (
                <th key={key} scope="col" aria-sort={getAriaSort(sort, key)} className="px-1 first:pl-2">
                  <SortButton columnKey={key} label={label} sort={sort} onChange={setSort} />
                </th>
              ))}
              <th scope="col" className="px-3 font-bold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((tournament) => {
              const status = getTournamentStatus(tournament.estado);
              return (
                <tr key={tournament.id} className="hover:bg-mist/40">
                  <td className="py-3 pl-4 pr-3">
                    <Link
                      to={getLeaderboardPath(tournament)}
                      title={tournament.nombre}
                      className={cn(
                        'block max-w-[22rem] truncate rounded-sm font-bold text-fairway underline-offset-4 hover:underline',
                        focusRing
                      )}
                    >
                      {tournament.nombre}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-pencil-soft">{tournament.courseName || '-'}</td>
                  {showType && <td className="px-3 py-3">{TYPES[tournament.tipo] ?? tournament.tipo}</td>}
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                    {formatDateSafe(tournament.fechaInicio)}
                  </td>
                  <td className="px-3 py-3">
                    <Badge className={cn('whitespace-nowrap rounded-sm text-sm', status.className)}>
                      {status.label}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 tabular-nums"><Occupancy tournament={tournament} /></td>
                  <td className="px-3 py-3 font-semibold">{tournament.codigo}</td>
                  <td className="px-3 py-2">
                    <ActionMenu items={getMenuItems(tournament)} appearance="brand" subject={tournament.nombre} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default TournamentTable;
