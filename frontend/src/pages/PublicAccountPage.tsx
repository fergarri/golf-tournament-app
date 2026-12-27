import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { accountService } from '../services/accountService';
import { PublicAccountStatement } from '../types';
import { DebtAccountIcon, PaidAccountIcon } from '../components/AccountStatusIcons';
import AccessCard from '../components/AccessCard';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

const MIN_YEAR = 1990;
const MAX_YEAR = 2080;
const SESSION_MS = 10 * 60 * 1000;
const MATRICULA_KEY = 'publicAccountMatricula';
const ACTIVITY_KEY = 'publicAccountLastActivity';
const MONTHS = [
  { month: 1, label: 'Enero' },
  { month: 2, label: 'Febrero' },
  { month: 3, label: 'Marzo' },
  { month: 4, label: 'Abril' },
  { month: 5, label: 'Mayo' },
  { month: 6, label: 'Junio' },
  { month: 7, label: 'Julio' },
  { month: 8, label: 'Agosto' },
  { month: 9, label: 'Septiembre' },
  { month: 10, label: 'Octubre' },
  { month: 11, label: 'Noviembre' },
  { month: 12, label: 'Diciembre' },
];

const formatAmount = (value: number) => {
  const amount = Number(value);
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: 2 });
};

const readSessionMatricula = () => {
  const matricula = sessionStorage.getItem(MATRICULA_KEY);
  const lastActivity = Number(sessionStorage.getItem(ACTIVITY_KEY) || 0);
  if (!matricula || !lastActivity || Date.now() - lastActivity > SESSION_MS) {
    sessionStorage.removeItem(MATRICULA_KEY);
    sessionStorage.removeItem(ACTIVITY_KEY);
    return '';
  }
  return matricula;
};

const touchSession = (matricula: string) => {
  sessionStorage.setItem(MATRICULA_KEY, matricula);
  sessionStorage.setItem(ACTIVITY_KEY, String(Date.now()));
};

const clearSession = () => {
  sessionStorage.removeItem(MATRICULA_KEY);
  sessionStorage.removeItem(ACTIVITY_KEY);
};

