import { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { tournamentService } from '../services/tournamentService';
import { leaderboardService } from '../services/leaderboardService';
import { Tournament, FrutalesScore } from '../types';
import Table from '../components/Table';
import PublicScorecardModal, { PublicPlayerName, PublicScorecardOpenRequest } from '../components/PublicScorecardModal';
import { formatDateSafe } from '../utils/dateUtils';
import { getScorecardStatusLabel } from '../utils/scorecardStatusLabel';
import SearchField from '../components/SearchField';
import { cn } from '@/lib/utils';

const FRUTALES_POINTS = [
  { label: '1er puesto', points: 12 },
  { label: '2do puesto', points: 10 },
  { label: '3er puesto', points: 8 },
  { label: '4to puesto', points: 6 },
  { label: '5to puesto', points: 4 },
  { label: '6to puesto', points: 2 },
  { label: 'Participación', points: 1 },
  { label: 'Cada birdie', points: 1 },
  { label: 'Cada águila', points: 5 },
  { label: 'Hoyo en 1', points: 10 },
];

const PublicFrutalesLeaderboardPage = () => {
  const { codigo } = useParams<{ codigo: string }>();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [frutalesScores, setFrutalesScores] = useState<FrutalesScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [scorecardRequest, setScorecardRequest] = useState<PublicScorecardOpenRequest | null>(null);

  useEffect(() => {
    loadData();
  }, [codigo]);

  const loadData = async () => {
    if (!codigo) return;
    try {
      setLoading(true);
      const tournamentData = await tournamentService.getByCodigo(codigo);
      setTournament(tournamentData);

      const scores = await leaderboardService.getPublicFrutalesScores(codigo);
      setFrutalesScores(scores);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'No se pudo cargar el leaderboard');
    } finally {
      setLoading(false);
    }
  };

  const filteredScores = searchQuery
    ? frutalesScores.filter((entry: FrutalesScore) =>
        `${entry.playerName} ${entry.matricula}`.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : frutalesScores;

  const daPlayerIds = useMemo(() => {
    const byNeto = new Map<string, number[]>();
    for (const entry of frutalesScores) {
      if (
        entry.status !== 'DELIVERED' ||
        entry.scoreNeto == null ||
        entry.position == null ||
        entry.position > 6
      ) continue;
      const key = entry.scoreNeto.toString();
      const ids = byNeto.get(key) || [];
      ids.push(entry.playerId);
      byNeto.set(key, ids);
    }

    const result = new Set<number>();
    for (const ids of byNeto.values()) {
      if (ids.length > 1) {
        ids.forEach((id) => result.add(id));
      }
    }
    return result;
  }, [frutalesScores]);

  const columns = [
    {
      header: 'Pos',
      accessor: (row: FrutalesScore) => {
        const label = getScorecardStatusLabel(row.status);
        if (label) return <span className="text-base font-bold text-pencil-soft">{label.code}</span>;
        if (row.position) return <span className={cn('inline-flex size-10 items-center justify-center rounded-md text-xl font-extrabold', row.position === 1 ? 'bg-tee' : 'bg-mist')}>{row.position}</span>;
        return <span>-</span>;
      },
      width: '70px',
    },
    {
      header: 'Jugador',
      accessor: (row: FrutalesScore) => (
        <PublicPlayerName
          name={row.playerName}
          status={row.status}
          scorecardId={row.scorecardId}
          onOpen={() =>
            setScorecardRequest({
              scorecardId: row.scorecardId!,
              playerName: row.playerName,
              handicapIndex: row.handicapIndex,
              handicapCourse: row.handicapCourse,
              tournamentId: tournament?.id,
            })
          }
        />
      ),
      sortValue: (row: FrutalesScore) => row.playerName,
      truncate: true,
      width: '18%',
    },
    { header: 'Matrícula', accessor: 'matricula' as keyof FrutalesScore, width: '10%' },
    {
      header: 'HCP Index',
      accessor: (row: FrutalesScore) => row.handicapIndex?.toFixed(1) || '-',
      width: '8%',
    },
    {
      header: 'HCP Course',
      accessor: (row: FrutalesScore) => row.handicapCourse?.toFixed(1) || '-',
      width: '8%',
    },
    {
      header: 'Gross',
      accessor: (row: FrutalesScore) => row.scoreGross || '-',
      width: '7%',
    },
    {
      header: 'Neto',
      accessor: (row: FrutalesScore) => {
        return row.scoreNeto != null ? <strong>{row.scoreNeto}</strong> : '-';
      },
      width: '7%',
    },
    {
      header: 'Birdie',
      accessor: (row: FrutalesScore) => row.birdieCount || '-',
      width: '6%',
    },
    {
      header: 'Aguila',
      accessor: (row: FrutalesScore) => row.eagleCount || '-',
      width: '6%',
    },
    {
      header: 'Ace',
      accessor: (row: FrutalesScore) => row.aceCount || '-',
      width: '6%',
    },
    {
      header: 'Puntos',
      accessor: (row: FrutalesScore) => (
        <strong className="text-lg">
          {row.totalPoints}
          {daPlayerIds.has(row.playerId) ? ' (DA)' : ''}
        </strong>
      ),
      width: '8%',
    },
  ];

  if (loading) return <div className="loading">Cargando leaderboard...</div>;

  return (
    <div className="leaderboard-page">
      <div className="leaderboard-header">
        <div className="tournament-info">
          <h1>{tournament?.nombre}</h1>
          {tournament?.doublePoints && <span className="final-badge">Fecha doble</span>}
          {tournament?.estado === 'FINALIZED' && <span className="final-badge">Resultados finales, fecha {formatDateSafe(tournament.fechaInicio)}</span>}
          <div className="tournament-details">
            <span className="detail-item">
              <strong>Campo:</strong> {tournament?.courseName}
            </span>
            <span className="detail-item">
              <strong>Fecha:</strong> {tournament?.fechaInicio ? formatDateSafe(tournament.fechaInicio) : ''}
            </span>
            <span className="detail-item">
              <strong>Estado:</strong> {tournament?.estado === 'IN_PROGRESS' ? 'En Proceso' : tournament?.estado === 'FINALIZED' ? 'Finalizado' : 'Pendiente'}
            </span>
            <span className="detail-item">
              <strong>Jugadores:</strong> {tournament?.currentInscriptos}
            </span>
          </div>
        </div>
      </div>

      <SearchField
        className="mb-5"
        label="Buscar jugadores por nombre o matrícula"
        value={searchQuery}
        onChange={setSearchQuery}
        summary={`Mostrando ${filteredScores.length} de ${frutalesScores.length} jugadores.`}
      />

      {error && <div className="error-message">{error}</div>}

      {frutalesScores.length === 0 ? (
        <div className="empty-state">
          <h2>No hay Resultados Disponibles</h2>
          <p>No hay resultados calculados para este torneo aún</p>
        </div>
      ) : (
        <>
          <Table
            data={filteredScores}
            columns={columns}
            emptyMessage="No hay jugadores que coincidan con la búsqueda"
            getRowKey={(row) => row.playerId}
          />
          <div className="update-info">
            <span className="live-indicator"></span>
            <span>
              Cantidad de jugadores de la fecha: {frutalesScores.length}
            </span>
          </div>

          <section className="mt-4 max-w-3xl space-y-4 text-base text-pencil">
            <h2 className="text-xl font-bold">Cómo se suman los puntos</h2>
            <dl className="flex flex-wrap gap-2 tabular-nums">
              {FRUTALES_POINTS.map(({ label, points }) => (
                <div key={label} className="flex gap-1.5 rounded-sm bg-mist px-2.5 py-1">
                  <dt>{label}</dt>
                  <dd className="font-bold">{points}</dd>
                </div>
              ))}
            </dl>
            <p>
              A los jugadores que obtengan el 1er puesto de una fecha con resultado neto bajo par de cancha para
              9 hoyos se les descontará de su HCP Course, en su siguiente participación, la diferencia de golpes
              bajo el par.
            </p>
            <dl className="space-y-1">
              {[
                ['DA', 'Desempate automático'],
                ['NM', 'No marcó'],
                ['DS', 'Descalificado'],
              ].map(([code, meaning]) => (
                <div key={code} className="flex gap-2">
                  <dt className="w-8 font-bold">{code}</dt>
                  <dd>{meaning}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}

      <PublicScorecardModal request={scorecardRequest} onClose={() => setScorecardRequest(null)} />
    </div>
  );
};

export default PublicFrutalesLeaderboardPage;
