import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { tournamentService } from '../services/tournamentService';
import { inscriptionService } from '../services/inscriptionService';
import { Tournament } from '../types';
import { formatDateSafe } from '../utils/dateUtils';
import AccessCard from '../components/AccessCard';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { CheckCircle2 } from 'lucide-react';

const PublicInscriptionPage = () => {
  const { codigo } = useParams<{ codigo: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [matricula, setMatricula] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [inscriptionData, setInscriptionData] = useState<any>(null);

  useEffect(() => {
    loadTournament();
  }, [codigo]);

  const loadTournament = async () => {
    if (!codigo) return;
    try {
      setLoading(true);
      const data = await tournamentService.getByCodigo(codigo);
      setTournament(data);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Torneo no encontrado');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigo || !matricula.trim()) {
      setError('Ingresá tu número de matrícula.');
      return;
    }

    if (tournament?.estado === "IN_PROGRESS" || tournament?.estado === "FINALIZED") {
      setError('La inscripción a este torneo está cerrada.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      setSuccess(false);

      const response = await inscriptionService.inscribePlayer(codigo, matricula);
      setInscriptionData(response);
      setSuccess(true);
      setMatricula('');
    } catch (err: any) {
      if (err.response?.status === 404) {
        setError('Esa matrícula no está registrada. Consultá en tu club.');
      } else {
        setError(err.response?.data?.message || 'No se pudo completar la inscripción. Intentá de nuevo.');
      }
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

  const isFull = Boolean(tournament.limiteInscriptos && tournament.currentInscriptos >= tournament.limiteInscriptos);

  return (
    <AccessCard
      title={tournament.nombre}
      subtitle={
        <>
          {tournament.courseName}, {formatDateSafe(tournament.fechaInicio)}
          {tournament.fechaFin && ` al ${formatDateSafe(tournament.fechaFin)}`}
        </>
      }
    >
      {success && inscriptionData ? (
        <div role="status">
          <h2 className="flex items-center gap-2 text-2xl font-extrabold">
            <CheckCircle2 className="size-8 shrink-0 text-primary" aria-hidden="true" />
            Inscripción confirmada
          </h2>
          <dl className="my-5 space-y-2 text-lg leading-snug [&_dd]:font-bold [&_dt]:text-base [&_dt]:text-pencil-soft">
            <div><dt>Jugador</dt><dd>{inscriptionData.player.nombre} {inscriptionData.player.apellido}</dd></div>
            <div><dt>HCP Index</dt><dd>{inscriptionData.player.handicapIndex}</dd></div>
            <div><dt>Club</dt><dd>{inscriptionData.player.clubOrigen || '-'}</dd></div>
          </dl>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => {
              setSuccess(false);
              setInscriptionData(null);
            }}
          >
            Inscribir a otro jugador
          </Button>
        </div>
      ) : (
        <>
          <h2 className="text-xl font-bold">Inscribite al torneo</h2>
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <Label htmlFor="matricula" className="mb-2 block">Número de matrícula (AAG)</Label>
              <Input
                id="matricula"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                className="h-14 text-xl font-semibold"
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                required
                autoFocus
              />
            </div>

            {error && <p role="alert" className="error-message mb-0">{error}</p>}

            <Button type="submit" className="h-14 w-full text-lg font-bold" disabled={submitting}>
              {submitting ? 'Inscribiendo...' : 'Inscribirme'}
            </Button>
          </form>

          <p className="mt-6 border-t border-line pt-4 text-base">
            <span className="text-pencil-soft">Jugadores inscriptos </span>
            <strong>
              {tournament.currentInscriptos}
              {tournament.limiteInscriptos ? ` de ${tournament.limiteInscriptos}` : ''}
            </strong>
          </p>
          {isFull && <p className="mt-1 text-base font-bold text-red-700">El torneo completó su cupo.</p>}
        </>
      )}
    </AccessCard>
  );
};

export default PublicInscriptionPage;
