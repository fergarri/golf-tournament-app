import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { tournamentService } from '../services/tournamentService';
import { Tournament } from '../types';
import { TableAction } from '../components/Table';
import TournamentTable from '../components/TournamentTable';
import Modal from '../components/Modal';
import { Button } from '../components/ui/button';
import { Link2, Copy, CheckCircle2 } from 'lucide-react';

const DashboardPage = () => {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [modalConfig, setModalConfig] = useState<{
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm';
    onConfirm?: () => void;
    confirmText?: string;
  }>({ title: '', message: '', type: 'info' });

  useEffect(() => { loadTournaments(); }, []);

  const loadTournaments = async () => {
    try {
      setLoading(true);
      const pageSize = 50;
      let currentPage = 0;
      let pages = 1;
      const active: Tournament[] = [];
      do {
        const data = await tournamentService.getPage(currentPage, pageSize, 'IN_PROGRESS,PENDING');
        active.push(...data.content);
        pages = data.totalPages;
        currentPage += 1;
      } while (currentPage < pages);
      setTournaments(active);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando torneos');
    } finally {
      setLoading(false);
    }
  };

  const handleStartTournament = async (tournament: Tournament) => {
    try {
      await tournamentService.start(tournament.id);
      setSelectedTournament(tournament);
      setShowLinkModal(true);
      loadTournaments();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error iniciando torneo');
    }
  };

  const handleViewLeaderboard = (tournament: Tournament) => {
    if (tournament.tipo === 'FRUTALES') {
      navigate(`/tournaments/${tournament.id}/frutales-leaderboard`);
    } else {
      navigate(`/tournaments/${tournament.id}/leaderboard`);
    }
  };

  const showModal = (
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm',
    onConfirm?: () => void,
    confirmText?: string
  ) => {
    setModalConfig({ title, message, type, onConfirm, confirmText });
    setModalOpen(true);
  };

  const finalizeTournamentAction = async (tournament: Tournament) => {
    try {
      await tournamentService.finalize(tournament.id);
      loadTournaments();
      navigate(`/tournaments/${tournament.id}/leaderboard?final=true`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error finalizando torneo');
    }
  };

  const pauseTournamentAction = async (tournament: Tournament) => {
    try {
      await tournamentService.pause(tournament.id);
      loadTournaments();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error pausando torneo');
    }
  };

  const handlePauseTournament = (tournament: Tournament) => {
    showModal(
      'Pausar Torneo',
      `¿Pausar ${tournament.nombre}? El torneo pasará a Pendiente.`,
      'confirm',
      () => pauseTournamentAction(tournament),
      'Sí, pausar'
    );
  };

  const handleFinalizeTournament = (tournament: Tournament) => {
    showModal(
      'Finalizar Torneo',
      `¿Estás seguro de querer finalizar ${tournament.nombre}? Esto cerrará el torneo.`,
      'confirm',
      () => finalizeTournamentAction(tournament),
      'Sí, finalizar'
    );
  };

  const getPlayLink = (codigo: string) => `${window.location.origin}/play/${codigo}`;

  const getPlayShareText = (tournament: Pick<Tournament, 'codigo' | 'nombre'>) =>
    `Tarjetas Torneo ${tournament.nombre}\n${getPlayLink(tournament.codigo)}`;

  const copyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const dashboardActions: TableAction<Tournament>[] = [
    { label: 'Iniciar', onClick: handleStartTournament, variant: 'primary', show: (t) => t.estado === 'PENDING' },
    { label: 'Copiar Link', onClick: (t) => copyLink(getPlayShareText(t)), variant: 'secondary', show: (t) => t.estado === 'IN_PROGRESS' },
    { label: 'Tabla de Líderes', onClick: handleViewLeaderboard, variant: 'primary', show: (t) => t.estado === 'IN_PROGRESS' },
    { label: 'Pausar Torneo', onClick: handlePauseTournament, variant: 'default', show: (t) => t.estado === 'IN_PROGRESS' },
    { label: 'Finalizar', onClick: handleFinalizeTournament, variant: 'danger', show: (t) => t.estado === 'IN_PROGRESS' },
    { label: 'Ver Resultados', onClick: handleViewLeaderboard, variant: 'primary', show: (t) => t.estado === 'FINALIZED' },
  ];

  if (loading) return <p className="py-10 text-center font-brand text-lg text-pencil-soft">Cargando torneos...</p>;

  const inProgress = tournaments.filter((t) => t.estado === 'IN_PROGRESS');
  const pending = tournaments.filter((t) => t.estado !== 'IN_PROGRESS');
  const totalPlayers = tournaments.reduce((sum, t) => sum + t.currentInscriptos, 0);

  return (
    <div className="font-brand text-pencil">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-3xl font-extrabold leading-tight">Torneos en curso y pendientes</h1>
          {tournaments.length > 0 && (
            <p className="mt-2 text-lg leading-snug text-pencil-soft">
              {inProgress.length} en curso y {pending.length}{' '}
              {pending.length === 1 ? 'pendiente' : 'pendientes'}, con {totalPlayers}{' '}
              {totalPlayers === 1 ? 'jugador inscripto' : 'jugadores inscriptos'} en total.
            </p>
          )}
        </div>
        {tournaments.length > 0 && (
          <Button onClick={() => navigate('/tournaments')} className="h-12 px-6 text-base font-bold">
            Ir a Torneos
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-base text-red-800">
          {error}
        </div>
      )}

      {tournaments.length > 0 ? (
        <TournamentTable
          tournaments={[...inProgress, ...pending]}
          actions={dashboardActions}
          emptyMessage="No hay torneos en curso ni pendientes"
        />
      ) : (
        !error && (
          <div className="rounded-md border border-line bg-white px-4 py-10 sm:px-8">
            <h2 className="text-xl font-bold">No hay torneos en curso ni pendientes</h2>
            <p className="mt-1 text-lg text-pencil-soft">Creá un torneo para verlo acá.</p>
            <Button
              onClick={() => navigate('/tournaments')}
              className="mt-5 h-12 w-full px-6 text-base font-bold sm:w-auto"
            >
              Ir a Torneos
            </Button>
          </div>
        )
      )}

      {/* Modal: torneo iniciado */}
      {selectedTournament && (
        <Modal
          isOpen={showLinkModal}
          onClose={() => { setShowLinkModal(false); setSelectedTournament(null); setCopied(false); }}
          title="Torneo Iniciado"
          size="medium"
        >
          <div className="text-center py-2">
            <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="h-7 w-7 text-emerald-600" />
            </div>
            <h3 className="text-lg font-semibold text-slate-800 mb-2">
              {selectedTournament.nombre} está activo
            </h3>
            <p className="text-slate-500 text-sm mb-4">
              Compartí este link para que los jugadores accedan a sus tarjetas:
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 mb-4 text-left">
              <div className="flex items-center justify-between gap-3">
                <code className="text-sm text-slate-700 break-all whitespace-pre-line flex-1 text-left">
                  {getPlayShareText(selectedTournament)}
                </code>
                <Button
                  size="sm"
                  variant={copied ? 'secondary' : 'default'}
                  onClick={() => copyLink(getPlayShareText(selectedTournament!))}
                  className="shrink-0"
                >
                  {copied ? (
                    <><CheckCircle2 className="h-4 w-4" /> Copiado</>
                  ) : (
                    <><Copy className="h-4 w-4" /> Copiar</>
                  )}
                </Button>
              </div>
            </div>
            <p className="text-slate-400 text-xs flex items-center justify-center gap-1">
              <Link2 className="h-3 w-3" />
              Los jugadores deberán ingresar su matrícula para acceder
            </p>
          </div>
        </Modal>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={modalConfig.onConfirm}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        confirmText={modalConfig.confirmText ?? 'OK'}
        cancelText="Cancelar"
      />
    </div>
  );
};

export default DashboardPage;
