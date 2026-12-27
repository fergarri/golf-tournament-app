import { useEffect, useMemo, useState } from 'react';
import { accountService } from '../services/accountService';
import { courseService } from '../services/courseService';
import { AccountImportResult, AccountPlayer, Course, MembershipPayment } from '../types';
import { useAuth } from '../hooks/useAuth';
import Modal from '../components/Modal';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { DebtAccountIcon, PaidAccountIcon } from '../components/AccountStatusIcons';
import { ChevronLeft, ChevronRight, Copy, Loader2 } from 'lucide-react';
import SearchField from '../components/SearchField';
import ActionMenu from '../components/ActionMenu';
import { Select } from '../components/ui/select';
import { cn } from '@/lib/utils';

const MIN_YEAR = 1990;
const MAX_YEAR = 2080;
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const formatAmount = (value: number) =>
  Number(value).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const todayIso = () => new Date().toISOString().slice(0, 10);

const paymentKey = (playerId: number, month: number) => `${playerId}-${month}`;

const AccountsPage = () => {
  const { user, isSuperAdmin } = useAuth();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [yearDraft, setYearDraft] = useState(String(currentYear));
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState<number | null>(user?.courseId ?? null);
  const [players, setPlayers] = useState<AccountPlayer[]>([]);
  const [payments, setPayments] = useState<MembershipPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [paymentModal, setPaymentModal] = useState<{
    player: AccountPlayer;
    month: number;
    payment: MembershipPayment | null;
  } | null>(null);
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayIso());
  const [savingPayment, setSavingPayment] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'edit' | 'cancel' | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importResult, setImportResult] = useState<AccountImportResult | null>(null);
  const [sheetError, setSheetError] = useState('');
  const [openPlayerId, setOpenPlayerId] = useState<number | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const publicAccountUrl = `${window.location.origin}/estado-de-cuenta`;

  const selectedCourseId = isSuperAdmin ? courseId : user?.courseId ?? null;

  useEffect(() => {
    if (!isSuperAdmin) return;
    courseService.getAll()
      .then(setCourses)
      .catch((err: any) => setError(err.response?.data?.message || 'Error cargando clubes'));
  }, [isSuperAdmin]);

  const loadStatement = async (nextYear = year, nextCourseId = selectedCourseId) => {
    if (isSuperAdmin && !nextCourseId) {
      setPlayers([]);
      setPayments([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await accountService.getStatement(nextYear, nextCourseId);
      setPlayers(data.players);
      setPayments(data.payments);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando estados de cuenta');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatement(year, selectedCourseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, selectedCourseId]);

  const paymentsByCell = useMemo(() => {
    const map = new Map<string, MembershipPayment>();
    payments.forEach((payment) => map.set(paymentKey(payment.playerId, payment.month), payment));
    return map;
  }, [payments]);

  const filteredPlayers = searchQuery
    ? players.filter((player) => {
        const q = searchQuery.toLowerCase().trim();
        return [player.nombre, player.apellido, player.matricula].join(' ').toLowerCase().includes(q);
      })
    : players;

  const applyYear = (nextYear: number) => {
    if (nextYear < MIN_YEAR || nextYear > MAX_YEAR) {
      setYearDraft(String(year));
      return;
    }
    setYear(nextYear);
    setYearDraft(String(nextYear));
  };

  const openPaymentModal = (player: AccountPlayer, month: number) => {
    const payment = paymentsByCell.get(paymentKey(player.id, month)) ?? null;
    setPaymentModal({ player, month, payment });
    setAmount(payment ? String(payment.amount) : '');
    setPaymentDate(payment?.paymentDate ?? todayIso());
    setConfirmAction(null);
  };

  const closePaymentModal = () => {
    setPaymentModal(null);
    setConfirmAction(null);
    setSavingPayment(false);
  };

  const parseAmount = () => {
    const value = Number(amount.replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) {
      setError('Ingresá un importe válido');
      return null;
    }
    if (!paymentDate) {
      setError('Ingresá la fecha de pago');
      return null;
    }
    return value;
  };

  const handleSaveNewPayment = async () => {
    if (!paymentModal) return;
    const parsedAmount = parseAmount();
    if (parsedAmount == null) return;
    try {
      setSavingPayment(true);
      setError('');
      await accountService.createPayment({
        playerId: paymentModal.player.id,
        courseId: selectedCourseId,
        year,
        month: paymentModal.month,
        amount: parsedAmount,
        paymentDate,
      });
      closePaymentModal();
      await loadStatement();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error guardando el pago');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleConfirmEdit = async () => {
    if (!paymentModal?.payment) return;
    const parsedAmount = parseAmount();
    if (parsedAmount == null) return;
    try {
      setSavingPayment(true);
      setError('');
      await accountService.updatePayment(paymentModal.payment.id, {
        amount: parsedAmount,
        paymentDate,
      });
      closePaymentModal();
      await loadStatement();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error actualizando el pago');
    } finally {
      setSavingPayment(false);
      setConfirmAction(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!paymentModal?.payment) return;
    try {
      setSavingPayment(true);
      setError('');
      await accountService.cancelPayment(paymentModal.payment.id);
      closePaymentModal();
      await loadStatement();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cancelando el pago');
    } finally {
      setSavingPayment(false);
      setConfirmAction(null);
    }
  };

  const handleManualImport = async () => {
    if (!selectedFile) {
      setError('Por favor seleccioná un archivo');
      return;
    }
    try {
      setIsProcessing(true);
      setError('');
      const result = await accountService.importFile(selectedFile, selectedCourseId);
      setImportResult(result);
      setSelectedFile(null);
      await loadStatement();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error procesando archivo');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAutomaticUpdate = async () => {
    if (isSuperAdmin && !selectedCourseId) {
      setSheetError('Debe seleccionar un club');
      return;
    }
    try {
      setIsProcessing(true);
      setError('');
      const result = await accountService.importFromSheet(selectedCourseId);
      setImportResult(result);
      setShowImportModal(true);
      await loadStatement();
    } catch (err: any) {
      setSheetError(err.response?.data?.message || 'Error al intentar procesar la planilla publica');
    } finally {
      setIsProcessing(false);
    }
  };

  const closeImportModal = () => {
    setShowImportModal(false);
    setSelectedFile(null);
    setImportResult(null);
  };

  const renderPaymentCell = (player: AccountPlayer, month: number, showMonth = false) => {
    const payment = paymentsByCell.get(paymentKey(player.id, month));
    return (
      <button
        key={month}
        type="button"
        className={cn(
          'mx-auto flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-md hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          showMonth && 'border border-line py-2'
        )}
        onClick={() => openPaymentModal(player, month)}
        title={payment ? `Pago ${formatAmount(payment.amount)}` : 'Cuota impaga'}
        aria-label={`Cuota ${month} de ${player.apellido}: ${payment ? `paga, ${formatAmount(payment.amount)}` : 'impaga'}`}
      >
        {showMonth && <span className="text-base font-semibold">Cuota {month}</span>}
        {payment ? <PaidAccountIcon className="size-7" /> : <DebtAccountIcon className="size-7" />}
        {payment ? (
          <span className="text-xs font-semibold tabular-nums">{formatAmount(payment.amount)}</span>
        ) : (
          showMonth && <span className="text-xs text-red-700">Impaga</span>
        )}
      </button>
    );
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold leading-tight text-pencil">Estados de cuenta</h1>
          <p className="text-pencil-soft text-sm mt-0.5">{players.length} socios</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a
              href={publicAccountUrl}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-emerald-700 underline underline-offset-2"
            >
              {publicAccountUrl}
            </a>
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(publicAccountUrl);
                  setLinkCopied(true);
                  window.setTimeout(() => setLinkCopied(false), 2000);
                } catch {
                  setError('No se pudo copiar el link público');
                }
              }}
            >
              <Copy className="h-4 w-4" />
              {linkCopied ? 'Copiado' : 'Copiar link'}
            </Button>
          </div>
        </div>
        <ActionMenu
          label={isProcessing ? 'Actualizando...' : 'Actualizar'}
          disabled={isProcessing || (isSuperAdmin && !selectedCourseId)}
          items={[
            { label: 'Manual', onClick: () => setShowImportModal(true) },
            { label: 'Automática', onClick: handleAutomaticUpdate },
          ]}
        />
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="mb-5 flex flex-col lg:flex-row lg:items-end gap-3">
        {isSuperAdmin && (
          <Select
            aria-label="Club"
            className="lg:w-72"
            value={courseId ?? ''}
            onChange={(e) => setCourseId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Seleccionar club</option>
            {[...courses]
              .sort((a, b) => a.nombre.localeCompare(b.nombre))
              .map((course) => (
                <option key={course.id} value={course.id}>{course.nombre}</option>
              ))}
          </Select>
        )}
        <SearchField
          label="Buscar por matrícula, nombre o apellido"
          value={searchQuery}
          onChange={setSearchQuery}
        />
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => applyYear(year - 1)}
            disabled={year <= MIN_YEAR}
            aria-label="Año anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="number"
            min={MIN_YEAR}
            max={MAX_YEAR}
            value={yearDraft}
            onChange={(e) => setYearDraft(e.target.value)}
            onBlur={() => applyYear(Number(yearDraft))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyYear(Number(yearDraft));
            }}
            className="w-24 text-center"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => applyYear(year + 1)}
            disabled={year >= MAX_YEAR}
            aria-label="Año siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {isSuperAdmin && !selectedCourseId ? (
        <p className="text-sm text-pencil-soft">Seleccioná un club para ver los estados de cuenta.</p>
      ) : loading ? (
        <div className="loading">Cargando estados de cuenta...</div>
      ) : (
        <>
        {/* En celular, el socio muestra cuántas pagó y al tocarlo se abren sus meses */}
        <ul className="divide-y divide-line rounded-md border border-line bg-white xl:hidden">
          {filteredPlayers.length === 0 && <li className="p-4 text-lg text-pencil-soft">No hay socios para mostrar</li>}
          {filteredPlayers.map((player) => {
            const isOpen = openPlayerId === player.id;
            const paidCount = MONTHS.filter((month) => paymentsByCell.has(paymentKey(player.id, month))).length;
            return (
              <li key={player.id}>
                <button
                  type="button"
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  aria-expanded={isOpen}
                  onClick={() => setOpenPlayerId(isOpen ? null : player.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-lg font-bold leading-snug">
                      {player.apellido}, {player.nombre}
                    </span>
                    <span className="text-base text-pencil-soft">
                      Matrícula {player.matricula}, {paidCount} de {MONTHS.length} pagas
                    </span>
                  </span>
                  <ChevronRight className={cn('size-5 shrink-0 transition-transform', isOpen && 'rotate-90')} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div className="grid grid-cols-3 gap-2 px-4 pb-4 sm:grid-cols-6">
                    {MONTHS.map((month) => renderPaymentCell(player, month, true))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto rounded-md border border-line bg-white xl:block">
          <table className="min-w-full text-base tabular-nums">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Matrícula</th>
                <th className="px-3 py-2 text-left font-semibold">Socio</th>
                {MONTHS.map((month) => (
                  <th key={month} className="px-2 py-2 text-center font-semibold w-16">{month}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredPlayers.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-3 py-8 text-center text-pencil-soft">
                    No hay socios para mostrar
                  </td>
                </tr>
              ) : (
                filteredPlayers.map((player) => (
                  <tr key={player.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-xs">{player.matricula}</td>
                    <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap">
                      {player.apellido}, {player.nombre}
                    </td>
                    {MONTHS.map((month) => (
                      <td key={month} className="px-1 py-1 text-center">{renderPaymentCell(player, month)}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </>
      )}

      <Modal
        isOpen={!!paymentModal && !confirmAction}
        onClose={closePaymentModal}
        title={paymentModal?.payment ? 'Editar pago' : 'Marcar cuota como paga'}
        size="small"
        footer={
          <div className="flex gap-3 justify-end">
            <Button variant="outline" type="button" onClick={closePaymentModal} disabled={savingPayment}>
              Cerrar
            </Button>
            {paymentModal?.payment && (
              <Button
                variant="outline"
                type="button"
                onClick={() => setConfirmAction('cancel')}
                disabled={savingPayment}
              >
                Cancelar Pago
              </Button>
            )}
            <Button
              type="button"
              disabled={savingPayment}
              onClick={() => {
                if (paymentModal?.payment) {
                  if (parseAmount() == null) return;
                  setConfirmAction('edit');
                } else {
                  handleSaveNewPayment();
                }
              }}
            >
              Guardar
            </Button>
          </div>
        }
      >
        {paymentModal && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {paymentModal.player.apellido}, {paymentModal.player.nombre}, cuota {paymentModal.month}/{year}
            </p>
            <div className="form-group">
              <label>Importe *</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Fecha *</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={confirmAction === 'edit'}
        onClose={() => setConfirmAction(null)}
        title="Confirmar edición"
        message="¿Guardar los cambios de este pago?"
        type="confirm"
        confirmText="Guardar"
        cancelText="Volver"
        onConfirm={handleConfirmEdit}
      />

      <Modal
        isOpen={confirmAction === 'cancel'}
        onClose={() => setConfirmAction(null)}
        title="Cancelar pago"
        message="El pago se cancelará y la cuota volverá a figurar como impaga."
        type="confirm"
        confirmText="Cancelar Pago"
        cancelText="Volver"
        onConfirm={handleConfirmCancel}
      />

      <Modal
        isOpen={!!sheetError}
        onClose={() => setSheetError('')}
        title="Actualizar cuentas"
        message={sheetError}
        type="error"
        confirmText="Cerrar"
      />

      <Modal
        isOpen={showImportModal}
        onClose={closeImportModal}
        title="Actualizar cuentas"
        size="medium"
        footer={
          <div className="flex gap-3 justify-end">
            {!importResult ? (
              <>
                <Button variant="outline" onClick={closeImportModal} disabled={isProcessing}>
                  Cancelar
                </Button>
                <Button onClick={handleManualImport} disabled={!selectedFile || isProcessing}>
                  {isProcessing ? <><Loader2 className="h-4 w-4 animate-spin" /> Procesando…</> : 'Procesar'}
                </Button>
              </>
            ) : (
              <Button onClick={closeImportModal}>Cerrar</Button>
            )}
          </div>
        }
      >
        {!importResult ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Seleccioná el archivo <span className="font-semibold">.xlsx</span> con las columnas fecha, importe, cuit, apellido_nombre, detalle, mes y año.
            </p>
            <div>
              <Label htmlFor="accounts-file" className="mb-1.5 block">Archivo Excel (.xlsx)</Label>
              <input
                id="accounts-file"
                type="file"
                accept=".xlsx"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                disabled={isProcessing}
                className="block w-full text-sm text-pencil-soft file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 file:cursor-pointer cursor-pointer"
              />
            </div>
            {isProcessing && (
              <div className="flex flex-col items-center gap-2 py-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-pencil-soft">Procesando archivo…</p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm font-semibold text-slate-700">
              Pagos marcados ({importResult.pagosMarcados.length})
            </p>
            {importResult.pagosMarcados.length === 0 ? (
              <p className="text-sm text-pencil-soft">No se marcaron cuotas nuevas.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-md border border-slate-200">
                <table className="w-full text-base">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left">Socio</th>
                      <th className="px-3 py-2 text-left">Cuota</th>
                      <th className="px-3 py-2 text-right">Importe</th>
                      <th className="px-3 py-2 text-left">Fecha</th>
                      <th className="px-3 py-2 text-left">Coincidencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResult.pagosMarcados.map((item, idx) => (
                      <tr key={`${item.matricula}-${item.month}-${item.year}-${idx}`} className="border-t border-slate-100">
                        <td className="px-3 py-2">{item.apellido}, {item.nombre}</td>
                        <td className="px-3 py-2">{item.month}/{item.year}</td>
                        <td className="px-3 py-2 text-right">{formatAmount(item.amount)}</td>
                        <td className="px-3 py-2">{item.paymentDate}</td>
                        <td className="px-3 py-2">{item.matchType === 'NOMBRE' ? 'Nombre' : 'CUIT'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AccountsPage;
