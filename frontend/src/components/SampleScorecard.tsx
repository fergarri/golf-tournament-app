import { cn } from '@/lib/utils';
import { getScoreShapeClassName, getScoreShapeKind } from '../utils/scoreShape';
import '../styles/scoreShape.css';

const HOLES = [
  { par: 4, player: 4, marker: 4 },
  { par: 4, player: 5, marker: 5 },
  { par: 3, player: 3, marker: 3 },
  { par: 5, player: 4, marker: 4 },
  { par: 4, player: 4, marker: 4 },
  { par: 4, player: 5, marker: 5 },
  { par: 3, player: 2, marker: 2 },
  { par: 4, player: 4, marker: 5 },
  { par: 5, player: 5, marker: 5 },
];

const labelClass = 'py-2.5 pl-2 text-left text-[0.8125rem] font-semibold sm:pl-4 sm:text-base';

/** Tarjeta de ejemplo del inicio: datos ficticios, con la misma notación que las tarjetas reales. */
const SampleScorecard = () => (
  <figure className="overflow-hidden rounded-md bg-white text-pencil">
    <table className="w-full table-fixed border-collapse text-center text-base tabular-nums sm:text-lg">
      <caption className="px-2 pb-2 pt-3 text-left text-base font-bold sm:px-4">
        Tarjeta de ejemplo, primeros nueve hoyos
      </caption>
      <colgroup>
        <col className="w-[4.25rem] sm:w-28" />
        {HOLES.map((_, i) => <col key={i} />)}
      </colgroup>
      <thead>
        <tr className="bg-mist">
          <th scope="col" className={labelClass}>Hoyo</th>
          {HOLES.map((_, i) => (
            <th key={i} scope="col" className="font-bold">{i + 1}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="border-b border-line text-pencil-soft">
          <th scope="row" className={labelClass}>Par</th>
          {HOLES.map((hole, i) => <td key={i}>{hole.par}</td>)}
        </tr>
        <tr className="border-b border-line">
          <th scope="row" className={labelClass}>Jugador</th>
          {HOLES.map((hole, i) => (
            <td key={i} className={cn(hole.player !== hole.marker && 'bg-tee')}>
              <span
                className={cn(
                  'inline-flex size-[1.375rem] items-center justify-center border-2 border-transparent font-bold leading-none sm:size-8',
                  getScoreShapeClassName(getScoreShapeKind(hole.player, hole.par))
                )}
              >
                {hole.player}
              </span>
            </td>
          ))}
        </tr>
        <tr>
          <th scope="row" className={labelClass}>Marcador</th>
          {HOLES.map((hole, i) => (
            <td key={i} className={cn(hole.player !== hole.marker && 'bg-tee font-bold')}>
              {hole.marker}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
    <figcaption className="border-t border-line px-2 py-3 text-base leading-snug sm:px-4">
      En el hoyo 8, el jugador anotó 4 y el marcador 5. Golfero lo marca para que lo revisen.
    </figcaption>
  </figure>
);

export default SampleScorecard;
