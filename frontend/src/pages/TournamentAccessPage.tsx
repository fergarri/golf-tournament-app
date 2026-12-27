import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { tournamentService } from '../services/tournamentService';
import { playerService } from '../services/playerService';
import { scorecardService } from '../services/scorecardService';
import { courseService } from '../services/courseService';
import { Tournament, Player, CourseTee } from '../types';
import AccessCard from '../components/AccessCard';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import Modal from '../components/Modal';
import ModalActions from '../components/ModalActions';
import { Select } from '../components/ui/select';
import { formatDateSafe } from '../utils/dateUtils';

const TournamentAccessPage = () => {
  const { codigo } = useParams<{ codigo: string }>();
  const navigate = useNavigate();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [matricula, setMatricula] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMessage, setModalMessage] = useState('');
  const [inProgressModalOpen, setInProgressModalOpen] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);
  const [requiresConfig, setRequiresConfig] = useState(false);
  const [requiresTee, setRequiresTee] = useState(false);
  const [requiresHoles, setRequiresHoles] = useState(false);
  const [selectedTeeId, setSelectedTeeId] = useState('');
  const [selectedHoles, setSelectedHoles] = useState('');
  const [availableTees, setAvailableTees] = useState<CourseTee[]>([]);

  useEffect(() => {
    loadTournament();
  }, [codigo]);

  const loadTournament = async () => {
    if (!codigo) return;
    try {
      setLoading(true);
      const data = await tournamentService.getByCodigo(codigo);
      setTournament(data);
      const needsHoles = !data.cantidadHoyosJuego;
      const needsTee = !data.teeMasculinoId || !data.teeFemeninoId;
      setRequiresHoles(needsHoles);
      setRequiresTee(needsTee);
      setRequiresConfig(needsHoles || needsTee);
      setSelectedHoles(needsHoles ? '' : String(data.cantidadHoyosJuego || ''));
      setSelectedTeeId('');
      if (needsTee) {
        const tees = await courseService.getTees(data.courseId);
        setAvailableTees(tees.filter((tee: CourseTee) => tee.active));
      } else {
        setAvailableTees([]);
      }
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Torneo no encontrado');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matricula.trim()) {
      setError('Ingresá tu número de matrícula.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      if (!tournament) {
        return;
      }

      let currentPlayer = player;
      if (!currentPlayer) {
        currentPlayer = await playerService.getByMatricula(matricula);
        setPlayer(currentPlayer);
      }

      if (requiresHoles && !selectedHoles) {
        setError('Elegí la cantidad de hoyos a jugar.');
        return;
      }

      const scorecard = await scorecardService.getOrCreate(tournament.id, currentPlayer.id, {
        cantidadHoyosJuego: selectedHoles ? parseInt(selectedHoles, 10) : undefined,
        teeId: selectedTeeId ? parseInt(selectedTeeId, 10) : undefined,
      });

      if (scorecard.status === 'IN_PROGRESS_EXISTS' && requiresConfig) {
        setInProgressModalOpen(true);
        return;
      }

      if (scorecard.status === 'PENDING_CONFIG') {
        const needHoles = !scorecard.cantidadHoyosJuego;
        const needTee = !scorecard.teeId;
        setRequiresConfig(needHoles || needTee);
        setRequiresHoles(needHoles);
        setRequiresTee(needTee);
        setSelectedHoles(needHoles ? selectedHoles : String(scorecard.cantidadHoyosJuego || ''));

        if (needTee) {
          if (availableTees.length === 0) {
            const tees = await courseService.getTees(tournament.courseId);
            setAvailableTees(tees.filter((tee: CourseTee) => tee.active));
          }
          if (!selectedTeeId) {
            setError('Elegí el tee de salida.');
            return;
          }
        }

        if (needHoles && !selectedHoles) {
          setError('Elegí la cantidad de hoyos a jugar.');
          return;
        }

        setError('Faltan datos para configurar la tarjeta.');
        return;
      }

      navigate(`/play/${codigo}/scorecard`, { state: { matricula } });
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || 'Jugador no encontrado o no inscripto en el torneo';
      setModalMessage(errorMessage);
      setModalOpen(true);
    } finally {
      setSubmitting(false);
    }
  };

  const resolveInProgressScorecard = async (
    action: 'CONTINUE_EXISTING' | 'START_NEW'
  ) => {
    if (!tournament || !player) {
      setInProgressModalOpen(false);
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      const scorecard = await scorecardService.getOrCreate(tournament.id, player.id, {
        cantidadHoyosJuego: selectedHoles ? parseInt(selectedHoles, 10) : undefined,
        teeId: selectedTeeId ? parseInt(selectedTeeId, 10) : undefined,
        inProgressAction: action,
      });

      if (scorecard.status === 'PENDING_CONFIG') {
        const needHoles = !scorecard.cantidadHoyosJuego;
        const needTee = !scorecard.teeId;
        setRequiresConfig(needHoles || needTee);
        setRequiresHoles(needHoles);
        setRequiresTee(needTee);
        setSelectedHoles(needHoles ? selectedHoles : String(scorecard.cantidadHoyosJuego || ''));

        if (needTee && !selectedTeeId) {
          setError('Elegí el tee de salida.');
        }
        if (needHoles && !selectedHoles) {
          setError('Elegí la cantidad de hoyos a jugar.');
        }
        setInProgressModalOpen(false);
        return;
      }

      setInProgressModalOpen(false);
      navigate(`/play/${codigo}/scorecard`, { state: { matricula } });
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || 'No fue posible resolver la tarjeta en progreso';
      setModalMessage(errorMessage);
      setModalOpen(true);
      setInProgressModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="loading">Cargando torneo...</div>;

  if (!tournament) {
    return (
      <AccessCard title="Torneo no encontrado">
        <p className="text-lg">Revisá el link: el código no es válido o el torneo se eliminó.</p>
      </AccessCard>
    );
  }

  return (
    <>
      <AccessCard
        title={tournament.nombre}
        subtitle={`${tournament.courseName}, ${formatDateSafe(tournament.fechaInicio)}`}
      >
        <h2 className="text-xl font-bold">Entrá a tu tarjeta</h2>
        {requiresConfig && (
          <p className="mt-1 text-base text-pencil-soft">Completá los datos que faltan para habilitarla.</p>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <Label htmlFor="matricula" className="mb-2 block">Número de matrícula</Label>
            <Input
              id="matricula"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className="h-14 text-xl font-semibold"
              value={matricula}
              onChange={(e) => {
                setMatricula(e.target.value);
                setPlayer(null);
              }}
              required
              autoFocus
            />
          </div>

          {requiresConfig && requiresHoles && (
            <div>
              <Label htmlFor="cantidadHoyosJuego" className="mb-2 block">Cantidad de hoyos</Label>
              <Select
                id="cantidadHoyosJuego"
                value={selectedHoles}
                onChange={(e) => setSelectedHoles(e.target.value)}
                required
              >
                <option value="">Seleccionar</option>
                <option value="9">9 hoyos</option>
                <option value="18">18 hoyos</option>
              </Select>
            </div>
          )}

          {requiresConfig && requiresTee && (
            <div>
              <Label htmlFor="teeId" className="mb-2 block">Tee de salida</Label>
              <Select id="teeId" value={selectedTeeId} onChange={(e) => setSelectedTeeId(e.target.value)}>
                <option value="">Seleccionar tee</option>
                {availableTees.map((tee) => (
                  <option key={tee.id} value={tee.id}>
                    {tee.nombre} {tee.grupo ? `(${tee.grupo})` : ''}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {error && <p role="alert" className="error-message mb-0">{error}</p>}

          <Button type="submit" className="h-14 w-full text-lg font-bold" disabled={submitting}>
            {submitting ? 'Validando...' : 'Ver mi tarjeta'}
          </Button>
        </form>

        <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-4 text-base [&_dd]:font-bold [&_div]:flex [&_div]:gap-1.5 [&_dt]:text-pencil-soft">
          <div><dt>Código</dt><dd>{tournament.codigo}</dd></div>
          <div><dt>Inscriptos</dt><dd>{tournament.currentInscriptos}</dd></div>
        </dl>
      </AccessCard>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="No se pudo abrir la tarjeta"
        message={modalMessage}
        type="error"
        confirmText="Cerrar"
      />

      <Modal
        isOpen={inProgressModalOpen}
        onClose={() => setInProgressModalOpen(false)}
        title="Ya tenés una tarjeta empezada"
        size="medium"
        footer={
          <ModalActions
            onCancel={() => resolveInProgressScorecard('START_NEW')}
            cancelLabel="Empezar otra"
            onConfirm={() => resolveInProgressScorecard('CONTINUE_EXISTING')}
            confirmLabel="Seguir con esta"
            loading={submitting}
            loadingLabel="Abriendo..."
          />
        }
      >
        <p className="text-lg leading-snug">¿Querés seguir con la tarjeta que empezaste o cargar una nueva?</p>
      </Modal>
    </>
  );
};

export default TournamentAccessPage;
