import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { teeSheetService } from '../services/teeSheetService';
import { PublicTeeSheet } from '../types';
import { formatDateSafe } from '../utils/dateUtils';
import { formatStartCell, publicStartColumn } from '../utils/teeSheetLayout';

/** Un grupo por renglón en celular; tabla con los cuatro jugadores en escritorio. */
const PublicTeeSheetGrid = ({ sheet }: { sheet: PublicTeeSheet }) => {
  const startTitle = publicStartColumn(sheet.groups);
  return (
    <div className="text-pencil">
      <ul className="divide-y divide-line rounded-md border border-line bg-white lg:hidden">
        {sheet.groups.map((group, index) => (
          <li key={index} className="p-4">
            {startTitle && (
              <p className="mb-2 text-xl font-extrabold leading-tight tabular-nums">
                <span className="sr-only">{startTitle}: </span>
                {formatStartCell(group.holeNumber, group.teeTime)}
              </p>
            )}
            <ul className="space-y-1.5 border-l-4 border-primary pl-3 text-lg leading-snug">
              {playerNames(group).filter(Boolean).map((name, slot) => (
                <li key={slot} className="break-words">{name}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-md border border-line bg-white lg:block">
        <table className="w-full table-fixed text-left text-base">
          <thead className="bg-mist">
            <tr className="[&_th]:px-4 [&_th]:py-3 [&_th]:font-bold">
              {startTitle && <th scope="col" className="w-48">{startTitle}</th>}
              <th scope="col">Jugador 1</th>
              <th scope="col">Jugador 2</th>
              <th scope="col">Jugador 3</th>
              <th scope="col">Jugador 4</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sheet.groups.map((group, index) => (
              <tr key={index}>
                {startTitle && (
                  <th scope="row" className="px-4 py-3 text-lg font-extrabold tabular-nums">
                    {formatStartCell(group.holeNumber, group.teeTime)}
                  </th>
                )}
                {playerNames(group).map((name, slot) => (
                  <td key={slot} className="break-words px-4 py-3">{name}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const playerNames = (group: PublicTeeSheet['groups'][number]) => [
  group.player1Name,
  group.player2Name,
  group.player3Name,
  group.player4Name,
];

const PublicTeeSheetPage = () => {
  const { codigo } = useParams<{ codigo: string }>();
  const [sheet, setSheet] = useState<PublicTeeSheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      if (!codigo) {
        setError('Torneo inválido');
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const data = await teeSheetService.getPublic(codigo);
        setSheet(data);
        setError('');
      } catch (err: unknown) {
        const message =
          typeof err === 'object' && err && 'response' in err
            ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
            : undefined;
        setError(message || 'No se pudieron cargar las salidas');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [codigo]);

  if (loading) return <div className="loading">Cargando salidas...</div>;
  if (!sheet) return <div className="error-message">{error || 'No se encontraron las salidas'}</div>;

  return (
    <div>
      <div className="leaderboard-header">
        <div className="tournament-info">
          <h1>{sheet.tournamentName}</h1>
          <div className="tournament-details">
            <span className="detail-item">
              <strong>Campo:</strong> {sheet.courseName}
            </span>
            <span className="detail-item">
              <strong>Fecha:</strong> {formatDateSafe(sheet.fechaInicio)}
            </span>
          </div>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {!sheet.published ? (
        <div className="empty-state">Las salidas todavía no fueron publicadas.</div>
      ) : (
        <PublicTeeSheetGrid sheet={sheet} />
      )}
    </div>
  );
};

export default PublicTeeSheetPage;
