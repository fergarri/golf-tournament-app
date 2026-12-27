import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  tournamentAdminPlayoffMatchService,
  UpdatePlayoffMatchHoleScore,
} from '../services/tournamentAdminPlayoffMatchService';
import { PlayoffMatchHoleInfo, PlayoffMatchState } from '../types';
import { Check, X } from 'lucide-react';
import {
  GridHole,
  GridRow,
  SaveStatus,
  ScorecardBar,
  ScorecardHeader,
  ScorecardMessage,
  ScoreGrid,
  ScoreInput,
} from '../components/HoleByHole';
import Modal from '../components/Modal';
import { Button } from '../components/ui/button';
import { cn } from '@/lib/utils';

type LocalHoleScore = { propio: number | null; rival: number | null };
type HoleMark = 'ME' | 'OPPONENT' | 'HALVED';

const PlayoffMatchScorecardPage = () => {
  const { code, matchId: matchIdParam } = useParams<{ code: string; matchId: string }>();
  const location = useLocation();
  const { matricula } = (location.state as { matricula?: string }) || {};
  const matchId = Number(matchIdParam);

  const [state, setState] = useState<PlayoffMatchState | null>(null);
  const [localScores, setLocalScores] = useState<{ [holeSequence: number]: LocalHoleScore }>({});
  const [localMarks, setLocalMarks] = useState<{ [holeSequence: number]: HoleMark | null }>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  /** Falla al guardar: se avisa sin sacar al jugador de la tarjeta */
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const [modalConfig, setModalConfig] = useState<{
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm';
    onConfirm?: () => void;
  } | null>(null);

  const saveTimeoutRef = useRef<number | null>(null);
  const localScoresRef = useRef(localScores);
  const localMarksRef = useRef(localMarks);

  useEffect(() => {
    localScoresRef.current = localScores;
  }, [localScores]);

  useEffect(() => {
    localMarksRef.current = localMarks;
  }, [localMarks]);

  useEffect(() => {
    if (!code || !matricula || !Number.isFinite(matchId)) {
      setError('Acceso inválido. Volvé a ingresar tu matrícula.');
      setLoading(false);
      return;
    }
    void loadState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, matricula, matchId]);

  // Polling para reflejar cambios cargados por el rival.
  useEffect(() => {
    if (!code || !matricula || !Number.isFinite(matchId)) return;
    if (state?.status === 'FINISHED') return;
    const interval = window.setInterval(() => {
      void refreshState({ silent: true });
    }, 3000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, matricula, matchId, state?.status]);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current !== null) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  const toRelativeMark = (absolute: string | null | undefined, side: 'A' | 'B'): HoleMark | null => {
    if (!absolute) return null;
    if (absolute === 'HALVED') return 'HALVED';
    return absolute === side ? 'ME' : 'OPPONENT';
  };

  const applyStateToLocalScores = (data: PlayoffMatchState) => {
    const mySide = data.requestingPlayerId === data.playerA.playerId ? 'A' : 'B';
    if (data.entryMode === 'WINNER') {
      const next: { [holeSequence: number]: HoleMark | null } = {};
      data.holes.forEach((hole) => {
        const absolute = mySide === 'A' ? hole.markedByA : hole.markedByB;
        next[hole.holeSequence] = toRelativeMark(absolute, mySide);
      });
      setLocalMarks(next);
      return;
    }
    const next: { [holeSequence: number]: LocalHoleScore } = {};
    data.holes.forEach((hole) => {
      next[hole.holeSequence] = {
        propio: mySide === 'A' ? hole.golpesPropioA : hole.golpesPropioB,
        rival: mySide === 'A' ? hole.golpesRivalA : hole.golpesRivalB,
      };
    });
    setLocalScores(next);
  };

  const loadState = async () => {
    if (!code || !matricula) return;
    try {
      setLoading(true);
      const data = await tournamentAdminPlayoffMatchService.getMatchState(code, matchId, matricula);
      setState(data);
      applyStateToLocalScores(data);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'No se pudo cargar el partido');
    } finally {
      setLoading(false);
    }
  };

  const refreshState = async (options?: { silent?: boolean }) => {
    if (!code || !matricula) return;
    try {
      const data = await tournamentAdminPlayoffMatchService.getMatchState(code, matchId, matricula);
      setState(data);
      // No pisamos lo que el usuario está tipeando; solo sincronizamos si no hay
      // guardado pendiente.
      if (saveTimeoutRef.current === null) {
        applyStateToLocalScores(data);
      }
    } catch (err) {
      if (!options?.silent) {
        console.error('Error refrescando el partido', err);
      }
    }
  };

  const mySide: 'A' | 'B' | null = state
    ? state.requestingPlayerId === state.playerA.playerId
      ? 'A'
      : 'B'
    : null;
  const me = state ? (mySide === 'A' ? state.playerA : state.playerB) : null;
  const opponent = state ? (mySide === 'A' ? state.playerB : state.playerA) : null;

  const updateScore = (holeSequence: number, field: 'propio' | 'rival', value: string) => {
    const parsed = value ? parseInt(value, 10) : null;
    setLocalScores((prev) => ({
      ...prev,
      [holeSequence]: {
        propio: prev[holeSequence]?.propio ?? null,
        rival: prev[holeSequence]?.rival ?? null,
        [field]: parsed,
      },
    }));

    if (saveTimeoutRef.current !== null) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = window.setTimeout(() => {
      void saveScores();
    }, 1000);
  };

  const saveScores = async () => {
    if (!code || !matricula || !state) return;
    const holeScores: UpdatePlayoffMatchHoleScore[] = state.holes
      .filter((h) => !h.pending || localScoresRef.current[h.holeSequence]?.propio != null || localScoresRef.current[h.holeSequence]?.rival != null)
      .map((h) => ({
        holeSequence: h.holeSequence,
        golpesPropio: localScoresRef.current[h.holeSequence]?.propio ?? undefined,
        golpesRival: localScoresRef.current[h.holeSequence]?.rival ?? undefined,
      }));

    try {
      setSaving(true);
      const updated = await tournamentAdminPlayoffMatchService.updateHoles(code, matchId, matricula, holeScores);
      setState(updated);
      setLastSaved(new Date());
      setSaveError('');
      saveTimeoutRef.current = null;
      // Reconciliamos los hoyos "extra" (sudden death) que puedan haberse habilitado.
      const currentLocal = localScoresRef.current;
      const next: { [holeSequence: number]: LocalHoleScore } = { ...currentLocal };
      updated.holes.forEach((hole) => {
        if (next[hole.holeSequence] === undefined) {
          next[hole.holeSequence] = {
            propio: mySide === 'A' ? hole.golpesPropioA : hole.golpesPropioB,
            rival: mySide === 'A' ? hole.golpesRivalA : hole.golpesRivalB,
          };
        }
      });
      setLocalScores(next);
    } catch (err: any) {
      setSaveError(err.response?.data?.message || 'No se pudieron guardar los golpes. Revisá la conexión y volvé a cargar el último hoyo.');
    } finally {
      setSaving(false);
    }
  };

  const saveMarks = async () => {
    if (!code || !matricula || !state) return;
    const holeScores: UpdatePlayoffMatchHoleScore[] = state.holes
      .filter((h) => !h.pending || localMarksRef.current[h.holeSequence] != null)
      .map((h) => ({
        holeSequence: h.holeSequence,
        holeResult: localMarksRef.current[h.holeSequence] ?? null,
      }));

    try {
      setSaving(true);
      const updated = await tournamentAdminPlayoffMatchService.updateHoles(code, matchId, matricula, holeScores);
      setState(updated);
      setLastSaved(new Date());
      setSaveError('');
      saveTimeoutRef.current = null;
      const side = updated.requestingPlayerId === updated.playerA.playerId ? 'A' : 'B';
      const current = localMarksRef.current;
      const next: { [holeSequence: number]: HoleMark | null } = { ...current };
      updated.holes.forEach((hole) => {
        if (next[hole.holeSequence] === undefined) {
          const absolute = side === 'A' ? hole.markedByA : hole.markedByB;
          next[hole.holeSequence] = toRelativeMark(absolute, side);
        }
      });
      setLocalMarks(next);
    } catch (err: any) {
      setSaveError(err.response?.data?.message || 'No se pudo guardar el resultado. Revisá la conexión y volvé a marcar el último hoyo.');
    } finally {
      setSaving(false);
    }
  };

  const toggleMark = (holeSequence: number, choice: HoleMark) => {
    setLocalMarks((prev) => ({
      ...prev,
      [holeSequence]: prev[holeSequence] === choice ? null : choice,
    }));
    if (saveTimeoutRef.current !== null) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = window.setTimeout(() => {
      void saveMarks();
    }, 400);
  };

  const showModal = (
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm',
    onConfirm?: () => void
  ) => {
    setModalConfig({ title, message, type, onConfirm });
  };

  const handleDeliver = () => {
    showModal(
      'Entregar tarjeta',
      '¿Seguro que querés entregar la tarjeta de este partido? No vas a poder modificarla después.',
      'confirm',
      async () => {
        if (!code || !matricula) return;
        try {
          setSaving(true);
          const updated = await tournamentAdminPlayoffMatchService.deliver(code, matchId, matricula);
          setState(updated);
          applyStateToLocalScores(updated);
          showModal('Tarjeta entregada', updated.resultSummary ? `Resultado: ${updated.resultSummary}` : 'La tarjeta fue entregada correctamente.', 'success');
        } catch (err: any) {
          showModal('Error', err.response?.data?.message || 'No se pudo entregar la tarjeta', 'error');
        } finally {
          setSaving(false);
        }
      }
    );
  };

  const handleConcede = () => {
    showModal(
      'Levantar bola',
      `¿Seguro que querés levantar la bola? Se le va a otorgar la victoria a ${opponent?.playerName ?? 'tu rival'} de inmediato.`,
      'confirm',
      async () => {
        if (!code || !matricula) return;
        try {
          setSaving(true);
          const updated = await tournamentAdminPlayoffMatchService.concede(code, matchId, matricula);
          setState(updated);
          applyStateToLocalScores(updated);
          showModal('Bola levantada', `${opponent?.playerName ?? 'Tu rival'} ganó el partido.`, 'info');
        } catch (err: any) {
          showModal('Error', err.response?.data?.message || 'No se pudo levantar la bola', 'error');
        } finally {
          setSaving(false);
        }
      }
    );
  };

  const liveStatusLabel = (): string => {
    if (!state || !me || !opponent) return '';

    // En modo ganador el cartel sigue las marcas de esta tarjeta, no el resultado
    // oficial (ese solo cuenta los hoyos en los que los dos coinciden).
    if (state.entryMode === 'WINNER') {
      const cantidad = state.cantidadHoyosJuego;
      let myWins = 0;
      let oppWins = 0;
      let markedRegular = 0;
      state.holes.forEach((hole) => {
        const mark = localMarks[hole.holeSequence];
        if (!mark) return;
        if (hole.holeSequence <= cantidad) markedRegular += 1;
        if (mark === 'ME') myWins += 1;
        else if (mark === 'OPPONENT') oppWins += 1;
      });
      const holesRemaining = Math.max(0, cantidad - markedRegular);
      if (myWins === oppWins) {
        return holesRemaining > 0 ? 'Igualados (all square)' : 'Igualados';
      }
      const leaderIsMe = myWins > oppWins;
      const margin = Math.abs(myWins - oppWins);
      const leaderName = leaderIsMe ? 'Vos vas' : `${opponent.playerName} va`;
      return `${leaderName} ${margin} UP`;
    }

    const { holesWonA, holesWonB, holesRemaining } = state.tally;
    const myHolesWon = mySide === 'A' ? holesWonA : holesWonB;
    const oppHolesWon = mySide === 'A' ? holesWonB : holesWonA;
    if (myHolesWon === oppHolesWon) {
      return holesRemaining > 0 ? 'Igualados (all square)' : 'Igualados';
    }
    const leaderIsMe = myHolesWon > oppHolesWon;
    const margin = Math.abs(myHolesWon - oppHolesWon);
    const leaderName = leaderIsMe ? 'Vos vas' : `${opponent.playerName} va`;
    return `${leaderName} ${margin} UP`;
  };

  if (loading) return <ScorecardMessage>Cargando partido...</ScorecardMessage>;

  if (error || !state || !me || !opponent || !mySide) {
    return (
      <ScorecardMessage title="No se puede mostrar el partido">
        <p>{error || 'No se encontró el partido'}</p>
        {code && (
          <Button asChild className="mt-5 w-full">
            <Link to={`/playoff-match/${code}`}>Ingresar matrícula</Link>
          </Button>
        )}
      </ScorecardMessage>
    );
  }

  const isFinished = state.status === 'FINISHED';
  const inputsDisabled = isFinished || me.cardStatus === 'DELIVERED';
  const winnerMode = state.entryMode === 'WINNER';
  const withHcp = state.scoreType === 'HCP';

  type MatchGridHole = PlayoffMatchHoleInfo & GridHole;
  const gridHoles: MatchGridHole[] = state.holes.map((hole) => ({
    ...hole,
    key: hole.holeSequence,
    number: hole.numeroHoyo,
    handicap: hole.handicapIndex,
    distance: mySide === 'A' ? hole.distanceA : hole.distanceB,
    extra: hole.holeSequence > state.cantidadHoyosJuego,
  }));
  const regularHoles = gridHoles.filter((hole) => !hole.extra);
  const groups = [
    { title: 'Ida', holes: regularHoles.filter((hole) => hole.number <= 9) },
    { title: 'Vuelta', holes: regularHoles.filter((hole) => hole.number > 9) },
    { title: 'Muerte súbita', holes: gridHoles.filter((hole) => hole.extra) },
  ].filter((group) => group.holes.length > 0);

  const myStrokesOf = (hole: PlayoffMatchHoleInfo) => (mySide === 'A' ? hole.strokesA : hole.strokesB);
  const oppStrokesOf = (hole: PlayoffMatchHoleInfo) => (mySide === 'A' ? hole.strokesB : hole.strokesA);
  const myValidadoOf = (hole: PlayoffMatchHoleInfo) => (mySide === 'A' ? hole.validadoA : hole.validadoB);

  const sumScores = (holes: PlayoffMatchHoleInfo[], field: keyof LocalHoleScore) =>
    holes.reduce((sum, hole) => sum + (localScores[hole.holeSequence]?.[field] ?? 0), 0) || '-';

  const countMark = (holes: PlayoffMatchHoleInfo[], choice: HoleMark) =>
    holes.filter((h) => localMarks[h.holeSequence] === choice).length;

  const formatPercent = (value: number) => {
    const rounded = Math.round(value * 10) / 10;
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    return text.replace('.', ',');
  };
  const allowanceLabel = formatPercent(state.hcpAllowancePercent ?? 100);

  /** Puntos de la tarjeta: golpes de hándicap que recibe el jugador en el hoyo */
  const renderStrokes = (strokes: number) =>
    strokes > 0 && (
      <span
        className="flex h-3 items-center justify-center gap-1"
        title={`Recibe ${strokes} golpe${strokes > 1 ? 's' : ''} de hándicap en este hoyo`}
      >
        {Array.from({ length: strokes }).map((_, i) => (
          <span key={i} className="size-2 rounded-full bg-primary" aria-hidden="true" />
        ))}
        <span className="sr-only">Recibe {strokes} de hándicap</span>
      </span>
    );

  const resultClass = (hole: PlayoffMatchHoleInfo, side: 'A' | 'B') => {
    if (!hole.holeWinner) return '';
    if (hole.holeWinner === 'HALVED') return 'bg-amber-100';
    return hole.holeWinner === side ? 'bg-emerald-100' : '';
  };

  /** Los golpes de hándicap van arriba del casillero; el lugar se reserva para alinear la fila */
  const strokesSlot = (strokes: number) => <span className="mb-1.5 block h-3">{renderStrokes(strokes)}</span>;

  const renderOwnScore = (hole: MatchGridHole) => (
    <>
      {strokesSlot(myStrokesOf(hole))}
      <ScoreInput
        value={localScores[hole.holeSequence]?.propio}
        onChange={(value) => updateScore(hole.holeSequence, 'propio', value)}
        disabled={inputsDisabled}
        aria-label={`Tus golpes en el hoyo ${hole.numeroHoyo}`}
      />
    </>
  );

  const renderRivalScore = (hole: MatchGridHole) => {
    const rival = localScores[hole.holeSequence]?.rival;
    const pendingMatch = rival != null && !myValidadoOf(hole);
    const matchLabel = pendingMatch ? 'Falta que coincida con su tarjeta' : 'Coincide con su tarjeta';
    const MatchIcon = pendingMatch ? X : Check;
    return (
      <>
        {strokesSlot(oppStrokesOf(hole))}
        <ScoreInput
          value={rival}
          onChange={(value) => updateScore(hole.holeSequence, 'rival', value)}
          disabled={inputsDisabled}
          className={rival == null ? undefined : pendingMatch ? 'border-red-700 bg-red-50' : 'border-primary'}
          aria-label={`Golpes de ${opponent.playerName} en el hoyo ${hole.numeroHoyo}`}
        />
        <span className="mt-1.5 flex h-5 items-center justify-center" title={rival != null ? matchLabel : undefined}>
          {rival != null && (
            <>
              <MatchIcon
                className={cn('size-5', pendingMatch ? 'text-red-800' : 'text-emerald-800')}
                strokeWidth={3}
                aria-hidden="true"
              />
              <span className="sr-only">{matchLabel}</span>
            </>
          )}
        </span>
      </>
    );
  };

  const marks: { choice: HoleMark; name: string; describe: (hole: number) => string }[] = [
    { choice: 'ME', name: me.shortName, describe: (n) => `Ganó ${me.shortName} el hoyo ${n}` },
    { choice: 'HALVED', name: 'Empate', describe: (n) => `Empate en el hoyo ${n}` },
    { choice: 'OPPONENT', name: opponent.shortName, describe: (n) => `Ganó ${opponent.shortName} el hoyo ${n}` },
  ];

  const hasConflict = (hole: MatchGridHole) =>
    Boolean(hole.markedByA && hole.markedByB) && hole.markedByA !== hole.markedByB;

  const markCellClass = (hole: MatchGridHole) => {
    if (!hole.markedByA || !hole.markedByB) return undefined;
    return hasConflict(hole) ? 'bg-red-100' : 'bg-emerald-100';
  };

  const renderMark = (hole: MatchGridHole, { choice, describe }: (typeof marks)[number]) => {
    const conflict = hasConflict(hole);
    const checked = localMarks[hole.holeSequence] === choice;
    const strokes = !withHcp || choice === 'HALVED' ? 0 : choice === 'ME' ? myStrokesOf(hole) : oppStrokesOf(hole);
    return (
      <label
        className={cn(
          'relative mx-auto flex h-14 w-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 bg-white',
          'has-focus-visible:outline-3 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring',
          checked && choice === 'HALVED' && 'border-pencil-soft bg-pencil-soft text-white',
          checked && choice !== 'HALVED' && 'border-primary bg-primary text-white',
          !checked && 'border-line',
          inputsDisabled && 'cursor-not-allowed',
          inputsDisabled && !checked && 'bg-transparent'
        )}
        title={conflict ? 'No coincide con lo que marcó tu rival' : undefined}
      >
        <input
          type="checkbox"
          className="absolute inset-0 size-full scroll-ml-28 scroll-mr-16 sm:scroll-ml-48 cursor-[inherit] opacity-0"
          checked={checked}
          disabled={inputsDisabled}
          aria-label={`${describe(hole.numeroHoyo)}${conflict ? '. No coincide con lo que marcó tu rival' : ''}`}
          onChange={() => toggleMark(hole.holeSequence, choice)}
        />
        {strokes > 0 && <span className={cn(checked && '[&_.bg-primary]:bg-white')}>{renderStrokes(strokes)}</span>}
        {checked && <Check className="size-6" strokeWidth={3} aria-hidden="true" />}
      </label>
    );
  };

  const rows: GridRow<MatchGridHole>[] = winnerMode
    ? marks.map((mark) => ({
        key: mark.choice,
        label: mark.name,
        renderCell: (hole: MatchGridHole) => renderMark(hole, mark),
        cellClassName: markCellClass,
        total: (holes: MatchGridHole[]) => countMark(holes, mark.choice),
      }))
    : [
        {
          key: 'propio',
          label: 'Vos',
          renderCell: renderOwnScore,
          cellClassName: (hole) => resultClass(hole, mySide),
          total: (holes) => sumScores(holes, 'propio'),
        },
        {
          key: 'rival',
          label: opponent.shortName,
          renderCell: renderRivalScore,
          cellClassName: (hole) => resultClass(hole, mySide === 'A' ? 'B' : 'A'),
          total: (holes) => sumScores(holes, 'rival'),
        },
      ];

  const startKey = gridHoles.find((hole) =>
    winnerMode ? !localMarks[hole.holeSequence] : !localScores[hole.holeSequence]?.propio
  )?.key;

  const decidedText = () => {
    const { leaderPlayerId, margin, holesRemaining } = state.tally;
    const winner = leaderPlayerId === me.playerId ? 'ganaste' : `ganó ${opponent.playerName}`;
    const remaining = holesRemaining > 0 ? ` (quedaban ${holesRemaining} por jugar)` : '';
    return `Partido definido: ${winner} por ${margin} ${margin === 1 ? 'hoyo' : 'hoyos'}${remaining}.`;
  };

  return (
    <div className="min-h-dvh bg-slate-50 pb-32 text-pencil">
      <ScorecardHeader title={`${me.playerName} vs. ${opponent.playerName}`} subtitle={`Match Play ${withHcp ? 'con HCP' : 'scratch'}`}>
        {winnerMode && withHcp && me.handicapCourse !== null && (
          <dl className="mt-3 space-y-1 text-base [&_dd]:font-bold [&_dt]:text-emerald-100">
            {[me, opponent].map((side) => (
              <div key={side.playerId} className="flex flex-wrap gap-x-2">
                <dt>{side.playerName}</dt>
                <dd>
                  HCP {side.handicapCourse}, juega con {side.playingHandicap ?? side.handicapCourse} ({allowanceLabel}%)
                </dd>
              </div>
            ))}
          </dl>
        )}
        {!winnerMode && me.handicapCourse !== null && (
          <p className="mt-3 text-base">Tu HCP Course: <strong>{me.handicapCourse}</strong></p>
        )}
      </ScorecardHeader>

      <main className="mx-auto max-w-[94rem] px-3 py-4 sm:px-6">
        <div className="mb-4 space-y-3 text-base leading-snug empty:hidden">
          {saveError && <p role="alert" className="error-message mb-0">{saveError}</p>}
          {isFinished && (
            <p className="rounded-md border border-line bg-white px-4 py-3 text-xl font-extrabold">
              {state.winnerPlayerId === me.playerId ? 'Ganaste' : `Ganó ${opponent.playerName}`}
              {state.resultSummary && `: ${state.resultSummary}`}
            </p>
          )}
          {!isFinished && state.tally.decided && (
            <div className="rounded-md border border-primary bg-mist px-4 py-3">
              <p className="text-lg font-bold">{decidedText()}</p>
              <p className="mt-1">
                Los hoyos que cargues ahora no cambian el resultado. Entregá la tarjeta para confirmarlo.
              </p>
            </div>
          )}
          {!isFinished && !state.canDeliver && state.blockedReason && (
            <p className="rounded-md border border-[#e3c25b] bg-[#fff8e1] px-4 py-3 text-[#5c4400]">{state.blockedReason}</p>
          )}
          {!inputsDisabled && (
            <p>
              {winnerMode
                ? 'Tocá quién ganó cada hoyo. Los dos tienen que marcar lo mismo para poder entregar.'
                : `Anotá tus golpes y los de ${opponent.playerName}: sos su marcador.`}
            </p>
          )}
          {(!winnerMode || withHcp) && (
            <p className="flex items-center gap-2">
              <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              Golpe de hándicap a favor en ese hoyo
            </p>
          )}
        </div>

        <ScoreGrid groups={groups} rows={rows} startKey={startKey} />

        {/* Lejos de "Entregar" para que no se toque por error */}
        {!inputsDisabled && (
          <div className="mt-8 border-t border-line pt-4">
            <p className="mb-3 text-base text-pencil-soft">
              Si levantás la bola, {opponent.playerName} gana el partido.
            </p>
            <Button
              type="button"
              variant="outline"
              className="w-full border-red-700 text-red-700 hover:bg-red-50 hover:text-red-800 sm:w-auto"
              onClick={handleConcede}
            >
              Levantar bola
            </Button>
          </div>
        )}
      </main>

      <ScorecardBar
        action={
          !inputsDisabled && (
            <Button
              type="button"
              className="h-14 shrink-0 bg-tee px-5 text-lg font-bold leading-tight text-pencil hover:bg-white focus-visible:ring-white focus-visible:ring-offset-fairway"
              onClick={handleDeliver}
              disabled={!state.canDeliver}
            >
              Entregar<span className="hidden sm:inline"> tarjeta</span>
            </Button>
          )
        }
      >
        <p className="break-words text-xl font-extrabold leading-tight" aria-live="polite">
          {isFinished ? 'Partido finalizado' : liveStatusLabel()}
        </p>
        {inputsDisabled
          ? !isFinished && <p className="text-base">Tarjeta entregada</p>
          : <SaveStatus state={saving ? 'saving' : saveError ? 'error' : 'idle'} lastSaved={lastSaved} />}
      </ScorecardBar>

      <Modal
        isOpen={modalConfig !== null}
        onClose={() => setModalConfig(null)}
        onConfirm={modalConfig?.onConfirm}
        title={modalConfig?.title || ''}
        message={modalConfig?.message}
        type={modalConfig?.type}
        confirmText={modalConfig?.type === 'confirm' ? modalConfig.title : 'Cerrar'}
        cancelText="Volver"
      />
    </div>
  );
};

export default PlayoffMatchScorecardPage;
