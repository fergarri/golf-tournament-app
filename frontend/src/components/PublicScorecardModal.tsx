import { useEffect, useMemo, useState } from 'react';
import { scorecardService } from '../services/scorecardService';
import { HoleScore, Scorecard } from '../types';
import { getScorecardStatusLabel } from '../utils/scorecardStatusLabel';
import { getScoreShapeClassName, getScoreShapeKind } from '../utils/scoreShape';
import {
  canViewPublicScorecard,
  formatNeto,
  formatScoreToPar,
} from '../utils/publicScorecard';
import Modal from './Modal';
import { cn } from '@/lib/utils';
import '../styles/scoreShape.css';

const STATUS_TEXT: Record<string, string> = {
  DS: 'Descalificado',
  CA: 'Tarjeta cancelada',
  INA: 'Inactivo',
  NM: 'Tarjeta sin entregar',
};

export interface PublicScorecardOpenRequest {
  scorecardId: number;
  playerName: string;
  handicapIndex?: number;
  handicapCourse?: number;
  tournamentId?: number;
}

interface PublicScorecardModalProps {
  request: PublicScorecardOpenRequest | null;
  onClose: () => void;
}

const sumGolpes = (holes: HoleScore[]) => holes.reduce((s, h) => s + (h.golpesPropio ?? 0), 0);
const sumPar = (holes: HoleScore[]) => holes.reduce((s, h) => s + h.par, 0);

const renderGolpeValue = (golpes: number | null | undefined, par: number) => {
  if (golpes === null || golpes === undefined) return '-';
  const shapeClass = getScoreShapeClassName(getScoreShapeKind(golpes, par), 'semantic');
  if (!shapeClass) return golpes;
  return <span className={`score-shape-value ${shapeClass}`}>{golpes}</span>;
};

const PublicScorecardModal = ({ request, onClose }: PublicScorecardModalProps) => {
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!request) {
      setScorecard(null);
      setError('');
      setLoading(false);
      return;
    }

    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setError('');
        const data = await scorecardService.getById(request.scorecardId);
        if (cancelled) return;
        if (request.tournamentId != null && data.tournamentId !== request.tournamentId) {
          setScorecard(null);
          setError('No se pudo mostrar la tarjeta de este jugador.');
          return;
        }
        if (!canViewPublicScorecard(data.status, data.id)) {
          setScorecard(null);
          setError('Esta tarjeta está en curso y no se puede mostrar.');
          return;
        }
        setScorecard(data);
      } catch {
        if (!cancelled) {
          setScorecard(null);
          setError('No se pudo cargar la tarjeta.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [request]);

  const layout = useMemo(() => {
    if (!scorecard?.holeScores?.length) return null;
    const sorted = [...scorecard.holeScores].sort((a, b) => a.numeroHoyo - b.numeroHoyo);
    const nineHoles = scorecard.cantidadHoyosJuego === 9;
    const frontNine = sorted.filter((h) => h.numeroHoyo <= 9);
    const backNine = nineHoles ? [] : sorted.filter((h) => h.numeroHoyo > 9);
    const hasBackNine = backNine.length > 0;
    const holes = hasBackNine ? [...frontNine, ...backNine] : frontNine.length ? frontNine : sorted;
    const totalGross = sumGolpes(holes);
    const totalParSum = sumPar(holes);
    const hc = scorecard.handicapCourse ?? request?.handicapCourse;
    const neto =
      totalGross > 0 && hc != null && !Number.isNaN(Number(hc)) ? totalGross - Number(hc) : null;
    const toPar = neto != null ? neto - totalParSum : null;
    return {
      holes,
      frontNine,
      backNine,
      hasBackNine,
      totalGross,
      neto,
      toPar,
    };
  }, [scorecard, request?.handicapCourse]);

  useEffect(() => {
    if (!request) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [request, onClose]);

  if (!request) return null;

  const playerName = request.playerName || scorecard?.playerName;
  const handicapCourse = scorecard?.handicapCourse ?? request.handicapCourse;
  const handicapIndex = request.handicapIndex;
  const statusCode = scorecard ? getScorecardStatusLabel(scorecard.status, true)?.code : undefined;

  const summary = layout && [
    { label: 'Gross', value: layout.totalGross || '-' },
    { label: 'Neto', value: layout.neto != null ? formatNeto(layout.neto) : '-' },
    { label: 'Al par', value: layout.toPar != null ? formatScoreToPar(layout.toPar) : '-' },
  ];
  const sections = !layout
    ? []
    : layout.hasBackNine
      ? [
          { title: 'Ida', holes: layout.frontNine },
          { title: 'Vuelta', holes: layout.backNine },
        ]
      : [{ title: 'Hoyos', holes: layout.holes }];

  return (
    <Modal isOpen onClose={onClose} title={playerName || 'Tarjeta'} size="medium">
      <p className="-mt-2 mb-4 text-base text-pencil-soft">
        HCP Index {handicapIndex != null ? Number(handicapIndex).toFixed(1) : '-'}, HCP Course{' '}
        {handicapCourse != null ? Number(handicapCourse).toFixed(1) : '-'}
        {statusCode && <strong className="block text-pencil">{STATUS_TEXT[statusCode] ?? statusCode}</strong>}
      </p>
      {loading && <p className="py-8 text-lg">Cargando tarjeta...</p>}
      {!loading && error && <p role="alert" className="error-message">{error}</p>}
      {!loading && !error && summary && (
        <>
          <dl className="mb-4 grid grid-cols-3 rounded-md bg-mist py-3 text-center">
            {summary.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-base text-pencil-soft">{label}</dt>
                <dd className="text-2xl font-extrabold leading-tight tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {/* Ida y vuelta lado a lado: los 18 hoyos entran en la pantalla del celular */}
          <div className={cn('grid gap-3', sections.length > 1 && 'grid-cols-2')}>
            {sections.map(({ title, holes }) => (
              <table key={title} className="w-full border-collapse text-center text-base tabular-nums">
                <caption className="pb-1 text-left text-lg font-extrabold">{title}</caption>
                <thead>
                  <tr className="border-b-2 border-pencil text-pencil-soft [&_th]:pb-1 [&_th]:font-normal">
                    <th scope="col">Hoyo</th>
                    <th scope="col">Par</th>
                    <th scope="col">Golpes</th>
                  </tr>
                </thead>
                <tbody>
                  {holes.map((hole) => (
                    <tr key={hole.id} className="border-b border-line">
                      <th scope="row" className="bg-mist font-bold">{hole.numeroHoyo}</th>
                      <td className="text-pencil-soft">{hole.par}</td>
                      <td className="h-11 text-lg font-bold">{renderGolpeValue(hole.golpesPropio, hole.par)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="[&_:is(td,th)]:pt-2 [&_:is(td,th)]:font-bold">
                    <th scope="row">Total</th>
                    <td>{sumPar(holes)}</td>
                    <td className="text-xl">{sumGolpes(holes) || '-'}</td>
                  </tr>
                </tfoot>
              </table>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
};

interface PublicPlayerNameProps {
  name: string;
  status?: string;
  scorecardId?: number | null;
  onOpen: () => void;
}

export const PublicPlayerName = ({ name, status, scorecardId, onOpen }: PublicPlayerNameProps) => {
  if (!canViewPublicScorecard(status, scorecardId)) {
    return <>{name}</>;
  }
  return (
    <button
      type="button"
      title="Ver tarjeta"
      className="rounded-sm text-left font-bold text-fairway underline decoration-line decoration-2 underline-offset-4 hover:decoration-fairway focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
    >
      {name}
    </button>
  );
};

export default PublicScorecardModal;
