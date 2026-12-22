import { useEffect, useMemo, useRef, useState } from 'react';
import { accountService } from '../services/accountService';
import { courseService } from '../services/courseService';
import { AccountImportResult, AccountPlayer, Course, MembershipPayment } from '../types';
import { useAuth } from '../hooks/useAuth';
import Modal from '../components/Modal';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { DebtAccountIcon, PaidAccountIcon } from '../components/AccountStatusIcons';
import { ChevronDown, ChevronLeft, ChevronRight, Copy, Loader2, Search, Upload, X } from 'lucide-react';
import '../components/Form.css';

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

  const [updateMenuOpen, setUpdateMenuOpen] = useState(false);
  const updateMenuRef = useRef<HTMLDivElement>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importResult, setImportResult] = useState<AccountImportResult | null>(null);
  const [sheetError, setSheetError] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const publicAccountUrl = `${window.location.origin}/estado-de-cuenta`;

  const selectedCourseId = isSuperAdmin ? courseId : user?.courseId ?? null;

  useEffect(() => {
    if (!isSuperAdmin) return;
    courseService.getAll()
      .then(setCourses)
      .catch((err: any) => setError(err.response?.data?.message || 'Error cargando clubes'));
  }, [isSuperAdmin]);

  useEffect(() => {
    if (!updateMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (updateMenuRef.current && !updateMenuRef.current.contains(event.target as Node)) {
        setUpdateMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [updateMenuOpen]);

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
    setUpdateMenuOpen(false);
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

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Estados de cuenta</h1>
          <p className="text-slate-500 text-sm mt-0.5">{players.length} socios</p>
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
        <div className="relative" ref={updateMenuRef}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setUpdateMenuOpen((open) => !open)}
            disabled={isProcessing || (isSuperAdmin && !selectedCourseId)}
          >
            <Upload className="h-4 w-4" />
            {isProcessing ? 'Actualizando...' : 'Actualizar'}
            <ChevronDown className="h-4 w-4" />
          </Button>
          {updateMenuOpen && (
            <div className="absolute right-0 z-20 mt-1 min-w-[160px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
              <button
                type="button"
                className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => {
                  setUpdateMenuOpen(false);
                  setShowImportModal(true);
                }}
              >
                Manual
              </button>
              <button
                type="button"
                className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={handleAutomaticUpdate}
              >
                Automática
              </button>
            </div>
          )}
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="mb-5 flex flex-col lg:flex-row lg:items-center gap-3">
        {isSuperAdmin && (
          <select
            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
            value={courseId ?? ''}
            onChange={(e) => setCourseId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Seleccionar club</option>
            {[...courses]
              .sort((a, b) => a.nombre.localeCompare(b.nombre))
              .map((course) => (
                <option key={course.id} value={course.id}>{course.nombre}</option>
              ))}
          </select>
        )}
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            type="text"
            placeholder="Buscar por matrícula, nombre o apellido…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-8"
          />
          {searchQuery && (
            <button
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              onClick={() => setSearchQuery('')}
              type="button"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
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
        <p className="text-sm text-slate-500">Seleccioná un club para ver los estados de cuenta.</p>
      ) : loading ? (
        <div className="loading">Cargando estados de cuenta...</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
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
                  <td colSpan={14} className="px-3 py-8 text-center text-slate-500">
                    No hay socios para mostrar
                  </td>
                </tr>
              ) : (
                filteredPlayers.map((player) => (
                  <tr key={player.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-mono text-xs">{player.matricula}</td>
                    <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap">
                      {player.apellido}, {player.nombre}
                    </td>
                    {MONTHS.map((month) => {
                      const payment = paymentsByCell.get(paymentKey(player.id, month));
                      return (
                        <td key={month} className="px-1 py-1 text-center">
                          <button
                            type="button"
                            className="mx-auto flex min-h-[44px] w-full flex-col items-center justify-center gap-0.5 rounded-md hover:bg-slate-50"
                            onClick={() => openPaymentModal(player, month)}
                            title={payment ? `Pago ${formatAmount(payment.amount)}` : 'Cuota impaga'}
                          >
                            {payment ? (
                              <>
                                <PaidAccountIcon className="h-6 w-6" />
                                <span className="text-[10px] font-semibold text-emerald-700">
                                  {formatAmount(payment.amount)}
                                </span>
                              </>
                            ) : (
                              <DebtAccountIcon className="h-6 w-6" />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
              {paymentModal.player.apellido}, {paymentModal.player.nombre} · Cuota {paymentModal.month}/{year}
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
                className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 file:cursor-pointer cursor-pointer"
              />
            </div>
            {isProcessing && (
              <div className="flex flex-col items-center gap-2 py-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-slate-500">Procesando archivo…</p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm font-semibold text-slate-700">
              Pagos marcados ({importResult.pagosMarcados.length})
            </p>
            {importResult.pagosMarcados.length === 0 ? (
              <p className="text-sm text-slate-500">No se marcaron cuotas nuevas.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs">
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