const PublicAccountPage = () => {
  const currentYear = new Date().getFullYear();
  const [matriculaInput, setMatriculaInput] = useState('');
  const [matricula, setMatricula] = useState(() => readSessionMatricula());
  const [year, setYear] = useState(currentYear);
  const [yearDraft, setYearDraft] = useState(String(currentYear));
  const [statement, setStatement] = useState<PublicAccountStatement | null>(null);
  const [loading, setLoading] = useState(Boolean(readSessionMatricula()));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);

  const expireSession = useCallback((message?: string) => {
    clearSession();
    setMatricula('');
    setStatement(null);
    setLoading(false);
    setSessionExpired(Boolean(message));
    setError(message || '');
  }, []);

  const markActivity = useCallback(() => {
    if (!matricula) return;
    const lastActivity = Number(sessionStorage.getItem(ACTIVITY_KEY) || 0);
    if (!lastActivity || Date.now() - lastActivity > SESSION_MS) {
      expireSession('La sesión expiró. Ingresá nuevamente tu matrícula.');
      return;
    }
    touchSession(matricula);
  }, [expireSession, matricula]);

  const loadStatement = useCallback(async (nextMatricula: string, nextYear: number) => {
    try {
      setLoading(true);
      const data = await accountService.getPublicStatement(nextMatricula, nextYear);
      setStatement(data);
      setError('');
      setSessionExpired(false);
      touchSession(nextMatricula);
    } catch (err: any) {
      const message = err.response?.data?.message || 'No se pudo cargar el estado de cuenta';
      setStatement(null);
      setError(message);
      if (err.response?.status === 404 || err.response?.status === 400) {
        clearSession();
        setMatricula('');
        setMatriculaInput(nextMatricula);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!matricula) return;
    loadStatement(matricula, year);
  }, [loadStatement, matricula, year]);

  useEffect(() => {
    if (!matricula) return;

    const onActivity = () => markActivity();
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((eventName) => window.addEventListener(eventName, onActivity, { passive: true }));

    const intervalId = window.setInterval(() => {
      const lastActivity = Number(sessionStorage.getItem(ACTIVITY_KEY) || 0);
      if (!lastActivity || Date.now() - lastActivity > SESSION_MS) {
        expireSession('La sesión expiró. Ingresá nuevamente tu matrícula.');
      }
    }, 15000);

    return () => {
      events.forEach((eventName) => window.removeEventListener(eventName, onActivity));
      window.clearInterval(intervalId);
    };
  }, [expireSession, markActivity, matricula]);

  const paymentsByMonth = useMemo(() => {
    const map = new Map<number, number>();
    statement?.payments.forEach((payment) => map.set(payment.month, Number(payment.amount)));
    return map;
  }, [statement]);

  const paidCount = paymentsByMonth.size;
  const debtCount = 12 - paidCount;

  const applyYear = (nextYear: number) => {
    if (nextYear < MIN_YEAR || nextYear > MAX_YEAR) {
      setYearDraft(String(year));
      return;
    }
    setYear(nextYear);
    setYearDraft(String(nextYear));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextMatricula = matriculaInput.trim();
    if (!nextMatricula) {
      setError('Ingresá tu matrícula');
      return;
    }
    setSubmitting(true);
    setError('');
    setSessionExpired(false);
    try {
      const data = await accountService.getPublicStatement(nextMatricula, year);
      touchSession(nextMatricula);
      setMatricula(nextMatricula);
      setStatement(data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'No se pudo cargar el estado de cuenta');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    expireSession();
    setMatriculaInput('');
  };

  if (!matricula) {
    return (
      <AccessCard title="Estado de cuenta" subtitle="Las cuotas pagas e impagas de tu club">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <Label htmlFor="public-account-matricula" className="mb-2 block">Número de matrícula</Label>
            <Input
              id="public-account-matricula"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className="h-14 text-xl font-semibold"
              value={matriculaInput}
              onChange={(e) => setMatriculaInput(e.target.value)}
              autoFocus
            />
          </div>
          {(error || sessionExpired) && (
            <p role="alert" className="error-message mb-0">
              {error || 'La sesión expiró. Ingresá nuevamente tu matrícula.'}
            </p>
          )}
          <Button type="submit" className="h-14 w-full text-lg font-bold" disabled={submitting}>
            {submitting ? 'Consultando...' : 'Ver estado de cuenta'}
          </Button>
        </form>
      </AccessCard>
    );
  }

  if (loading && !statement) return <div className="loading">Cargando estado de cuenta...</div>;

  if (!statement) {
    return (
      <AccessCard title="Estado de cuenta">
        <p role="alert" className="error-message">{error || 'No se pudo cargar el estado de cuenta'}</p>
        <Button type="button" variant="outline" onClick={handleLogout}>Volver</Button>
      </AccessCard>
    );
  }

  return (
    <AccessCard
      title={`${statement.apellido}, ${statement.nombre}`}
      subtitle={`${statement.courseName}, matrícula ${statement.matricula}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Cuotas</h2>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => applyYear(year - 1)}
            disabled={year <= MIN_YEAR}
            aria-label="Año anterior"
          >
            <ChevronLeft />
          </Button>
          <Input
            type="number"
            inputMode="numeric"
            className="h-11 w-20 px-1 text-center text-lg font-bold tabular-nums"
            aria-label="Año"
            min={MIN_YEAR}
            max={MAX_YEAR}
            value={yearDraft}
            onChange={(e) => setYearDraft(e.target.value)}
            onBlur={() => applyYear(Number(yearDraft))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyYear(Number(yearDraft));
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => applyYear(year + 1)}
            disabled={year >= MAX_YEAR}
            aria-label="Año siguiente"
          >
            <ChevronRight />
          </Button>
        </div>
      </div>

      {error && <p role="alert" className="error-message mb-0 mt-4">{error}</p>}

      <p className="mt-4 text-lg">
        <strong>{paidCount}</strong> {paidCount === 1 ? 'paga' : 'pagas'} y{' '}
        <strong>{debtCount}</strong> {debtCount === 1 ? 'impaga' : 'impagas'}
      </p>

      <ul className="mt-2 divide-y divide-line border-y border-line">
        {MONTHS.map(({ month, label }) => {
          const amount = paymentsByMonth.get(month);
          const paid = amount != null;
          return (
            <li key={month} className="flex min-h-12 items-center gap-3 py-2 text-lg">
              {paid ? <PaidAccountIcon className="size-7 shrink-0" /> : <DebtAccountIcon className="size-7 shrink-0" />}
              <span className="flex-1">{label}</span>
              {paid ? (
                <strong className="tabular-nums">${formatAmount(amount)}</strong>
              ) : (
                <strong className="text-red-700">Impaga</strong>
              )}
            </li>
          );
        })}
      </ul>

      <Button type="button" variant="outline" className="mt-6 w-full" onClick={handleLogout}>
        Salir
      </Button>
    </AccessCard>
  );
};

export default PublicAccountPage;
