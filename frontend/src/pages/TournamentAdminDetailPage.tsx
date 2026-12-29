import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { tournamentAdminService } from '../services/tournamentAdminService';
import { excelExportService } from '../services/excelExportService';
import { playerService } from '../services/playerService';
import { TournamentAdminDetail, TournamentAdminInscriptionDetail, Player } from '../types';
import ActionMenu from '../components/ActionMenu';
import Modal from '../components/Modal';
import ScoringConfigSection from '../components/ScoringConfigSection';
import { formatDateSafe } from '../utils/dateUtils';
import { formatCurrency } from '../utils/currencyUtils';
import SearchField from '../components/SearchField';
import CheckboxField from '../components/CheckboxField';
import { Button } from '../components/ui/button';
import { useDialog } from '../hooks/useDialog';

const TournamentAdminDetailPage = () => {
  const { askConfirm, dialog } = useDialog();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<TournamentAdminDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showInscriptionModal, setShowInscriptionModal] = useState(false);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [inscribedPlayerIds, setInscribedPlayerIds] = useState<Set<number>>(new Set());
  const [selectedPlayers, setSelectedPlayers] = useState<Set<number>>(new Set());
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [savingInscription, setSavingInscription] = useState(false);
  const [showScoringConfigModal, setShowScoringConfigModal] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Track local payment changes: Map<paymentId, pagado>
  const [paymentChanges, setPaymentChanges] = useState<Map<number, boolean>>(new Map());

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await tournamentAdminService.getDetail(parseInt(id));
      setDetail(data);
      setPaymentChanges(new Map());
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando detalle');
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentChange = (paymentId: number, pagado: boolean) => {
    setPaymentChanges(prev => {
      const newMap = new Map(prev);
      const originalPayment = findOriginalPayment(paymentId);
      if (originalPayment && originalPayment.pagado === pagado) {
        newMap.delete(paymentId);
      } else {
        newMap.set(paymentId, pagado);
      }
      return newMap;
    });
  };

  const findOriginalPayment = (paymentId: number) => {
    if (!detail) return null;
    for (const inscription of detail.inscriptions) {
      for (const payment of inscription.payments) {
        if (payment.paymentId === paymentId) return payment;
      }
    }
    return null;
  };

  const getPaymentStatus = (paymentId: number, originalPagado: boolean): boolean => {
    if (paymentChanges.has(paymentId)) {
      return paymentChanges.get(paymentId)!;
    }
    return originalPagado;
  };

  const calculatedTotalRecaudado = useMemo(() => {
    if (!detail) return 0;
    const cuotaValue = detail.cantidadCuotas > 0
      ? detail.valorInscripcion / detail.cantidadCuotas
      : 0;

    let paidCount = 0;
    for (const inscription of detail.inscriptions) {
      for (const payment of inscription.payments) {
        const isPaid = getPaymentStatus(payment.paymentId, payment.pagado);
        if (isPaid) paidCount++;
      }
    }
    return cuotaValue * paidCount;
  }, [detail, paymentChanges]);

  const handleSavePayments = async () => {
    if (!id || paymentChanges.size === 0) return;
    try {
      setSaving(true);
      const payments = Array.from(paymentChanges.entries()).map(([paymentId, pagado]) => ({
        paymentId,
        pagado,
      }));
      await tournamentAdminService.savePayments(parseInt(id), payments);
      setPaymentChanges(new Map());
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error guardando pagos');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveInscription = async (inscriptionId: number, playerName: string) => {
    if (!(await askConfirm('Dar de baja', `¿Dar de baja a ${playerName} de este torneo administrativo?`, 'Dar de baja'))) return;
    try {
      await tournamentAdminService.removeInscription(inscriptionId);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error dando de baja al jugador');
    }
  };

  const handleInscribe = async () => {
    if (!detail) return;
    try {
      setLoadingPlayers(true);
      setSelectedPlayers(new Set());
      const players = await playerService.getAll();
      setAllPlayers(players);
      const inscribedIds = new Set<number>(detail.inscriptions.map(i => i.playerId));
      setInscribedPlayerIds(inscribedIds);
      setShowInscriptionModal(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error cargando jugadores');
    } finally {
      setLoadingPlayers(false);
    }
  };

  const availablePlayers = allPlayers.filter(p => !inscribedPlayerIds.has(p.id));

  const filteredAvailablePlayers = availablePlayers;

  const togglePlayer = (playerId: number) => {
    const updated = new Set(selectedPlayers);
    if (updated.has(playerId)) {
      updated.delete(playerId);
    } else {
      updated.add(playerId);
    }
    setSelectedPlayers(updated);
  };

  const toggleAllPlayers = () => {
    if (selectedPlayers.size === filteredAvailablePlayers.length) {
      setSelectedPlayers(new Set());
      return;
    }
    setSelectedPlayers(new Set(filteredAvailablePlayers.map(p => p.id)));
  };

  const handleSaveInscriptions = async () => {
    if (!id || selectedPlayers.size === 0) return;
    try {
      setSavingInscription(true);
      const requests = Array.from(selectedPlayers).map(playerId =>
        tournamentAdminService.inscribePlayer(parseInt(id), playerId)
      );
      await Promise.all(requests);
      setShowInscriptionModal(false);
      setSelectedPlayers(new Set());
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error inscribiendo jugadores');
    } finally {
      setSavingInscription(false);
    }
  };

  const handleExcelExport = async () => {
    if (!id || !detail) return;
    try {
      setExportingExcel(true);
      await excelExportService.exportAdminInscriptions(parseInt(id), detail.nombre);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al descargar Excel de inscriptos');
    } finally {
      setExportingExcel(false);
    }
  };

  const filteredInscriptions = useMemo(() => {
    if (!detail) return [];
    if (!searchQuery) return detail.inscriptions;
    const q = searchQuery.toLowerCase();
    return detail.inscriptions.filter((i: TournamentAdminInscriptionDetail) =>
      `${i.playerName} ${i.email || ''} ${i.telefono || ''}`.toLowerCase().includes(q)
    );
  }, [detail, searchQuery]);

  if (loading) return <div className="loading">Cargando detalle...</div>;
  if (!detail) return <div className="error-message">Torneo no encontrado</div>;

  const cuotaColumns = Array.from({ length: detail.cantidadCuotas }, (_, i) => i + 1);

  const renderActions = (inscriptionId: number, playerName: string) => (
    <ActionMenu
      subject={playerName}
      items={[
        {
          label: 'Dar de baja',
          variant: 'danger',
          onClick: () => handleRemoveInscription(inscriptionId, playerName),
        },
      ]}
    />
  );

  return (
    <div className="leaderboard-page">
      <div className="leaderboard-header">
        <div className="header-actions">
          <button onClick={() => navigate('/administration')} className="btn-back">
            Volver a Administración
          </button>
          <button onClick={loadData} className="btn-refresh" disabled={loading}>
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>
          <button
            onClick={handleInscribe}
            className="btn-refresh"
          >
            Inscribir
          </button>
          {detail.canManageStages && (
            <button
              onClick={() => navigate(`/administration/${detail.id}/stages`)}
              className="btn-admin-stages"
            >
              Administrar Etapas
            </button>
          )}
          <button
            onClick={() => setShowScoringConfigModal(true)}
            className="btn-admin-stages"
          >
            Configurar puntaje
          </button>
          <button
            onClick={handleExcelExport}
            disabled={exportingExcel}
            className="btn-export"
          >
            {exportingExcel ? 'Descargando...' : 'Inscriptos Excel'}
          </button>
        </div>

        <div className="tournament-info">
          <h1>{detail.nombre}</h1>
          <div className="tournament-details">
            <span className="detail-item">
              <strong>Fecha:</strong> {formatDateSafe(detail.fecha)}
            </span>
            <span className="detail-item">
              <strong>Jugadores:</strong> {detail.currentInscriptos}
            </span>
            <span className="detail-item">
              <strong>Valor Inscripción:</strong> ${formatCurrency(detail.valorInscripcion)}
            </span>
            <span className="detail-item">
              <strong>Cuotas:</strong> {detail.cantidadCuotas}
            </span>
            <span className="detail-item">
              <strong>Total Recaudado:</strong>{' '}
              <span className="font-bold">${formatCurrency(calculatedTotalRecaudado)}</span>
            </span>
          </div>
        </div>
      </div>

      <SearchField
        className="mb-5"
        label="Buscar jugadores por nombre, email o teléfono"
        value={searchQuery}
        onChange={setSearchQuery}
        summary={`Mostrando ${filteredInscriptions.length} de ${detail.inscriptions.length} jugadores.`}
      />

      {error && <div className="error-message">{error}</div>}

      {detail.inscriptions.length === 0 ? (
        <div className="empty-state">
          <h2>No hay Jugadores Inscriptos</h2>
          <p>No hay jugadores inscriptos en este torneo administrativo</p>
        </div>
      ) : (
        <>
          {filteredInscriptions.length === 0 && (
            <div className="empty-state">No hay jugadores que coincidan con la búsqueda.</div>
          )}

          {filteredInscriptions.length > 0 && (
            <>
              <ul className="divide-y divide-line rounded-md border border-line bg-white xl:hidden">
                {filteredInscriptions.map((inscription, index) => (
                  <li key={inscription.inscriptionId} className="p-4">
                    <div className="flex items-start gap-3">
                      <span className="min-w-7 text-lg tabular-nums text-pencil-soft">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-lg font-bold leading-snug">{inscription.playerName}</p>
                        {inscription.telefono && <p>{inscription.telefono}</p>}
                        {inscription.email && <p className="break-all">{inscription.email}</p>}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-5">
                      {cuotaColumns.map((n) => {
                        const payment = inscription.payments.find((p) => p.cuotaNumber === n);
                        if (!payment) return null;
                        return (
                          <CheckboxField
                            key={n}
                            checked={getPaymentStatus(payment.paymentId, payment.pagado)}
                            onChange={(checked) => handlePaymentChange(payment.paymentId, checked)}
                          >
                            Cuota {n}
                          </CheckboxField>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex justify-end">{renderActions(inscription.inscriptionId, inscription.playerName)}</div>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto rounded-md border border-line bg-white xl:block">
                <table className="w-full text-left text-base">
                  <thead className="bg-mist">
                    <tr className="[&_th]:px-3 [&_th]:py-3 [&_th]:font-bold">
                      <th scope="col">N°</th>
                      <th scope="col">Jugador</th>
                      <th scope="col">Teléfono</th>
                      <th scope="col">Email</th>
                      {cuotaColumns.map((n) => (
                        <th key={n} scope="col" className="whitespace-nowrap text-center">Cuota {n}</th>
                      ))}
                      <th scope="col">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredInscriptions.map((inscription, index) => (
                      <tr key={inscription.inscriptionId} className="hover:bg-mist/40 [&_td]:px-3 [&_td]:py-2">
                        <td className="tabular-nums">{index + 1}</td>
                        <td className="font-semibold">
                          <span className="truncated-label" title={inscription.playerName}>{inscription.playerName}</span>
                        </td>
                        <td className="whitespace-nowrap">{inscription.telefono || '-'}</td>
                        <td>{inscription.email || '-'}</td>
                        {cuotaColumns.map((n) => {
                          const payment = inscription.payments.find((p) => p.cuotaNumber === n);
                          return (
                            <td key={n} className="text-center">
                              {payment ? (
                                <CheckboxField
                                  className="justify-center"
                                  aria-label={`Cuota ${n} de ${inscription.playerName}`}
                                  checked={getPaymentStatus(payment.paymentId, payment.pagado)}
                                  onChange={(checked) => handlePaymentChange(payment.paymentId, checked)}
                                >
                                  {null}
                                </CheckboxField>
                              ) : (
                                '-'
                              )}
                            </td>
                          );
                        })}
                        <td>{renderActions(inscription.inscriptionId, inscription.playerName)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {/* Siempre a mano mientras se marcan cuotas a lo largo de la lista */}
      {paymentChanges.size > 0 && (
        <div className="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-fairway p-3 pl-4 text-white shadow-lg">
          <p className="text-base font-semibold" role="status">
            {paymentChanges.size === 1 ? '1 pago sin guardar' : `${paymentChanges.size} pagos sin guardar`}
          </p>
          <Button
            type="button"
            className="bg-tee font-bold text-pencil hover:bg-white"
            onClick={handleSavePayments}
            disabled={saving}
          >
            {saving ? 'Guardando...' : 'Guardar pagos'}
          </Button>
        </div>
      )}

      <Modal
        isOpen={showInscriptionModal}
        onClose={() => setShowInscriptionModal(false)}
        title={`Inscribir Jugadores - ${detail.nombre}`}
        size="large"
        footer={
          !loadingPlayers ? (
            <div className="form-actions">
              <button
                type="button"
                onClick={() => setShowInscriptionModal(false)}
                className="btn btn-cancel"
                disabled={savingInscription}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveInscriptions}
                className="btn btn-primary"
                disabled={savingInscription || selectedPlayers.size === 0}
              >
                {savingInscription ? 'Inscribiendo...' : `Inscribir ${selectedPlayers.size} Jugador(es)`}
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="manual-inscription">
          {loadingPlayers ? (
            <div className="loading">Cargando jugadores...</div>
          ) : (
            <>
              <div className="inscription-header">
                <div className="inscription-stats">
                  <p><strong>Jugadores disponibles:</strong> {availablePlayers.length}</p>
                  <p><strong>Seleccionados:</strong> {selectedPlayers.size}</p>
                </div>
              </div>

              {filteredAvailablePlayers.length === 0 ? (
                <div className="empty-state">
                  <p>No hay jugadores disponibles para inscripción</p>
                </div>
              ) : (
                <>
                  <div className="select-all-row">
                    <label>
                      <input
                        type="checkbox"
                        checked={selectedPlayers.size === filteredAvailablePlayers.length && filteredAvailablePlayers.length > 0}
                        onChange={toggleAllPlayers}
                      />
                      <span>Seleccionar Todos ({filteredAvailablePlayers.length})</span>
                    </label>
                  </div>

                  <div className="players-list">
                    {filteredAvailablePlayers.map((player) => (
                      <div key={player.id} className="player-item">
                        <label>
                          <input
                            type="checkbox"
                            checked={selectedPlayers.has(player.id)}
                            onChange={() => togglePlayer(player.id)}
                          />
                          <div className="player-info">
                            <div className="player-name truncated-label" title={`${player.apellido} ${player.nombre}`}>
                              {player.apellido} {player.nombre}
                            </div>
                            <div className="player-details">
                              <span>Reg: {player.matricula}</span>
                              <span>HCP: {player.handicapIndex}</span>
                              {player.clubOrigen && <span>Club: {player.clubOrigen}</span>}
                            </div>
                          </div>
                        </label>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </Modal>

      <Modal
        isOpen={showScoringConfigModal}
        onClose={() => setShowScoringConfigModal(false)}
        title="Configurar puntaje"
        size="large"
        footer={
          <div className="form-actions">
            <button
              type="button"
              onClick={() => setShowScoringConfigModal(false)}
              className="btn btn-cancel"
            >
              Cerrar
            </button>
          </div>
        }
      >
        <ScoringConfigSection
          tournamentAdminId={detail.id}
          tipo={detail.tipo}
          onSaved={() => setShowScoringConfigModal(false)}
        />
      </Modal>
      {dialog}
    </div>
  );
};

export default TournamentAdminDetailPage;
