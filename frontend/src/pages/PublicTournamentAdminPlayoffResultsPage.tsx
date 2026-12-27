import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { tournamentAdminPlayoffResultService } from '../services/tournamentAdminPlayoffResultService';
import { TournamentAdminPlayoffResults, TournamentAdminPlayoffResultRow } from '../types';
import { standardRank } from '../utils/ranking';
import PointsTable from '../components/PointsTable';
import Tabs from '../components/Tabs';

const CATEGORY_COLORS = ['#d8f97e', '#92faee', '#eeaaf1', '#f1c9aa'];
const CATEGORY_TEXT_COLORS = ['#1f3d06', '#0a3532', '#4a1050', '#5c3510'];

type PlayoffTab = 'hcp' | 'scratch';

const PublicTournamentAdminPlayoffResultsPage = () => {
  const { tournamentAdminId: tournamentAdminIdParam } = useParams<{ tournamentAdminId: string }>();
  const tournamentAdminId = Number(tournamentAdminIdParam);

  const [results, setResults] = useState<TournamentAdminPlayoffResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<PlayoffTab>('hcp');

  useEffect(() => {
    if (!Number.isFinite(tournamentAdminId)) {
      setError('Parámetros inválidos');
      setLoading(false);
      return;
    }

    loadData();
    const interval = setInterval(() => loadData({ silent: true }), 100000);
    return () => clearInterval(interval);
  }, [tournamentAdminId]);

  const loadData = async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    try {
      if (!silent) setLoading(true);
      const data = await tournamentAdminPlayoffResultService.getPublic(tournamentAdminId);
      setResults(data);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando resultados de Play Off');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  if (loading && !results) return <div className="loading">Cargando resultados de Play Off...</div>;
  if (!results) return <div className="error-message">No se encontraron resultados</div>;

  const isClasic = results.tipo === 'CLASICO';
  const hasStages = results.stages.length > 0;
  const hasScratch = isClasic && results.scratchRows !== null && results.scratchRows !== undefined;

  const rawRows: TournamentAdminPlayoffResultRow[] =
    activeTab === 'scratch' && hasScratch ? (results.scratchRows ?? []) : results.rows;

  // Clasificados primero (por posición backend asc), luego no clasificados
  const displayRows: TournamentAdminPlayoffResultRow[] = [
    ...rawRows.filter((r) => r.qualified).sort((a, b) => a.position - b.position),
    ...rawRows.filter((r) => !r.qualified).sort((a, b) => a.position - b.position),
  ];

  const qualifiedCount = displayRows.filter((r) => r.qualified).length;

  // Mapa categoryId → color para el modo PER_CATEGORY
  const categoryColorMap = new Map<number, string>();
  const categoryTextColorMap = new Map<number, string>();
  if (results.categoryLegend) {
    for (const cat of results.categoryLegend) {
      const bg = CATEGORY_COLORS[cat.categoryIndex];
      const text = CATEGORY_TEXT_COLORS[cat.categoryIndex];
      if (bg) {
        categoryColorMap.set(cat.categoryId, bg);
        categoryTextColorMap.set(cat.categoryId, text ?? '#1f3d06');
      }
    }
  }

  const getRowQualifiedStyle = (row: TournamentAdminPlayoffResultRow, isHcpTab: boolean) => {
    if (!row.qualified) return {};
    if (isHcpTab && row.categoryId != null && categoryColorMap.has(row.categoryId)) {
      return {
        background: categoryColorMap.get(row.categoryId),
        color: categoryTextColorMap.get(row.categoryId) ?? '#1f3d06',
      };
    }
    return { background: '#d8f97e', color: '#1f3d06' };
  };

  return (
    <div className="leaderboard-page">
      <div className="leaderboard-header">
        <div className="header-actions">
          <button
            type="button"
            onClick={() => void loadData()}
            className="btn-refresh"
            disabled={loading}
          >
            Actualizar
          </button>
        </div>

        <div className="tournament-info">
          <h1>Resultados Play Off</h1>
          <span className="final-badge">Resultados públicos</span>
          <div className="tournament-details">
            <span className="detail-item">
              <strong>Etapas:</strong> {results.stages.length}
            </span>
            <span className="detail-item">
              <strong>Jugadores:</strong> {displayRows.length}
            </span>
            <span className="detail-item">
              <strong>Clasificados:</strong> {qualifiedCount}
            </span>
          </div>

          {/* Leyenda de categorías: solo para HCP en modo PER_CATEGORY */}
          {activeTab === 'hcp' && results.categoryLegend && results.categoryLegend.length > 0 && (
            <div className="mt-3 text-base">
              <p className="mb-1.5 text-pencil-soft">Clasificados por categoría</p>
              <ul className="flex flex-wrap gap-2">
                {results.categoryLegend.map((cat) => {
                  const background = CATEGORY_COLORS[cat.categoryIndex];
                  if (!background) return null;
                  return (
                    <li
                      key={cat.categoryId}
                      className="rounded-sm px-2.5 py-0.5 font-semibold"
                      style={{ background, color: CATEGORY_TEXT_COLORS[cat.categoryIndex] ?? '#1f3d06' }}
                    >
                      {cat.categoryName}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}
      {!hasStages && (
        <div className="error-message">
          No hay etapas creadas para este torneo administrativo.
        </div>
      )}

      {/* Tabs Con HCP / Sin HCP: solo cuando Scratch está configurado */}
      {hasScratch && (
        <Tabs
          label="Clasificación"
          tabs={[
            { id: 'hcp', label: 'Con HCP' },
            { id: 'scratch', label: 'Sin HCP (Scratch)' },
          ]}
          activeTab={activeTab}
          onTabChange={(tabId) => setActiveTab(tabId as typeof activeTab)}
        />
      )}

      <PointsTable
        columns={results.stages.map((stage) => ({ id: stage.stageId, label: stage.code, title: stage.stageName }))}
        rows={displayRows.map((row, index) => ({
          id: row.playerId,
          name: row.playerName,
          position: standardRank(displayRows, index, (r) => r.totalPoints),
          total: row.totalPoints,
          points: row.pointsByStage,
          positionStyle: getRowQualifiedStyle(row, activeTab === 'hcp'),
        }))}
        emptyMessage="Todavía no hay resultados calculados."
      />

      <div className="update-info">
        <span className="live-indicator"></span>
        <span>Se actualiza solo cada 100 segundos</span>
      </div>
    </div>
  );
};

export default PublicTournamentAdminPlayoffResultsPage;
