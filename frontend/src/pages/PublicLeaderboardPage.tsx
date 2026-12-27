import { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { tournamentService } from '../services/tournamentService';
import { leaderboardService } from '../services/leaderboardService';
import { Tournament, LeaderboardEntry, TournamentScore } from '../types';
import Table from '../components/Table';
import Tabs, { Tab } from '../components/Tabs';
import PublicScorecardModal, { PublicPlayerName, PublicScorecardOpenRequest } from '../components/PublicScorecardModal';
import { formatDateSafe } from '../utils/dateUtils';
import { standardRank } from '../utils/ranking';
import { getScorecardStatusLabel } from '../utils/scorecardStatusLabel';
import SearchField from '../components/SearchField';
import { cn } from '@/lib/utils';

const PRIZE_LABELS: Record<string, string> = {
  LONG_DRIVER: 'Long Driver',
  BEST_DRIVER: 'Best Driver',
  BEST_APPROACH: 'Best Approach',
};

const PublicLeaderboardPage = () => {
  const { codigo } = useParams<{ codigo: string }>();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [tournamentScores, setTournamentScores] = useState<TournamentScore[]>([]);
  const [activeTab, setActiveTab] = useState<string>('general');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [scorecardRequest, setScorecardRequest] = useState<PublicScorecardOpenRequest | null>(null);

  useEffect(() => {
    loadData();
  }, [codigo]);

  useEffect(() => {
    if (tournament?.tipo === 'CLASICO' && tournament.scoringConfig != null && tournament.categories && tournament.categories.length > 0) {
      const sorted = [...tournament.categories].sort((a, b) => a.handicapMin - b.handicapMin);
      if (sorted[0]?.id) setActiveTab(sorted[0].id.toString());
    }
  }, [tournament?.tipo, tournament?.scoringConfig, tournament?.categories]);

  const loadData = async () => {
    if (!codigo) return;
    try {
      setLoading(true);
      
      const tournamentData = await tournamentService.getByCodigo(codigo);
      setTournament(tournamentData);

      const isClasic = tournamentData.tipo === 'CLASICO' && tournamentData.scoringConfig != null;
      const isFrutales = tournamentData.tipo === 'FRUTALES' && tournamentData.scoringConfig != null;
      const promises: [Promise<LeaderboardEntry[]>, Promise<TournamentScore[]>?] = [
        leaderboardService.getPublicLeaderboard(codigo),
        isClasic ? leaderboardService.getPublicClasicScores(codigo)
          : isFrutales ? leaderboardService.getPublicFrutalesScores(codigo)
          : undefined,
      ];
      const [leaderboardData, scoresData] = await Promise.all(promises);
      setLeaderboard(leaderboardData);
      setTournamentScores(scoresData ?? []);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'No se pudo cargar el leaderboard');
    } finally {
      setLoading(false);
    }
  };

  // Mapa global (FRUTALES o CLASICO Scratch según tab)
  const globalScoreMap = useMemo(() => {
    const map = new Map<number, TournamentScore>();
    tournamentScores.filter(ts => ts.scoreType === 'GLOBAL' || ts.scoreType == null)
      .forEach(ts => map.set(ts.playerId, ts));
    return map;
  }, [tournamentScores]);

  const categoryScoreMap = useMemo(() => {
    const map = new Map<number, Map<number, TournamentScore>>();
    tournamentScores.filter(ts => ts.scoreType === 'CATEGORY' && ts.categoryId != null)
      .forEach(ts => {
        const catId = ts.categoryId!;
        if (!map.has(catId)) map.set(catId, new Map());
        map.get(catId)!.set(ts.playerId, ts);
      });
    return map;
  }, [tournamentScores]);

  const scratchScoreMap = useMemo(() => {
    const map = new Map<number, TournamentScore>();
    tournamentScores.filter(ts => ts.scoreType === 'SCRATCH')
      .forEach(ts => map.set(ts.playerId, ts));
    return map;
  }, [tournamentScores]);

  const activeScoreMap = useMemo((): Map<number, TournamentScore> => {
    if (tournament?.tipo === 'CLASICO' && tournament?.scoringConfig != null) {
      if (activeTab === 'scratch') return scratchScoreMap;
      const catId = parseInt(activeTab);
      if (!isNaN(catId)) return categoryScoreMap.get(catId) ?? new Map();
      return new Map();
    }
    return globalScoreMap;
  }, [tournament?.tipo, tournament?.scoringConfig, activeTab, globalScoreMap, categoryScoreMap, scratchScoreMap]);

  const daPlayerIds = useMemo(() => {
    if (!tournament?.scoringConfig || tournamentScores.length === 0) return new Set<number>();
    const scoresForTab = Array.from(activeScoreMap.values());
    const byNeto = new Map<string, number[]>();
    for (const entry of scoresForTab) {
      if (entry.status !== 'DELIVERED' || entry.scoreNeto == null || entry.position == null || entry.position > 6) continue;
      const key = entry.scoreNeto.toString();
      const ids = byNeto.get(key) || [];
      ids.push(entry.playerId);
      byNeto.set(key, ids);
    }
    const result = new Set<number>();
    for (const ids of byNeto.values()) {
      if (ids.length > 1) ids.forEach(pid => result.add(pid));
    }
    return result;
  }, [tournamentScores, activeScoreMap, tournament?.scoringConfig]);

  // Build tabs based on tournament categories (excluding "Sin Categoría")
  const tabs = useMemo((): Tab[] => {
    if (!tournament || !tournament.categories || tournament.categories.length === 0) return [];

    // Solo se comporta como CLASICO con admin (sin tab General) si tiene scoringConfig
    const isClasic = tournament.tipo === 'CLASICO' && tournament.scoringConfig != null;
    const tabsList: Tab[] = [];

    if (!isClasic) {
      tabsList.push({ id: 'general', label: 'General', count: leaderboard.filter(e => e.status === 'DELIVERED').length });
    }

    const sortedCategories = [...tournament.categories].sort((a, b) => a.handicapMin - b.handicapMin);
    sortedCategories.forEach(category => {
      if (!category.id) return;
      const count = isClasic
        ? (categoryScoreMap.get(category.id)?.size ?? leaderboard.filter(e => e.categoryId === category.id && e.status === 'DELIVERED').length)
        : leaderboard.filter(e => e.categoryId === category.id && e.status === 'DELIVERED').length;
      tabsList.push({
        id: category.id.toString(),
        label: `${category.nombre} (${category.handicapMin}-${category.handicapMax})`,
        count,
      });
    });

    // Scratch tab: para CLASICO mostrar total de inscriptos (con o sin scores calculados)
    const scratchCount = isClasic
      ? leaderboard.length
      : leaderboard.filter(e => e.status === 'DELIVERED').length;
    tabsList.push({ id: 'scratch', label: 'Scratch', count: scratchCount });

    return tabsList;
  }, [tournament, leaderboard, categoryScoreMap, scratchScoreMap]);

  // Índice rápido: playerId → LeaderboardEntry
  const leaderboardByPlayerId = useMemo(() => {
    const map = new Map<number, LeaderboardEntry>();
    leaderboard.forEach(e => map.set(e.playerId, e));
    return map;
  }, [leaderboard]);

  // Filter leaderboard based on active tab. Includes ALL players:
  // con posición primero → con participación sin posición → sin score al final (position 0 → muestra "-").
  const filteredByCategory = useMemo(() => {
    const isClasic = tournament?.tipo === 'CLASICO' && tournament?.scoringConfig != null;
    // Cuando el torneo calcula puntos (tiene scoringConfig), se usa posición secuencial clásica
    const hasScoring = tournament?.scoringConfig != null;

    const assignPositions = (
      ranked: LeaderboardEntry[],
      participation: LeaderboardEntry[],
      noScore: LeaderboardEntry[],
      getScore: (e: LeaderboardEntry) => number = (e) => e.scoreNeto ?? 9999
    ): LeaderboardEntry[] => [
      ...ranked.map((e, i) => ({
        ...e,
        position: hasScoring ? i + 1 : standardRank(ranked, i, getScore),
      })),
      ...participation.map(e => ({ ...e, position: 0 })),
      ...noScore.map(e => ({ ...e, position: 0 })),
    ];

    if (activeTab === 'scratch') {
      if (isClasic) {
        if (scratchScoreMap.size > 0) {
          // CLÁSICO con scores: en scratchScoreMap ordenados por posición primero, luego sin posición, luego sin score
          const ranked = leaderboard
            .filter(e => scratchScoreMap.has(e.playerId) && scratchScoreMap.get(e.playerId)!.position != null)
            .sort((a, b) => (scratchScoreMap.get(a.playerId)!.position!) - (scratchScoreMap.get(b.playerId)!.position!));
          const participation = leaderboard
            .filter(e => scratchScoreMap.has(e.playerId) && scratchScoreMap.get(e.playerId)!.position == null);
          const noScore = leaderboard.filter(e => !scratchScoreMap.has(e.playerId));
          return assignPositions(ranked, participation, noScore, e => scratchScoreMap.get(e.playerId)?.scoreGross ?? 9999);
        }
        // CLÁSICO sin scores: entregados primero por gross, el resto al final
        const ranked = leaderboard
          .filter(e => e.status === 'DELIVERED')
          .sort((a, b) => (a.scoreGross ?? 9999) - (b.scoreGross ?? 9999));
        return assignPositions(ranked, [], leaderboard.filter(e => e.status !== 'DELIVERED'), e => e.scoreGross ?? 9999);
      }
      // FRUTALES/básico scratch: entregados por gross, el resto al final
      const ranked = leaderboard
        .filter(e => e.status === 'DELIVERED')
        .sort((a, b) => (a.scoreGross ?? 9999) - (b.scoreGross ?? 9999));
      return assignPositions(ranked, [], leaderboard.filter(e => e.status !== 'DELIVERED'), e => e.scoreGross ?? 9999);
    }

    if (activeTab === 'general') {
      // Sin categorías específicas: entregados primero (ordenados por activeScoreMap o scoreNeto), resto al final
      let delivered = leaderboard.filter(e => e.status === 'DELIVERED');
      if (activeScoreMap.size > 0) {
        delivered = [...delivered].sort((a, b) =>
          (activeScoreMap.get(a.playerId)?.position ?? 9999) - (activeScoreMap.get(b.playerId)?.position ?? 9999));
      }
      return assignPositions(
        delivered, [], leaderboard.filter(e => e.status !== 'DELIVERED'),
        e => activeScoreMap.size > 0 ? (activeScoreMap.get(e.playerId)?.scoreNeto ?? 9999) : (e.scoreNeto ?? 9999)
      );
    }

    // Tab de categoría
    const catId = parseInt(activeTab);
    const catScoreMap = categoryScoreMap.get(catId) ?? new Map<number, TournamentScore>();

    if (isClasic && catScoreMap.size > 0) {
      // CLÁSICO con scores: usar categoryScoreMap como fuente primaria de jugadores de esta categoría.
      // Esto incluye tanto los DELIVERED (con posición) como los CANCELLED (sin posición, solo participación).
      const ranked = Array.from(catScoreMap.entries())
        .filter(([, s]) => s.position != null)
        .sort(([, a], [, b]) => a.position! - b.position!)
        .map(([pid]) => leaderboardByPlayerId.get(pid))
        .filter(Boolean) as LeaderboardEntry[];

      const participation = Array.from(catScoreMap.entries())
        .filter(([, s]) => s.position == null)
        .map(([pid]) => leaderboardByPlayerId.get(pid))
        .filter(Boolean) as LeaderboardEntry[];

      // Jugadores inscriptos en esta categoría en el leaderboard sin ningún score calculado
      const scoredPlayerIds = new Set(catScoreMap.keys());
      const noScore = leaderboard.filter(e => e.categoryId === catId && !scoredPlayerIds.has(e.playerId));

      return assignPositions(ranked, participation, noScore, e => catScoreMap.get(e.playerId)?.scoreNeto ?? 9999);
    }

    // Caso básico (sin scoring CLÁSICO): filtrar por categoryId del leaderboard
    const withDelivered = leaderboard
      .filter(e => e.categoryId === catId && e.status === 'DELIVERED')
      .sort((a, b) => (activeScoreMap.get(a.playerId)?.position ?? 9999) - (activeScoreMap.get(b.playerId)?.position ?? 9999));
    const withoutDelivered = leaderboard.filter(e => e.categoryId === catId && e.status !== 'DELIVERED');
    return assignPositions(
      withDelivered, [], withoutDelivered,
      e => activeScoreMap.size > 0 ? (activeScoreMap.get(e.playerId)?.scoreNeto ?? 9999) : (e.scoreNeto ?? 9999)
    );
  }, [leaderboard, leaderboardByPlayerId, activeTab, activeScoreMap, categoryScoreMap, scratchScoreMap, tournament?.tipo]);

  const getScoreToPar = (scoreToPar: number) => {
    if (scoreToPar === 0) return 'E';
    if (scoreToPar > 0) return `+${scoreToPar}`;
    return `${scoreToPar}`;
  };

  // Apply search filter to the category-filtered leaderboard
  const filteredLeaderboard = searchQuery
    ? filteredByCategory.filter((entry: LeaderboardEntry) =>
        `${entry.playerName} ${entry.matricula} ${entry.clubOrigen || ''}`.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : filteredByCategory;

  const hasScoringData = tournament?.scoringConfig != null && tournamentScores.length > 0;

  const columns = [
    {
      header: 'Pos',
      accessor: (row: LeaderboardEntry) => {
        const label = getScorecardStatusLabel(row.status, Boolean(row.scorecardId));
        if (label) return <span className="text-base font-bold text-pencil-soft">{label.code}</span>;
        return row.position && row.position > 0 ? (
          <span className={cn('inline-flex size-10 items-center justify-center rounded-md text-xl font-extrabold', row.position === 1 ? 'bg-tee' : 'bg-mist')}>{row.position}</span>
        ) : (
          <span>-</span>
        );
      },
      width: '70px',
    },
    {
      header: 'Jugador',
      accessor: (row: LeaderboardEntry) => (
        <PublicPlayerName
          name={row.playerName}
          status={row.status}
          scorecardId={row.scorecardId}
          onOpen={() =>
            setScorecardRequest({
              scorecardId: row.scorecardId,
              playerName: row.playerName,
              handicapIndex: row.handicapIndex,
              handicapCourse: row.handicapCourse,
              tournamentId: tournament?.id,
            })
          }
        />
      ),
      sortValue: (row: LeaderboardEntry) => row.playerName,
      truncate: true,
      width: '15%',
    },
    { header: 'Matrícula', accessor: 'matricula' as keyof LeaderboardEntry, width: '10%' },
    {
      header: 'HCP I',
      accessor: (row: LeaderboardEntry) => row.handicapIndex?.toFixed(1) || '-',
      width: '8%',
    },
    {
      header: 'HCP C',
      accessor: (row: LeaderboardEntry) => row.handicapCourse?.toFixed(1) || '-',
      width: '8%',
    },
    { 
      header: 'Gross', 
      accessor: (row: LeaderboardEntry) => row.status === 'DELIVERED' ? row.scoreGross : '-',
      width: '7%' 
    },
    { 
      header: 'Neto', 
      accessor: (row: LeaderboardEntry) => row.status === 'DELIVERED' ? <strong>{row.scoreNeto}</strong> : '-',
      width: '7%' 
    },
    {
      header: 'To Par',
      accessor: (row: LeaderboardEntry) => {
        if (row.scoreGross == null) return <span>-</span>;
        // Scratch de CLASICO: To Par sobre Gross. Resto de tabs: To Par sobre Neto.
        const toPar = (tournament?.tipo === 'CLASICO' && tournament.scoringConfig != null && activeTab === 'scratch')
          ? row.scoreGross - (row.totalPar ?? 0)
          : row.scoreToPar;
        if (toPar == null) return <span>-</span>;
        return (
          <span className={cn('font-bold', toPar < 0 ? 'text-green-800' : toPar > 0 ? 'text-red-700' : 'text-pencil')}>
            {getScoreToPar(toPar)}
          </span>
        );
      },
      width: '8%',
    },
    ...(hasScoringData && tournament.scoringConfig!.birdiePoints > 0 ? [{
      header: 'Birdie',
      accessor: (row: LeaderboardEntry) => activeScoreMap.get(row.playerId)?.birdieCount || '-',
      width: '5%',
    }] : []),
    ...(hasScoringData && tournament.scoringConfig!.eaglePoints > 0 ? [{
      header: 'Aguila',
      accessor: (row: LeaderboardEntry) => activeScoreMap.get(row.playerId)?.eagleCount || '-',
      width: '5%',
    }] : []),
    ...(hasScoringData && tournament.scoringConfig!.acePoints > 0 ? [{
      header: 'Ace',
      accessor: (row: LeaderboardEntry) => activeScoreMap.get(row.playerId)?.aceCount || '-',
      width: '5%',
    }] : []),
    ...(hasScoringData ? [{
      header: 'Puntos',
      accessor: (row: LeaderboardEntry) => {
        const ts = activeScoreMap.get(row.playerId);
        if (!ts) return <span>-</span>;
        return (
          <strong className="text-lg">
            {ts.totalPoints}{daPlayerIds.has(row.playerId) ? ' (DA)' : ''}
          </strong>
        );
      },
      width: '7%',
    }] : []),
    { header: 'Club', accessor: (row: LeaderboardEntry) => row.clubOrigen || '-', width: '12%' },
    ...(!hasScoringData ? [{ 
      header: 'Categoría', 
      accessor: (row: LeaderboardEntry) => row.categoryName || '-',
      width: '12%',
    }] : []),
  ];

  if (loading) return <div className="loading">Cargando leaderboard...</div>;

  return (
    <div className="leaderboard-page">
      <div className="leaderboard-header">
        <div className="tournament-info">
          <h1>{tournament?.nombre}</h1>
          {tournament?.estado === 'FINALIZED' && <span className="final-badge">Resultados finales</span>}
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
          {(tournament?.prizes || []).length > 0 && (
            <dl className="mt-3 space-y-1 text-base">
              {(tournament?.prizes || []).map((prize) => (
                <div key={prize.id} className="flex flex-wrap gap-x-1.5">
                  <dt className="text-pencil-soft">{PRIZE_LABELS[prize.prizeType] || prize.prizeType}</dt>
                  <dd className="font-bold">{prize.winnerName || 'Pendiente'}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      {tournament && tabs.length > 0 && (
        <Tabs 
          tabs={tabs} 
          activeTab={activeTab} 
          onTabChange={setActiveTab} 
        />
      )}

      <SearchField
        className="mb-5"
        label="Buscar jugadores por nombre, matrícula o club"
        value={searchQuery}
        onChange={setSearchQuery}
        summary={`Mostrando ${filteredLeaderboard.length} de ${filteredByCategory.length} jugadores.`}
      />

      {error && <div className="error-message">{error}</div>}

      {filteredByCategory.length === 0 ? (
        <div className="empty-state">
          <h2>Sin inscriptos</h2>
          <p>No hay jugadores inscriptos en esta categoría</p>
        </div>
      ) : (
        <>
          <Table 
            data={filteredLeaderboard} 
            columns={columns} 
            emptyMessage="No hay jugadores que coincidan con la búsqueda"
            getRowKey={(row) => row.playerId}
          />
          <div className="update-info">
            <span>Tarjetas entregadas: {filteredByCategory.filter(e => e.status === 'DELIVERED').length}</span>
            {filteredByCategory.some(e => e.status !== 'DELIVERED') && (
              <span>
                Total inscriptos: {filteredByCategory.length}
              </span>
            )}
          </div>
        </>
      )}

      <PublicScorecardModal request={scorecardRequest} onClose={() => setScorecardRequest(null)} />
    </div>
  );
};

export default PublicLeaderboardPage;
