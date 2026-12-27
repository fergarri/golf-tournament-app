import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { tournamentAdminPlayoffResultService } from '../services/tournamentAdminPlayoffResultService';
import { excelExportService } from '../services/excelExportService';
import { TournamentAdminPlayoffResults, TournamentAdminPlayoffResultRow } from '../types';
import { standardRank } from '../utils/ranking';
import Modal from '../components/Modal';
import HeaderActionDropdown, { HeaderActionItem } from '../components/HeaderActionDropdown';
import PointsTable from '../components/PointsTable';
import Tabs from '../components/Tabs';

const CATEGORY_COLORS = ['#d8f97e', '#92faee', '#eeaaf1', '#f1c9aa'];
const CATEGORY_TEXT_COLORS = ['#1f3d06', '#0a3532', '#4a1050', '#5c3510'];

type PlayoffTab = 'hcp' | 'scratch';

const TournamentAdminPlayoffResultsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tournamentAdminId = Number(id);

  const [results, setResults] = useState<TournamentAdminPlayoffResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCopyLinkModal, setShowCopyLinkModal] = useState(false);
  const [activeTab, setActiveTab] = useState<PlayoffTab>('hcp');
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    if (!Number.isFinite(tournamentAdminId)) {
      setError('Parámetros inválidos');
      setLoading(false);
      return;
    }
    loadData();
  }, [tournamentAdminId]);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await tournamentAdminPlayoffResultService.get(tournamentAdminId);
      setResults(data);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando resultados de Play Off');
    } finally {
      setLoading(false);
    }
  };

  const handleExcelExport = async () => {
    try {
      setExportingExcel(true);
      await excelExportService.exportPlayoffResults(tournamentAdminId);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al descargar Excel de Play Off');
    } finally {
      setExportingExcel(false);
    }
  };

  const getPublicPlayoffResultsLink = () => {
    return `${window.location.origin}/playoff-results/${tournamentAdminId}`;
  };

  const copyPublicPlayoffResultsLink = () => {
    navigator.clipboard.writeText(getPublicPlayoffResultsLink());
    setShowCopyLinkModal(true);
  };

  if (loading) return <div className="loading">Cargando resultados de Play Off...</div>;
  if (!results) return <div className="error-message">No se encontraron resultados</div>;

  const isClasic = results.tipo === 'CLASICO';
  const hasStages = results.stages.length > 0;
  const hasScratch = isClasic && results.scratchRows !== null && results.scratchRows !== undefined;
  const rawRows: TournamentAdminPlayoffResultRow[] =
    activeTab === 'scratch' && hasScratch ? (results.scratchRows ?? []) : results.rows;

  // Clasificados primero (por posición backend asc), luego no clasificados (ídem)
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
    // PER_CATEGORY: color por categoría (solo HCP tab)
    if (isHcpTab && row.categoryId != null && categoryColorMap.has(row.categoryId)) {
      return {
        background: categoryColorMap.get(row.categoryId),
        color: categoryTextColorMap.get(row.categoryId) ?? '#1f3d06',
      };
    }
    // Fallback: color verde uniforme
    if (row.qualified) return { background: '#d8f97e', color: '#1f3d06' };
    return {};
  };

  return (
    <div className="leaderboard-page">
      <div className="leaderboard-header">
        <div className="header-actions">
          <button onClick={() => navigate(`/administration/${tournamentAdminId}/stages`)} className="btn-back">
            Volver a Etapas
          </button>
          <HeaderActionDropdown
            label="Acciones"
            items={[
              { label: 'Actualizar', onClick: loadData, variant: 'success' },
              {
                label: 'Ver Llaves',
                onClick: () => navigate(`/administration/${tournamentAdminId}/stages/playoff-brackets`),
                variant: 'primary',
              },
              {
                label: 'Link resultados públicos',
                onClick: copyPublicPlayoffResultsLink,
                variant: 'primary',
              },
            ] satisfies HeaderActionItem[]}
          />
          <HeaderActionDropdown
            label="Exportar"
            items={[
              {
                label: exportingExcel ? 'Descargando...' : 'Excel',
                onClick: handleExcelExport,
                disabled: exportingExcel,
                variant: 'success',
              },
            ] satisfies HeaderActionItem[]}
          />
        </div>

        <div className="tournament-info">
          <h1>Resultados Play Off</h1>
          <div className="tournament-details">
            <span className="detail-item"><strong>Etapas:</strong> {results.stages.length}</span>
            <span className="detail-item"><strong>Jugadores:</strong> {displayRows.length}</span>
            <span className="detail-item"><strong>Clasificados:</strong> {qualifiedCount}</span>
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
          No hay etapas creadas. Creá al menos una etapa para calcular resultados Play Off.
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

      <Modal
        isOpen={showCopyLinkModal}
        onClose={() => setShowCopyLinkModal(false)}
        title="Link copiado"
        message="El link público de resultados Play Off fue copiado al portapapeles."
        type="success"
        confirmText="Cerrar"
      />
    </div>
  );
};

export default TournamentAdminPlayoffResultsPage;
