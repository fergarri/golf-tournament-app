import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { tournamentAdminPlayoffMatchService } from '../services/tournamentAdminPlayoffMatchService';
import AccessCard from '../components/AccessCard';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import Modal from '../components/Modal';

const PlayoffMatchAccessPage = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();

  const [matricula, setMatricula] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMessage, setModalMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code) return;
    if (!matricula.trim()) {
      setError('Ingresá tu número de matrícula.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      const response = await tournamentAdminPlayoffMatchService.access(code, matricula.trim());
      navigate(`/playoff-match/${code}/${response.matchId}/scorecard`, { state: { matricula: matricula.trim() } });
    } catch (err: any) {
      const message =
        err.response?.data?.message || 'No se encontró un partido para ese código y matrícula';
      setModalMessage(message);
      setModalOpen(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <AccessCard title="Match Play" subtitle={`Playoff, ronda ${code}`}>
        <h2 className="text-xl font-bold">Entrá a la tarjeta de tu partido</h2>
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
              onChange={(e) => setMatricula(e.target.value)}
              required
              autoFocus
            />
          </div>

          {error && <p role="alert" className="error-message mb-0">{error}</p>}

          <Button type="submit" className="h-14 w-full text-lg font-bold" disabled={submitting}>
            {submitting ? 'Validando...' : 'Ver mi partido'}
          </Button>
        </form>
      </AccessCard>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="No se pudo abrir el partido"
        message={modalMessage}
        type="error"
        confirmText="Cerrar"
      />
    </>
  );
};

export default PlayoffMatchAccessPage;
