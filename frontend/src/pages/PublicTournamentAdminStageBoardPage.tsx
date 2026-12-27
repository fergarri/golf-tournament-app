import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { tournamentAdminStageService } from '../services/tournamentAdminStageService';
import { TournamentAdminStageBoard, TournamentAdminStageBoardRow } from '../types';
import { formatDateSafe } from '../utils/dateUtils';
import { standardRank } from '../utils/ranking';
import PointsTable from '../components/PointsTable';
import Tabs from '../components/Tabs';

const PublicTournamentAdminStageBoardPage = () => {
  const { tournamentAdminId, stageId } = useParams<{ tournamentAdminId: string; stageId: string }>();
  const adminIdNumber = Number(tournamentAdminId);
  const stageIdNumber = Number(stageId);

  const [board, setBoard] = useState<TournamentAdminStageBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<string>('scratch');

  useEffect(() => {
    if (!Number.isFinite(adminIdNumber) || !Number.isFinite(stageIdNumber)) {
      setError('Parámetros inválidos');
      setLoading(false);
      return;
    }

    loadData();
    const interval = setInterval(loadData, 100000);
    return () => clearInterval(interval);
  }, [adminIdNumber, stageIdNumber]);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await tournamentAdminStageService.getPublicBoard(adminIdNumber, stageIdNumber);
      setBoard(data);
      if (data.tipo === 'CLASICO' && data.categoryRows && data.categoryRows.length > 0) {
        setActiveTab(prev => {
          const isValidCat = data.categoryRows!.some(c => c.categoryId.toString() === prev);
          return isValidCat || prev === 'scratch' ? prev : data.categoryRows![0].categoryId.toString();
        });
      }
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando resultados de etapa');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="loading">Cargando resultados de etapa...</div>;
  if (!board) return <div className="error-message">No se encontró la etapa</div>;

  const isClasic = board.tipo === 'CLASICO';

  const getDisplayRows = (): TournamentAdminStageBoardRow[] => {
    if (!isClasic) return board.rows;
    if (activeTab === 'scratch') return board.scratchRows ?? [];
    const catId = parseInt(activeTab);
    const catRows = board.categoryRows?.find(c => c.categoryId === catId);
    return catRows?.rows ?? [];
  };
  const displayRows = getDisplayRows();

  return (
    <div className="leaderboard-page">
      <div className="leaderboard-header">
        <div className="tournament-info">
          <h1>{board.stageName}</h1>
          <span className="final-badge">Resultados de etapa</span>
          <div className="tournament-details">
            <span className="detail-item">
              <strong>Fechas:</strong> {board.tournaments.length}
            </span>
            <span className="detail-item">
              <strong>Jugadores:</strong> {displayRows.length}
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

      <div className="update-info">
        <span className="live-indicator"></span>
        <span>Se actualiza solo cada 100 segundos</span>
      </div>
    </div>
  );
};

export default PublicTournamentAdminStageBoardPage;
