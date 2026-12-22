import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Wallet } from 'lucide-react';
import { accountService } from '../services/accountService';
import { PublicAccountStatement } from '../types';
import { DebtAccountIcon, PaidAccountIcon } from '../components/AccountStatusIcons';
import './PublicAccountPage.css';

const MIN_YEAR = 1990;
const MAX_YEAR = 2080;
const SESSION_MS = 10 * 60 * 1000;
const MATRICULA_KEY = 'publicAccountMatricula';
const ACTIVITY_KEY = 'publicAccountLastActivity';
const MONTHS = [
  { month: 1, label: 'Ene' },
  { month: 2, label: 'Feb' },
  { month: 3, label: 'Mar' },
  { month: 4, label: 'Abr' },
  { month: 5, label: 'May' },
  { month: 6, label: 'Jun' },
  { month: 7, label: 'Jul' },
  { month: 8, label: 'Ago' },
  { month: 9, label: 'Sep' },
  { month: 10, label: 'Oct' },
  { month: 11, label: 'Nov' },
  { month: 12, label: 'Dic' },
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

  return (
    <div className="public-account-page">
      <div className="public-account-shell">
        <div className="public-account-brand">
          <div className="public-account-brand-icon">
            <Wallet size={18} />
          </div>
          <div>
            <h1>Estado de cuenta</h1>
            <p>Consulta de cuotas del club</p>
          </div>
        </div>

        <div className="public-account-card">
          {!matricula ? (
            <form className="public-account-login" onSubmit={handleSubmit}>
              <h2>Ingresá tu matrícula</h2>
              <p>Vas a ver las cuotas pagas e impagas de tu club.</p>
              <label htmlFor="public-account-matricula">Matrícula</label>
              <input
                id="public-account-matricula"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={matriculaInput}
                onChange={(e) => setMatriculaInput(e.target.value)}
                placeholder="Número de matrícula"
                autoFocus
              />
              {error && <div className="public-account-error">{error}</div>}
              {sessionExpired && !error && (
                <div className="public-account-error">La sesión expiró. Ingresá nuevamente tu matrícula.</div>
              )}
              <button type="submit" disabled={submitting}>
                {submitting ? 'Consultando...' : 'Ver estado de cuenta'}
              </button>
            </form>
          ) : loading && !statement ? (
            <div className="public-account-loading">
              <Loader2 className="inline h-4 w-4 animate-spin" /> Cargando estado de cuenta...
            </div>
          ) : statement ? (
            <>
              <div className="public-account-header">
                <div>
                  <h2>{statement.apellido}, {statement.nombre}</h2>
                  <p className="public-account-meta">
                    Mat. {statement.matricula} · {statement.courseName}
                  </p>
                </div>
                <button type="button" className="public-account-logout" onClick={handleLogout}>
                  Salir
                </button>
              </div>

              <div className="public-account-year">
                <button
                  type="button"
                  onClick={() => applyYear(year - 1)}
                  disabled={year <= MIN_YEAR}
                  aria-label="Año anterior"
                >
                  <ChevronLeft size={16} />
                </button>
                <input
                  type="number"
                  min={MIN_YEAR}
                  max={MAX_YEAR}
                  value={yearDraft}
                  onChange={(e) => setYearDraft(e.target.value)}
                  onBlur={() => applyYear(Number(yearDraft))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyYear(Number(yearDraft));
                  }}
                />
                <button
                  type="button"
                  onClick={() => applyYear(year + 1)}
                  disabled={year >= MAX_YEAR}
                  aria-label="Año siguiente"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {error && <div className="public-account-error">{error}</div>}

              <div className="public-account-summary">
                <div className="paid">
                  <strong>{paidCount}</strong>
                  <span>Pagas</span>
                </div>
                <div className="debt">
                  <strong>{debtCount}</strong>
                  <span>Impagas</span>
                </div>
              </div>

              <div className="public-account-grid">
                {MONTHS.map(({ month, label }) => {
                  const amount = paymentsByMonth.get(month);
                  const paid = amount != null;
                  return (
                    <div key={month} className={`public-account-month ${paid ? 'paid' : 'debt'}`}>
                      <span className="month-name">{label}</span>
                      {paid ? <PaidAccountIcon className="h-6 w-6" /> : <DebtAccountIcon className="h-6 w-6" />}
                      {paid ? (
                        <span className="month-amount">${formatAmount(amount)}</span>
                      ) : (
                        <span className="month-status">Impaga</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div>
              <div className="public-account-error">{error || 'No se pudo cargar el estado de cuenta'}</div>
              <button type="button" className="public-account-logout" onClick={handleLogout} style={{ marginTop: '0.75rem' }}>
                Volver
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PublicAccountPage;
