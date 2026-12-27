import { useState, useEffect, useRef } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import { tournamentService } from '../services/tournamentService';
import { courseService } from '../services/courseService';
import { scorecardService } from '../services/scorecardService';
import { playerService } from '../services/playerService';
import { Tournament, Hole, Scorecard, Player } from '../types';
import { Check, Clock, X } from 'lucide-react';
import {
  GridHole,
  SaveStatus,
  ScorecardBar,
  ScorecardHeader,
  ScorecardMessage,
  ScoreGrid,
  ScoreInput,
} from '../components/HoleByHole';
import Modal from '../components/Modal';
import ModalActions from '../components/ModalActions';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { formatDateSafe } from '../utils/dateUtils';
import { cn } from '@/lib/utils';

/** Comparación entre lo que anotás del jugador marcado y lo que cargó en su propia tarjeta */
const CONCORDANCE = {
  MATCH: { label: 'Coincide con su tarjeta', icon: Check, cell: 'bg-emerald-100', color: 'text-emerald-800' },
  MISMATCH: { label: 'No coincide con su tarjeta', icon: X, cell: 'bg-red-100', color: 'text-red-800' },
  PENDING: { label: 'Falta que cargue ese hoyo', icon: Clock, cell: 'bg-amber-100', color: 'text-amber-900' },
};

