import { HoleScore, Scorecard } from '../types';
import { getScoreShapeClassName, getScoreShapeKind } from '../utils/scoreShape';
import CheckboxField from './CheckboxField';
import Modal from './Modal';
import ModalActions from './ModalActions';
import { Input } from './ui/input';
import { cn } from '@/lib/utils';
import '../styles/scoreShape.css';

interface EditScorecardModalProps {
  scorecard: Scorecard;
  markAsDelivered: boolean;
  saving: boolean;
  error: string;
  onScoreChange: (holeScoreId: number, value: string) => void;
  onMarkAsDeliveredChange: (delivered: boolean) => void;
  onSave: () => void;
  onClose: () => void;
}

const sumGolpes = (holes: HoleScore[]) => holes.reduce((sum, hole) => sum + (hole.golpesPropio ?? 0), 0);
const sumPar = (holes: HoleScore[]) => holes.reduce((sum, hole) => sum + hole.par, 0);

const EditScorecardModal = ({
  scorecard,
  markAsDelivered,
  saving,
  error,
  onScoreChange,
  onMarkAsDeliveredChange,
  onSave,
  onClose,
}: EditScorecardModalProps) => {
  const holes = [...scorecard.holeScores].sort((a, b) => a.numeroHoyo - b.numeroHoyo);
  const backNine = holes.filter((hole) => hole.numeroHoyo > 9);
  const groups =
    backNine.length > 0
      ? [
          { title: 'Ida', holes: holes.filter((hole) => hole.numeroHoyo <= 9) },
          { title: 'Vuelta', holes: backNine },
        ]
      : [{ title: 'Hoyos', holes }];

  const gross = sumGolpes(holes);
  const handicap = scorecard.handicapCourse;
  const neto = gross > 0 && handicap != null && !Number.isNaN(Number(handicap)) ? gross - Number(handicap) : null;
  const isComplete = holes.every((hole) => hole.golpesPropio != null && hole.golpesPropio > 0);

  const totals = [
    { label: 'HCP', value: handicap?.toFixed(1) ?? '-' },
    { label: 'Par', value: sumPar(holes) },
    { label: 'Gross', value: gross || '-' },
    { label: 'Neto', value: neto === null ? '-' : Number.isInteger(neto) ? neto : neto.toFixed(1) },
  ];

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Tarjeta de ${scorecard.playerName}`}
      size="large"
      footer={
        <div className="font-brand">
          {error && (
            <p role="alert" className="mb-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-base text-red-800">
              {error}
            </p>
          )}
          <CheckboxField
            className="mb-2"
            checked={markAsDelivered}
            onChange={onMarkAsDeliveredChange}
            disabled={!isComplete || scorecard.status === 'DELIVERED'}
          >
            {isComplete ? 'Entregada' : 'Entregada (completá todos los hoyos)'}
          </CheckboxField>
          <ModalActions
            onCancel={onClose}
            onConfirm={onSave}
            confirmLabel="Guardar cambios"
            loading={saving}
            loadingLabel="Guardando..."
          />
        </div>
      }
    >
      <div className="font-brand text-pencil">
        <dl className="grid grid-cols-4 rounded-md bg-mist py-3 text-center">
          {totals.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-base text-pencil-soft">{label}</dt>
              <dd className="text-xl font-extrabold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {groups.map((group) => (
          <section key={group.title} className="mt-6">
            <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-line pb-2">
              <h3 className="text-lg font-extrabold">{group.title}</h3>
              <p className="text-base tabular-nums">
                {sumGolpes(group.holes) || '-'} golpes, par {sumPar(group.holes)}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-9">
              {group.holes.map((hole) => (
                <div key={hole.id} className="flex flex-col items-center">
                  <label htmlFor={`hole-${hole.id}`} className="mb-2 text-center text-base leading-tight">
                    <span className="block font-bold">
                      <span className="sm:sr-only">Hoyo </span>{hole.numeroHoyo}
                    </span>
                    <span className="block text-pencil-soft">Par {hole.par}</span>
                  </label>
                  <Input
                    id={`hole-${hole.id}`}
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="15"
                    value={hole.golpesPropio ?? ''}
                    onChange={(e) => onScoreChange(hole.id, e.target.value)}
                    className={cn(
                      'size-12 border-2 border-line bg-white p-0 text-center text-xl font-bold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-solid focus-visible:outline-ring focus-visible:ring-0 focus-visible:ring-offset-0',
                      getScoreShapeClassName(getScoreShapeKind(hole.golpesPropio, hole.par))
                    )}
                  />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
};

export default EditScorecardModal;
