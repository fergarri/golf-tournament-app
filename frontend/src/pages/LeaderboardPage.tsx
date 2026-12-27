import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { leaderboardService } from '../services/leaderboardService';
import { tournamentService } from '../services/tournamentService';
import { LeaderboardEntry, Tournament } from '../types';
import { standardRank } from '../utils/ranking';
import Table, { Column } from '../components/Table';
import Tabs from '../components/Tabs';
import { cn } from '@/lib/utils';

const LeaderboardPage: React.FC = () => {
  const { codigo } = useParams<{ codigo: string }>();
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<number | undefined>(undefined);

  const fetchData = async () => {
    if (!codigo) return;

    try {
      // Fetch tournament info by code
      const tournamentData = await tournamentService.getByCodigo(codigo);
      setTournament(tournamentData);

      // Fetch leaderboard
      const leaderboardData = await leaderboardService.getLeaderboard(
        tournamentData.id,
        selectedCategory
      );
      setLeaderboard(leaderboardData);
      setError(null);
    } catch (err) {
      console.error('Error fetching leaderboard:', err);
      setError('Error al cargar el leaderboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [codigo, selectedCategory]);

  const handleCategoryChange = (categoryId: number | undefined) => {
    setSelectedCategory(categoryId);
    setLoading(true);
  };

  const formatScore = (score: number, par: number) => {
    const diff = score - par;
    if (diff === 0) return 'E';
    return diff > 0 ? `+${diff}` : `${diff}`;
  };

  if (loading && leaderboard.length === 0) return <div className="loading">Cargando leaderboard...</div>;
  if (error) return <div className="error-message">{error}</div>;

  const columns: Column<LeaderboardEntry>[] = [
    {
      header: 'Pos',
      accessor: (row) =>
        standardRank(leaderboard, leaderboard.indexOf(row), (entry) => entry.scoreNeto ?? 9999),
    },
    { header: 'Jugador', accessor: 'playerName', truncate: true },
    { header: 'Matrícula', accessor: 'matricula' },
    { header: 'HCP', accessor: (row) => row.handicapCourse ?? '-' },
    { header: 'Gross', accessor: 'scoreGross' },
    { header: 'Neto', accessor: (row) => <strong>{row.scoreNeto}</strong> },
    {
      header: 'To Par',
      accessor: (row) => (
        <span
          className={cn(
            'font-bold',
            row.scoreToPar < 0 ? 'text-green-800' : row.scoreToPar > 0 ? 'text-red-700' : 'text-pencil'
          )}
        >
          {formatScore(row.scoreGross, row.totalPar)}
        </span>
      ),
    },
    { header: 'Club', accessor: (row) => row.clubOrigen || '-' },
  ];

  return (
    <>
      <div className="mb-6">
        <h1 className="text-balance break-words text-3xl font-extrabold leading-tight">
          {tournament?.nombre ?? 'Leaderboard'}
        </h1>
        {tournament && <p className="mt-1 text-lg text-pencil-soft">{tournament.courseName}</p>}
      </div>

      {tournament && tournament.categories.length > 0 && (
        <Tabs
          tabs={[
            { id: 'all', label: 'Todas las categorías' },
            ...tournament.categories.map((category) => ({ id: String(category.id), label: category.nombre })),
          ]}
          activeTab={selectedCategory === undefined ? 'all' : String(selectedCategory)}
          onTabChange={(tabId) => handleCategoryChange(tabId === 'all' ? undefined : Number(tabId))}
        />
      )}

      <Table
        data={leaderboard}
        columns={columns}
        emptyMessage="Todavía no hay tarjetas entregadas."
        getRowKey={(row) => row.playerId}
      />
    </>
  );
};

export default LeaderboardPage;
