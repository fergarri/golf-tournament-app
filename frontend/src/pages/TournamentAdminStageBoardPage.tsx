import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { tournamentAdminStageService } from '../services/tournamentAdminStageService';
import { excelExportService } from '../services/excelExportService';
import { TournamentAdminStageBoard, TournamentAdminStageBoardRow } from '../types';
import { formatDateSafe } from '../utils/dateUtils';
import { standardRank } from '../utils/ranking';
import Modal from '../components/Modal';
import HeaderActionDropdown, { HeaderActionItem } from '../components/HeaderActionDropdown';
import PointsTable from '../components/PointsTable';
import Tabs from '../components/Tabs';

const TournamentAdminStageBoardPage = () => {
  const { id, stageId } = useParams<{ id: string; stageId: string }>();
  const navigate = useNavigate();
  const tournamentAdminId = Number(id);
  const stageIdNumber = Number(stageId);

  const [board, setBoard] = useState<TournamentAdminStageBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCopyLinkModal, setShowCopyLinkModal] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('scratch');
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    if (!Number.isFinite(tournamentAdminId) || !Number.isFinite(stageIdNumber)) {
      setError('Parámetros inválidos');
      setLoading(false);
      return;
    }
    loadData();
  }, [tournamentAdminId, stageIdNumber]);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await tournamentAdminStageService.getBoard(tournamentAdminId, stageIdNumber);
      setBoard(data);
      // Para CLASICO, activar la primera categoría por defecto
      if (data.tipo === 'CLASICO' && data.categoryRows && data.categoryRows.length > 0) {
        setActiveTab(data.categoryRows[0].categoryId.toString());
      }
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando fechas de la etapa');
    } finally {
      setLoading(false);
    }
  };

  const handleExcelExport = async () => {
    if (!board) return;
    try {
      setExportingExcel(true);
      await excelExportService.exportStageBoard(tournamentAdminId, stageIdNumber, board.stageName);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al descargar Excel de etapa');
    } finally {
      setExportingExcel(false);
    }
  };

  const getPublicResultsLink = () => {
    return `${window.location.origin}/stage-results/${tournamentAdminId}/${stageIdNumber}`;
  };

  const copyResultsLink = () => {
    navigator.clipboard.writeText(getPublicResultsLink());
    setShowCopyLinkModal(true);
  };

  if (loading) return <div className="loading">Cargando fechas de etapa...</div>;
  if (!board) return <div className="error-message">No se encontró la etapa</div>;

  const isClasic = board.tipo === 'CLASICO';

  // Para CLASICO: tabs por categoría + Scratch. Para FRUTALES: solo una vista sin tabs.
  const getDisplayRows = (): TournamentAdminStageBoardRow[] => {
    if (!isClasic) return board.rows;
    if (activeTab === 'scratch') return board.scratchRows ?? [];
    const catId = parseInt(activeTab);
    const catRows = board.categoryRows?.find(c => c.categoryId === catId);
    return catRows?.rows ?? [];
  };
  const displayRows = getDisplayRows();

  const totalPlayers = isClasic
    ? (board.categoryRows?.reduce((acc, c) => acc + c.rows.length, 0) ?? board.rows.length)
    : board.rows.length;

  return (
    <div className="leaderboard-page">
      <div className="leaderboard-header">
        <div className="header-actions">
          <button
            onClick={() => navigate(`/administration/${tournamentAdminId}/stages`)}
            className="btn-back"
          >
            Volver a Etapas
          </button>
          <HeaderActionDropdown
            label="Acciones"
            items={[
              { label: 'Actualizar', onClick: loadData, variant: 'success' },
              { label: 'Link Resultados', onClick: copyResultsLink, variant: 'primary' },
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
          <h1>{board.stageName}</h1>
          <div className="tournament-details">
            <span className="detail-item">
              <strong>Fechas:</strong> {board.tournaments.length}
            </span>
            <span className="detail-item">
              <strong>Jugadores:</strong> {totalPlayers}
            </span>
          </div>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {/* Tabs por categoría + Scratch para CLASICO */}
      {isClasic && board.categoryRows && board.categoryRows.length > 0 && (
        <Tabs
          tabs={[
            ...board.categoryRows.map((cat) => ({
              id: cat.categoryId.toString(),
              label: `${cat.categoryName} (${cat.handicapMin}-${cat.handicapMax})`,
            })),
            { id: 'scratch', label: 'Scratch' },
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />
      )}

      <PointsTable
        columns={board.tournaments.map((tournament) => ({
          id: tournament.tournamentId,
          label: formatDateSafe(tournament.fechaInicio),
          title: tournament.tournamentName,
          highlight: tournament.doublePoints,
        }))}
        rows={displayRows.map((row, index) => ({
          id: row.playerId,
          name: row.playerName,
          position: standardRank(displayRows, index, (r) => r.totalPoints),
          total: row.totalPoints,
          points: row.pointsByTournament,
        }))}
        emptyMessage="No hay jugadores para mostrar en esta etapa."
      />

      <Modal
        isOpen={showCopyLinkModal}
        onClose={() => setShowCopyLinkModal(false)}
        title="Link copiado"
        message="El link de resultados de etapa fue copiado al portapapeles."
        type="success"
        confirmText="Cerrar"
      />
    </div>
  );
};

export default TournamentAdminStageBoardPage;