const TournamentScorecardPage = () => {
  const { codigo } = useParams<{ codigo: string }>();
  const location = useLocation();
  const { matricula } = location.state || {};

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [holes, setHoles] = useState<Hole[]>([]);
  const [scores, setScores] = useState<{ [key: number]: { propio: number | null; marcador: number | null } }>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [selectedTee, setSelectedTee] = useState<any>(null);
  
  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [modalConfig, setModalConfig] = useState<{
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm';
    onConfirm?: () => void;
  }>({
    title: '',
    message: '',
    type: 'info',
  });

  // Marker assignment states
  const [markerModalOpen, setMarkerModalOpen] = useState(false);
  const [markerMatricula, setMarkerMatricula] = useState('');
  const [markerFound, setMarkerFound] = useState<Player | null>(null);
  const [markerStep, setMarkerStep] = useState<'search' | 'confirm'>('search');
  const [searchingMarker, setSearchingMarker] = useState(false);
  const [assigningMarker, setAssigningMarker] = useState(false);
  const [markerAssignmentError, setMarkerAssignmentError] = useState<string | null>(null);
  
  // Para evitar múltiples guardados simultáneos
  const saveTimeoutRef = useRef<number | null>(null);
  // Ref para mantener el scorecardId accesible desde el callback WebSocket sin cerrar sobre estado stale
  const scorecardIdRef = useRef<number | null>(null);
  // Ref que siempre apunta a los scores más recientes — evita el problema de closure en setTimeout
  const scoresRef = useRef(scores);

  useEffect(() => {
    if (!matricula) {
      setError('Volvé a entrar con tu número de matrícula.');
      setLoading(false);
      return;
    }
    loadData();
  }, [codigo, matricula]);

  // Auto-guardar en localStorage cuando cambian los scores
  // Nota: localStorage se usa solo como respaldo temporal, 
  // pero los datos del backend siempre tienen prioridad al cargar
  useEffect(() => {
    if (scorecard && tournament && Object.keys(scores).length > 0) {
      const storageKey = `scorecard_${tournament.id}_${matricula}`;
      localStorage.setItem(storageKey, JSON.stringify({
        scores,
        lastUpdated: new Date().toISOString(),
      }));
    }
  }, [scores, scorecard, tournament, matricula]);

  // Mantener scoresRef siempre actualizado para evitar el problema de closure en setTimeout
  useEffect(() => {
    scoresRef.current = scores;
  }, [scores]);

  // Limpiar timeout al desmontar
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current !== null) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  // SSE + Polling híbrido: garantiza que los colores de concordancia se actualicen
  // incluso en mobile donde el OS puede matar la conexión SSE en background.
  //
  // Tres capas de actualización:
  //   1. SSE (fast path): actualizaciones en tiempo real cuando la conexión está activa.
  //   2. Page Visibility API: refresh inmediato cuando el usuario vuelve al primer plano.
  //   3. Polling cada 30s: safety net garantizado, independiente del estado del SSE.
  useEffect(() => {
    if (!scorecard?.id || scorecard.status === 'DELIVERED' || scorecard.status === 'CANCELLED') return;

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';

    // Capa 1: SSE como fast path
    const es = new EventSource(`${apiUrl}/scorecards/${scorecard.id}/events`);
    let isInitialOpen = true;

    es.addEventListener('concordanciaActualizada', () => {
      const id = scorecardIdRef.current;
      if (id) refreshScorecard(id);
    });

    // Al reconectar el SSE tras una caída, traer el estado actual para recuperar
    // eventos que llegaron durante la desconexión (ej: pantalla apagada en mobile).
    es.onopen = () => {
      if (!isInitialOpen) {
        const id = scorecardIdRef.current;
        if (id) refreshScorecard(id);
      }
      isInitialOpen = false;
    };

    es.onerror = () => {
      // El navegador reconecta automáticamente; onopen disparará el refresh al volver.
    };

    // Capa 2: Page Visibility API — refresh inmediato al volver al primer plano
    // Cubre el caso más común en mobile: usuario cambia de app o apaga la pantalla.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const id = scorecardIdRef.current;
        if (id) refreshScorecard(id);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Capa 3: Polling cada 30s como safety net obligatorio
    // Garantiza convergencia incluso si SSE y visibilitychange fallan.
    const pollInterval = window.setInterval(() => {
      const id = scorecardIdRef.current;
      if (id) refreshScorecard(id);
    }, 30_000);

    return () => {
      es.close();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(pollInterval);
    };
  }, [scorecard?.id, scorecard?.status]);

  const loadData = async () => {
    if (!codigo) return;
    try {
      setLoading(true);
      
      // Cargar datos del torneo y jugador
      const [tournamentData, playerData] = await Promise.all([
        tournamentService.getByCodigo(codigo),
        playerService.getByMatricula(matricula)
      ]);
      
      setTournament(tournamentData);
      setPlayer(playerData);

      // Cargar o crear scorecard del backend
      let scorecardData: Scorecard | null = null;
      try {
        // El scorecard se crea al inscribir, pero getOrCreate cubre datos históricos
        scorecardData = await scorecardService.getOrCreate(tournamentData.id, playerData.id);
        setScorecard(scorecardData);
        scorecardIdRef.current = scorecardData.id;
        if (scorecardData.status === 'PENDING_CONFIG') {
          setError('Debe completar la configuración en la pantalla de acceso antes de cargar la tarjeta.');
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error('Error cargando scorecard:', err);
      }

      // Cargar hoyos del campo y aplicar cantidad configurada en la scorecard
      const holesData = await courseService.getHoles(tournamentData.courseId);
      const sortedHoles = holesData.sort((a: Hole, b: Hole) => a.numeroHoyo - b.numeroHoyo);
      const holesToPlay = scorecardData?.cantidadHoyosJuego === 9
        ? sortedHoles.filter((hole: Hole) => hole.numeroHoyo <= 9)
        : sortedHoles;
      setHoles(holesToPlay);

      // Cargar tee efectivo de la scorecard
      setSelectedTee(null);
      if (scorecardData?.teeId) {
        const tees = await courseService.getTees(tournamentData.courseId);
        const tee = tees.find((t: any) => t.id === scorecardData?.teeId);
        setSelectedTee(tee || null);
      }

      // Inicializar scores SIEMPRE desde el backend
      const initialScores: any = {};
      holesToPlay.forEach((hole: Hole) => {
        // Cargar SOLO del backend
        const holeScore = scorecardData?.holeScores.find(hs => hs.numeroHoyo === hole.numeroHoyo);
        initialScores[hole.numeroHoyo] = {
          propio: holeScore?.golpesPropio || null,
          marcador: holeScore?.golpesMarcador || null,
        };
      });

      // Limpiar localStorage para esta scorecard si existe una scorecard en el backend
      // Esto evita que datos antiguos en caché sobrescriban los datos del servidor
      if (scorecardData) {
        const storageKey = `scorecard_${tournamentData.id}_${matricula}`;
        localStorage.removeItem(storageKey);
      }

      setScores(initialScores);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando datos del torneo');
    } finally {
      setLoading(false);
    }
  };

  const updateScore = (holeNumber: number, type: 'propio' | 'marcador', value: string) => {
    const newScore = value ? parseInt(value) : null;

    setScores(prev => ({
      ...prev,
      [holeNumber]: {
        ...prev[holeNumber],
        [type]: newScore,
      },
    }));

    // Reprogramar el debounce unificado: cuando dispare, enviará TODOS los hoyos
    // con el estado más reciente (via scoresRef), evitando que el tipeo rápido
    // entre hoyos descarte saves intermedios.
    if (scorecard) {
      if (saveTimeoutRef.current !== null) {
        clearTimeout(saveTimeoutRef.current);
      }
      saveTimeoutRef.current = window.setTimeout(() => {
        void saveAllScoresToBackend();
      }, 1000);
    }
  };

  // Guarda inmediatamente todos los hoyos — se llama tanto desde el debounce
  // como desde el onBlur de cada input.
  const saveAllScoresToBackend = async () => {
    if (!scorecard) return;

    const currentScores = scoresRef.current;
    const holeScoresUpdate = holes.map(hole => ({
      holeId: hole.id,
      golpesPropio: currentScores[hole.numeroHoyo]?.propio ?? undefined,
      golpesMarcador: currentScores[hole.numeroHoyo]?.marcador ?? undefined,
    }));

    try {
      setSaving(true);
      await scorecardService.updateScorecard(scorecard.id, { holeScores: holeScoresUpdate });
      setLastSaved(new Date());
      setSaveFailed(false);
      // Refrescar para obtener estadoConcordancia actualizado y mostrar colores
      await refreshScorecard(scorecard.id);
    } catch (err: any) {
      console.error('Error guardando puntuación:', err);
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  // Actualiza solo scorecard.holeScores (y marcadorValidado) sin tocar scores ni mostrar spinner.
  // Se usa tanto tras guardar como cuando llega un evento WebSocket del jugador marcado.
  const refreshScorecard = async (scorecardId: number) => {
    try {
      const updated = await scorecardService.getById(scorecardId);
      setScorecard(updated);
    } catch (err) {
      console.error('Error refrescando scorecard:', err);
    }
  };

  const sumScores = (holesToSum: Hole[], type: 'propio' | 'marcador') =>
    holesToSum.reduce((sum, hole) => sum + (scores[hole.numeroHoyo]?.[type] || 0), 0);

  const getScoreNeto = () => {
    const totalPropio = sumScores(holes, 'propio');
    if (!totalPropio || !scorecard?.handicapCourse) return null;

    const neto = totalPropio - scorecard.handicapCourse;
    if (neto < 0) return 0;
    return neto;
  };

  const showModal = (
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm',
    onConfirm?: () => void
  ) => {
    setModalConfig({ title, message, type, onConfirm });
    setModalOpen(true);
  };

  const getConcordance = (holeNumber: number) => {
    if (!scorecard?.markerId) return null;
    const holeScore = scorecard.holeScores.find(hs => hs.numeroHoyo === holeNumber);
    if (!holeScore || holeScore.golpesMarcador == null) return null;
    return CONCORDANCE[holeScore.estadoConcordancia as keyof typeof CONCORDANCE] ?? null;
  };

  // Marker assignment functions
  const openMarkerModal = () => {
    if (scorecard?.status === 'DELIVERED') {
      setTimeout(() => {
        showModal('Error', 'La tarjeta ya está entregada: no se puede elegir a quién marcar.', 'error');
      }, 100);
      return;
    }
    setMarkerMatricula('');
    setMarkerFound(null);
    setMarkerStep('search');
    setMarkerAssignmentError(null);
    setMarkerModalOpen(true);
  };

  const handleMarkerLabelClick = () => {
    if (scorecard?.status === 'DELIVERED') {
      setTimeout(() => {
        showModal('Error', 'La tarjeta ya está entregada: no se puede cambiar a quién marcás.', 'error');
      }, 100);
      return;
    }
    if (scorecard?.markerId && scorecard.markerName) {
      showModal(
        'Cambiar jugador',
        `¿Querés dejar de marcar a ${scorecard.markerName}? Después vas a poder elegir a otro jugador.`,
        'confirm',
        () => {
          void confirmClearMarker();
        }
      );
      return;
    }
    openMarkerModal();
  };

  const confirmClearMarker = async () => {
    if (!scorecard?.id) return;
    try {
      const updated = await scorecardService.clearMarker(scorecard.id);
      setScorecard(updated);
      setScores((prev) => {
        const next = { ...prev };
        holes.forEach((hole) => {
          const hs = updated.holeScores.find((x) => x.numeroHoyo === hole.numeroHoyo);
          next[hole.numeroHoyo] = {
            propio: hs?.golpesPropio ?? null,
            marcador: hs?.golpesMarcador ?? null,
          };
        });
        return next;
      });
      setMarkerMatricula('');
      setMarkerFound(null);
      setMarkerStep('search');
      setMarkerAssignmentError(null);
      setMarkerModalOpen(true);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (typeof err.response?.data === 'string' ? err.response.data : null) ||
        'Error al quitar el jugador que marcás';
      setTimeout(() => showModal('Error', msg, 'error'), 200);
    }
  };

  const searchMarkerByMatricula = async () => {
    if (!markerMatricula.trim()) {
      setMarkerModalOpen(false);
      setTimeout(() => {
        showModal('Error', 'Ingresá un número de matrícula.', 'error');
      }, 200);
      return;
    }

    try {
      setSearchingMarker(true);
      const foundPlayer = await playerService.getByMatricula(markerMatricula);
      
      // Verify marker is not the same player
      if (foundPlayer.id === player?.id) {
        setMarkerModalOpen(false);
        setSearchingMarker(false);
        setTimeout(() => {
          showModal('Error', 'No podés marcarte a vos mismo.', 'error');
        }, 200);
        return;
      }

      // Verify marker is inscribed in the tournament
      if (!tournament) {
        setMarkerModalOpen(false);
        setSearchingMarker(false);
        setTimeout(() => {
          showModal('Error', 'Datos del torneo no disponibles', 'error');
        }, 200);
        return;
      }

      setMarkerFound(foundPlayer);
      setMarkerAssignmentError(null);
      setMarkerStep('confirm');
    } catch (err: any) {
      setMarkerModalOpen(false);
      setSearchingMarker(false);
      setTimeout(() => {
        showModal('Error', 'Jugador no encontrado o no inscripto en el torneo', 'error');
      }, 200);
    } finally {
      setSearchingMarker(false);
    }
  };

  const confirmMarkerAssignment = async () => {
    if (!markerFound || !scorecard) return;

    setMarkerAssignmentError(null);
    try {
      setAssigningMarker(true);
      const updatedScorecard = await scorecardService.assignMarker(scorecard.id, markerFound.id);
      setScorecard(updatedScorecard);
      setMarkerModalOpen(false);
      setMarkerAssignmentError(null);
      setTimeout(() => {
        showModal('Listo', `Vas a marcar los golpes de ${markerFound.nombre} ${markerFound.apellido}.`, 'success');
      }, 200);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (typeof err.response?.data === 'string' ? err.response.data : null) ||
        'Error al asignar el jugador que marcás';
      setMarkerAssignmentError(msg);
    } finally {
      setAssigningMarker(false);
    }
  };

  const cancelMarkerAssignment = () => {
    setMarkerModalOpen(false);
    setMarkerMatricula('');
    setMarkerFound(null);
    setMarkerStep('search');
    setMarkerAssignmentError(null);
  };

  const deliverScorecardAction = async () => {
    try {
      setLoading(true);
      
      // PASO 1: Enviar TODOS los valores de TODOS los hoyos (doble guardado)
      const holeScoresUpdate = holes.map(hole => ({
        holeId: hole.id,
        golpesPropio: scores[hole.numeroHoyo]?.propio || undefined,
        golpesMarcador: scores[hole.numeroHoyo]?.marcador || undefined,
      }));

      await scorecardService.updateScorecard(scorecard!.id, {
        holeScores: holeScoresUpdate
      });
      
      // PASO 2: Marcar la tarjeta como entregada
      await scorecardService.deliverScorecard(scorecard!.id);
      
      // Limpiar localStorage
      if (tournament) {
        const storageKey = `scorecard_${tournament.id}_${matricula}`;
        localStorage.removeItem(storageKey);
      }
      
      showModal(
        'Tarjeta entregada',
        'Tu tarjeta se entregó correctamente.',
        'success'
      );
      
      // Recargar para ver el estado actualizado
      await loadData();
    } catch (err: any) {
      showModal(
        'Error',
        err.response?.data?.message || 'No se pudo entregar la tarjeta. Intentá de nuevo.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancelScorecard = async () => {
    if (!scorecard) return;
    
    // Mostrar modal de confirmación
    showModal(
      'Levantar bola',
      'Se va a cancelar tu tarjeta y puede perjudicar a tu marcador. ¿Querés levantar la bola?',
      'confirm',
      async () => {
        try {
          await scorecardService.cancelScorecard(scorecard.id);

          // Limpiar localStorage
          if (tournament) {
            const storageKey = `scorecard_${tournament.id}_${matricula}`;
            localStorage.removeItem(storageKey);
          }

          showModal('Tarjeta cancelada', 'Levantaste la bola. Tu tarjeta quedó cancelada.', 'success');
          await loadData();
        } catch (err: any) {
          showModal(
            'Error',
            err.response?.data?.message || 'No se pudo cancelar la tarjeta. Intentá de nuevo.',
            'error'
          );
        }
      }
    );
  };

  const handleDeliverScorecard = () => {
    if (!scorecard) {
      showModal(
        'Error',
        'La tarjeta no se cargó. Recargá la página.',
        'error'
      );
      return;
    }

    const hasAllScores = holes.every(
      (hole) => scores[hole.numeroHoyo]?.propio
    );

    if (!hasAllScores) {
      showModal(
        'Tarjeta incompleta',
        'Completá tus golpes en todos los hoyos antes de entregar la tarjeta.',
        'warning'
      );
      return;
    }

    const markedPlayerExempt =
      scorecard?.markedPlayerScorecardStatus === 'CANCELLED' ||
      scorecard?.markedPlayerScorecardStatus === 'DISQUALIFIED';

    if (tournament?.controlCruzado && !scorecard?.marcadorValidado && !markedPlayerExempt) {
      showModal(
        'Tarjeta incompleta',
        'Hay hoyos del jugador que estás marcando que aún no están validados. Todos deben coincidir antes de poder entregar.',
        'warning'
      );
      return;
    }

    showModal(
      'Entregar tarjeta',
      '¿Querés entregar tu tarjeta? Después no vas a poder modificarla.',
      'confirm',
      deliverScorecardAction
    );
  };

  if (loading) return <ScorecardMessage>Cargando tarjeta...</ScorecardMessage>;

  if (error || !tournament) {
    return (
      <ScorecardMessage title="No se puede mostrar la tarjeta">
        <p>{error || 'Torneo no encontrado'}</p>
        {codigo && (
          <Button asChild className="mt-5 w-full">
            <Link to={`/play/${codigo}`}>Ingresar matrícula</Link>
          </Button>
        )}
      </ScorecardMessage>
    );
  }

  const isDelivered = scorecard?.status === 'DELIVERED';
  const isCancelled = scorecard?.status === 'CANCELLED';
  const totalPropio = sumScores(holes, 'propio');
  const totalPar = holes.reduce((sum, hole) => sum + hole.par, 0);
  const scoreNeto = getScoreNeto();
  const toPar = scoreNeto === null ? null : scoreNeto - totalPar;
  const selectedTeeId = scorecard?.teeId
    || (player?.sexo === 'F' ? tournament.teeFemeninoId : tournament.teeMasculinoId);
  const gridHoles: GridHole[] = holes.map((hole) => ({
    key: hole.numeroHoyo,
    number: hole.numeroHoyo,
    par: hole.par,
    handicap: hole.handicap,
    distance: selectedTeeId ? hole.distancesByTee?.[selectedTeeId] : null,
  }));
  const backNine = gridHoles.filter((hole) => hole.number > 9);
  const groups =
    backNine.length > 0
      ? [
          { title: 'Ida', holes: gridHoles.filter((hole) => hole.number <= 9) },
          { title: 'Vuelta', holes: backNine },
        ]
      : [{ title: 'Ida', holes: gridHoles }];
  const sumRow = (type: 'propio' | 'marcador') => (rowHoles: GridHole[]) =>
    rowHoles.reduce((sum, hole) => sum + (scores[hole.number]?.[type] || 0), 0) || '-';
  const playerName = scorecard?.playerName || (player ? `${player.nombre} ${player.apellido}` : 'Jugador');
  const markedName = scorecard?.markerName;

  const saveOnBlur = () => {
    if (scorecard && !isDelivered) void saveAllScoresToBackend();
  };

  const renderOwnScore = (hole: GridHole) => (
    <ScoreInput
      value={scores[hole.number]?.propio}
      par={hole.par}
      onChange={(value) => updateScore(hole.number, 'propio', value)}
      onBlur={saveOnBlur}
      disabled={isDelivered}
      aria-label={`Tus golpes en el hoyo ${hole.number}`}
    />
  );

  const renderMarkedScore = (hole: GridHole) => {
    const concordance = getConcordance(hole.number);
    const ConcordanceIcon = concordance?.icon;
    return (
      <>
        <ScoreInput
          value={scores[hole.number]?.marcador}
          par={hole.par}
          shapeColor="neutral"
          onChange={(value) => updateScore(hole.number, 'marcador', value)}
          onBlur={saveOnBlur}
          disabled={isDelivered}
          aria-label={`Golpes de ${markedName || 'el jugador que marcás'} en el hoyo ${hole.number}`}
        />
        {/* El lugar se reserva siempre para que la fila no salte al comparar */}
        <span className="mt-1.5 flex h-5 items-center justify-center" title={concordance?.label}>
          {concordance && ConcordanceIcon && (
            <>
              <ConcordanceIcon className={cn('size-5', concordance.color)} strokeWidth={3} aria-hidden="true" />
              <span className="sr-only">{concordance.label}</span>
            </>
          )}
        </span>
      </>
    );
  };

  return (
    <div className="min-h-dvh bg-slate-50 pb-32 text-pencil">
      <ScorecardHeader
        title={tournament.nombre}
        subtitle={`${tournament.courseName}, ${formatDateSafe(tournament.fechaInicio)}`}
      >
        <p className="mt-4 break-words text-xl font-bold leading-snug">{playerName}</p>
        <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-base tabular-nums [&_dd]:font-bold [&_div]:flex [&_div]:gap-1.5 [&_dt]:text-emerald-100">
          <div><dt>Matrícula</dt><dd>{matricula}</dd></div>
          <div><dt>HCP Index</dt><dd>{player?.handicapIndex ?? '-'}</dd></div>
          <div><dt>HCP Course</dt><dd>{scorecard?.handicapCourse ?? '-'}</dd></div>
          {selectedTee && (
            <div><dt>Tee</dt><dd>{selectedTee.nombre}{selectedTee.grupo ? ` - ${selectedTee.grupo}` : ''}</dd></div>
          )}
        </dl>
      </ScorecardHeader>

      <main className="mx-auto max-w-[94rem] px-3 py-4 sm:px-6">
        {(isDelivered || isCancelled) && (
          <p className="mb-4 flex items-center gap-2 rounded-md border border-line bg-white px-4 py-3 text-lg font-bold">
            {isDelivered ? <Check className="size-6 shrink-0 text-primary" aria-hidden="true" /> : <X className="size-6 shrink-0 text-red-700" aria-hidden="true" />}
            {isDelivered ? 'Tarjeta entregada' : 'Tarjeta cancelada: levantaste la bola'}
          </p>
        )}

        {saveFailed && (
          <p role="alert" className="error-message">
            Los últimos golpes no se guardaron. Revisá la conexión y volvé a cargar el último hoyo.
          </p>
        )}

        <div className="mb-4 flex items-center justify-between gap-3 rounded-md border border-line bg-white p-4">
          <p className="min-w-0 break-words text-base leading-snug">
            {markedName ? (
              <>
                <span className="text-pencil-soft">Marcás a</span>
                <strong className="block text-lg leading-snug">{markedName}</strong>
              </>
            ) : isDelivered ? (
              'No marcaste a ningún jugador.'
            ) : (
              'Elegí al jugador que vas a marcar.'
            )}
          </p>
          {!isDelivered && (
            <Button
              type="button"
              variant={markedName ? 'outline' : 'default'}
              className="shrink-0 px-4"
              onClick={handleMarkerLabelClick}
            >
              {markedName ? 'Cambiar' : 'Elegir jugador'}
            </Button>
          )}
        </div>

        <ScoreGrid
          groups={groups}
          startKey={gridHoles.find((hole) => !scores[hole.number]?.propio)?.key}
          rows={[
            { key: 'propio', label: 'Vos', renderCell: renderOwnScore, total: sumRow('propio') },
            {
              key: 'marcador',
              label: markedName || 'Marcás a',
              renderCell: renderMarkedScore,
              cellClassName: (hole) => getConcordance(hole.number)?.cell,
              total: sumRow('marcador'),
            },
          ]}
        />

        {scorecard?.markerId && (
          <ul className="mt-4 flex flex-col gap-2 text-base sm:flex-row sm:flex-wrap sm:gap-x-6">
            {Object.values(CONCORDANCE).map(({ label, icon: Icon, cell, color }) => (
              <li key={label} className="flex items-center gap-2">
                <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-sm', cell)}>
                  <Icon className={cn('size-4', color)} strokeWidth={3} aria-hidden="true" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        )}

        {/* Lejos de "Entregar tarjeta" para que no se toque por error */}
        {!isDelivered && !isCancelled && (
          <div className="mt-8 border-t border-line pt-4">
            <p className="mb-3 text-base text-pencil-soft">Si no vas a terminar la vuelta, podés cancelar tu tarjeta.</p>
            <Button
              type="button"
              variant="outline"
              className="w-full border-red-700 text-red-700 hover:bg-red-50 hover:text-red-800 sm:w-auto"
              onClick={handleCancelScorecard}
            >
              Levantar bola
            </Button>
          </div>
        )}
      </main>

      <ScorecardBar
        action={
          !isDelivered && !isCancelled && (
            <Button
              type="button"
              className="h-14 shrink-0 bg-tee px-5 text-lg font-bold leading-tight text-pencil hover:bg-white focus-visible:ring-white focus-visible:ring-offset-fairway"
              onClick={handleDeliverScorecard}
            >
              Entregar<span className="hidden sm:inline"> tarjeta</span>
            </Button>
          )
        }
      >
        <dl className="flex gap-4 tabular-nums [&_dd]:text-2xl [&_dd]:font-extrabold [&_dd]:leading-tight [&_dt]:text-base [&_dt]:leading-tight [&_dt]:text-emerald-100">
          <div><dt>Gross</dt><dd>{totalPropio || '-'}</dd></div>
          <div><dt>Neto</dt><dd>{scoreNeto ?? '-'}</dd></div>
          <div><dt>Al par</dt><dd>{toPar === null ? '-' : toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : toPar}</dd></div>
        </dl>
        {!isDelivered && !isCancelled && (
          <SaveStatus state={saving ? 'saving' : saveFailed ? 'error' : 'idle'} lastSaved={lastSaved} />
        )}
      </ScorecardBar>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={modalConfig.onConfirm}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        confirmText={modalConfig.type === 'confirm' ? modalConfig.title : 'Cerrar'}
        cancelText="Volver"
      />

      <Modal
        isOpen={markerModalOpen}
        onClose={cancelMarkerAssignment}
        title={markerStep === 'search' ? '¿A quién vas a marcar?' : 'Confirmar jugador'}
        size="medium"
        footer={
          <ModalActions
            onCancel={cancelMarkerAssignment}
            onConfirm={markerStep === 'search' ? searchMarkerByMatricula : confirmMarkerAssignment}
            confirmLabel={markerStep === 'search' ? 'Buscar' : 'Marcar a este jugador'}
            loading={markerStep === 'search' ? searchingMarker : assigningMarker}
            loadingLabel={markerStep === 'search' ? 'Buscando...' : 'Guardando...'}
          />
        }
      >
        {markerStep === 'search' ? (
          <>
            <Label htmlFor="markerMatricula" className="mb-2 block">Matrícula del jugador</Label>
            <Input
              id="markerMatricula"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={markerMatricula}
              onChange={(e) => setMarkerMatricula(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchMarkerByMatricula()}
              autoFocus
            />
          </>
        ) : (
          <>
            <p className="text-lg leading-snug">
              Vas a anotar los golpes de{' '}
              <strong>{markerFound?.nombre} {markerFound?.apellido}</strong>, matrícula {markerFound?.matricula}.
            </p>
            {markerAssignmentError && (
              <p role="alert" className="mt-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-red-800">
                {markerAssignmentError}
              </p>
            )}
          </>
        )}
      </Modal>
    </div>
  );
};

export default TournamentScorecardPage;
