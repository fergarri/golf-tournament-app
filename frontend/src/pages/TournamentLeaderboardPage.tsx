import { useState, useEffect, useMemo } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import { tournamentService } from '../services/tournamentService';
import { leaderboardService } from '../services/leaderboardService';
import { scorecardService } from '../services/scorecardService';
import { inscriptionService } from '../services/inscriptionService';
import { tournamentAdminService } from '../services/tournamentAdminService';
import { excelExportService } from '../services/excelExportService';
import { Tournament, LeaderboardEntry, Scorecard, TournamentScore, ExportTournamentInscriptionsResult } from '../types';
import { standardRank } from '../utils/ranking';
import { getTournamentStatus } from '../utils/tournamentStatus';
import { TableAction } from '../components/Table';
import { Tab } from '../components/Tabs';
import ActionMenu, { ActionMenuItem } from '../components/ActionMenu';
import CheckboxField from '../components/CheckboxField';
import EditScorecardModal from '../components/EditScorecardModal';
import LeaderboardTable from '../components/LeaderboardTable';
import ModalActions from '../components/ModalActions';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import ManualInscriptionModal from '../components/ManualInscriptionModal';
import PrintScorecardsModal from '../components/PrintScorecardsModal';
import Modal from '../components/Modal';
import ResultsMessageModal from '../components/ResultsMessageModal';
import PublicScorecardModal, { PublicScorecardOpenRequest } from '../components/PublicScorecardModal';
import { formatDateSafe } from '../utils/dateUtils';
import { buildResultsShareMessage } from '../utils/resultsMessage';
import '../components/Form.css';
import './TournamentLeaderboardPage.css';
import './TournamentScorecardPage.css';

const TournamentLeaderboardPage = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isFinal = searchParams.get('final') === 'true';

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [tournamentScores, setTournamentScores] = useState<TournamentScore[]>([]);
  const [calculating, setCalculating] = useState(false);
  const [showCalculateModal, setShowCalculateModal] = useState(false);
  const [recalculateHandicap, setRecalculateHandicap] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('general'); // 'general', categoryId, 'scratch'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingScorecardId, setEditingScorecardId] = useState<number | null>(null);
  const [editingScorecard, setEditingScorecard] = useState<Scorecard | null>(null);
  const [scorecardRequest, setScorecardRequest] = useState<PublicScorecardOpenRequest | null>(null);
  const [scorecardError, setScorecardError] = useState('');
  const [savingScorecard, setSavingScorecard] = useState(false);
  const [paymentChanges, setPaymentChanges] = useState<Map<number, boolean>>(new Map());
  const [savingPayments, setSavingPayments] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [resultsMessageModal, setResultsMessageModal] = useState<string | null>(null);
  const [exportingInscriptions, setExportingInscriptions] = useState(false);
  const [exportResult, setExportResult] = useState<ExportTournamentInscriptionsResult | null>(null);
  const [exportingExcelInscriptions, setExportingExcelInscriptions] = useState(false);
  const [exportingExcelResults, setExportingExcelResults] = useState(false);
  const [markAsDelivered, setMarkAsDelivered] = useState(false);
  const [showInscriptionModal, setShowInscriptionModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [prizeConfirmation, setPrizeConfirmation] = useState<{
    prizeType: string;
    prizeLabel: string;
    row: LeaderboardEntry;
  } | null>(null);
  const [assigningPrize, setAssigningPrize] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<
    | null
    | { kind: 'finalize' }
    | { kind: 'pause' }
    | { kind: 'reopen' }
    | { kind: 'removeInscription'; entry: LeaderboardEntry }
    | { kind: 'disqualify'; entry: LeaderboardEntry }
    | { kind: 'undoDisqualify'; entry: LeaderboardEntry }
    | { kind: 'cancelScorecard'; entry: LeaderboardEntry }
    | { kind: 'undoCancelScorecard'; entry: LeaderboardEntry }
  >(null);
  const [confirmActionLoading, setConfirmActionLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, [id]);

  // Para CLASICO asociado a Torneo Administrativo: activar la primera categoría por defecto
  useEffect(() => {
    if (tournament?.tipo === 'CLASICO' && tournament.scoringConfig != null && tournament.categories && tournament.categories.length > 0) {
      const sorted = [...tournament.categories].sort((a, b) => a.handicapMin - b.handicapMin);
      if (sorted[0]?.id) {
        setActiveTab(sorted[0].id.toString());
      }
    }
  }, [tournament?.tipo, tournament?.scoringConfig, tournament?.categories]);

  const loadData = async (options?: { silent?: boolean }) => {
    if (!id) return;
    try {
      if (!options?.silent) setLoading(true);
      const tournamentData = await tournamentService.getById(parseInt(id));
      setTournament(tournamentData);

      const isClasic = tournamentData.tipo === 'CLASICO' && tournamentData.scoringConfig != null;
      const isFrutales = tournamentData.tipo === 'FRUTALES' && tournamentData.scoringConfig != null;
      const promises: [Promise<LeaderboardEntry[]>, Promise<TournamentScore[]>?] = [
        leaderboardService.getLeaderboard(parseInt(id)),
        isClasic ? leaderboardService.getClasicScores(parseInt(id))
          : isFrutales ? leaderboardService.getFrutalesScores(parseInt(id))
          : undefined,
      ];
      const [leaderboardData, scoresData] = await Promise.all(promises);
      setLeaderboard(leaderboardData);
      setTournamentScores(scoresData ?? []);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'No se pudo cargar la tabla');
    } finally {
      if (!options?.silent) setLoading(false);
    }
  };

  const handleCalculateScores = async (recalculateHandicap: boolean) => {
    if (!id || !tournament) return;
    try {
      setCalculating(true);
      const isClasic = tournament.tipo === 'CLASICO' && tournament.scoringConfig != null;
      // Primero se calcula (y, si corresponde, se actualiza el HCP Course) y recién después se lee el ranking
      const scoresData = isClasic
        ? await leaderboardService.calculateClasicScores(parseInt(id), recalculateHandicap)
        : await leaderboardService.calculateFrutalesScores(parseInt(id), recalculateHandicap);
      const leaderboardData = await leaderboardService.getLeaderboard(parseInt(id));
      setLeaderboard(leaderboardData);
      setTournamentScores(scoresData);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al calcular puntos');
    } finally {
      setCalculating(false);
    }
  };

  const handleExportInscriptions = async () => {
    if (!id) return;
    try {
      setExportingInscriptions(true);
      const result = await tournamentAdminService.exportTournamentInscriptions(parseInt(id));
      setExportResult(result);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al exportar inscriptos');
    } finally {
      setExportingInscriptions(false);
    }
  };

  const handleExcelExportInscriptions = async () => {
    if (!id || !tournament) return;
    try {
      setExportingExcelInscriptions(true);
      await excelExportService.exportTournamentInscriptions(parseInt(id), tournament.nombre);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al descargar Excel de inscriptos');
    } finally {
      setExportingExcelInscriptions(false);
    }
  };

  const handleExcelExportResults = async () => {
    if (!id || !tournament) return;
    try {
      setExportingExcelResults(true);
      await excelExportService.exportTournamentResults(parseInt(id), tournament.nombre);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al descargar Excel de resultados');
    } finally {
      setExportingExcelResults(false);
    }
  };

  const openFinalizeConfirm = () => {
    if (!tournament || !id) return;
    setConfirmDialog({ kind: 'finalize' });
  };

  const openPauseConfirm = () => {
    if (!tournament || !id) return;
    setConfirmDialog({ kind: 'pause' });
  };

  const openReopenConfirm = () => {
    if (!tournament || !id) return;
    setConfirmDialog({ kind: 'reopen' });
  };

  const executeConfirmDialog = async () => {
    if (!confirmDialog || !id) return;
    try {
      setConfirmActionLoading(true);
      if (confirmDialog.kind === 'finalize') {
        await tournamentService.finalize(parseInt(id, 10));
        await loadData({ silent: true });
        navigate(`/tournaments/${id}/leaderboard?final=true`, { replace: true });
      } else if (confirmDialog.kind === 'pause') {
        await tournamentService.pause(parseInt(id, 10));
        await loadData({ silent: true });
      } else if (confirmDialog.kind === 'reopen') {
        await tournamentService.reopen(parseInt(id, 10));
        await loadData({ silent: true });
        navigate(`/tournaments/${id}/leaderboard`, { replace: true });
      } else if (confirmDialog.kind === 'removeInscription') {
        await inscriptionService.removeInscription(confirmDialog.entry.inscriptionId);
        await loadData();
        setError('');
      } else if (confirmDialog.kind === 'disqualify') {
        if (confirmDialog.entry.scorecardId) {
          await scorecardService.disqualifyScorecard(confirmDialog.entry.scorecardId);
        }
        await loadData();
        setError('');
      } else if (confirmDialog.kind === 'undoDisqualify') {
        if (confirmDialog.entry.scorecardId) {
          await scorecardService.undoDisqualifyScorecard(confirmDialog.entry.scorecardId);
        }
        await loadData();
        setError('');
      } else if (confirmDialog.kind === 'cancelScorecard') {
        if (confirmDialog.entry.scorecardId) {
          await scorecardService.adminCancelScorecard(confirmDialog.entry.scorecardId);
        }
        await loadData();
        setError('');
      } else if (confirmDialog.kind === 'undoCancelScorecard') {
        if (confirmDialog.entry.scorecardId) {
          await scorecardService.undoCancelScorecard(confirmDialog.entry.scorecardId);
        }
        await loadData();
        setError('');
      }
      setConfirmDialog(null);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (confirmDialog.kind === 'finalize'
          ? 'Error al finalizar el torneo'
          : confirmDialog.kind === 'reopen'
            ? 'Error al habilitar el torneo'
            : confirmDialog.kind === 'pause'
              ? 'Error al pausar el torneo'
              : confirmDialog.kind === 'removeInscription'
              ? 'Error dando de baja al jugador'
              : confirmDialog.kind === 'disqualify'
                ? 'Error al descalificar'
                : confirmDialog.kind === 'undoDisqualify'
                  ? 'Error al quitar la descalificación'
                  : confirmDialog.kind === 'cancelScorecard'
                    ? 'Error al cancelar la tarjeta'
                    : 'Error al habilitar la tarjeta');
      setError(msg);
    } finally {
      setConfirmActionLoading(false);
    }
  };

  /** Para FRUTALES y tab General de CLASICO Scratch: mapa playerId → score global */
  const globalScoreMap = useMemo(() => {
    const map = new Map<number, TournamentScore>();
    // Para FRUTALES usamos todos los scores (GLOBAL). Para CLASICO se filtrará por tab.
    tournamentScores
      .filter(ts => ts.scoreType === 'GLOBAL' || ts.scoreType == null)
      .forEach(ts => map.set(ts.playerId, ts));
    return map;
  }, [tournamentScores]);

  /** Mapa de scores por categoría: categoryId → (playerId → score) */
  const categoryScoreMap = useMemo(() => {
    const map = new Map<number, Map<number, TournamentScore>>();
    tournamentScores
      .filter(ts => ts.scoreType === 'CATEGORY' && ts.categoryId != null)
      .forEach(ts => {
        const catId = ts.categoryId!;
        if (!map.has(catId)) map.set(catId, new Map());
        map.get(catId)!.set(ts.playerId, ts);
      });
    return map;
  }, [tournamentScores]);

  /** Mapa de scores Scratch: playerId → score */
  const scratchScoreMap = useMemo(() => {
    const map = new Map<number, TournamentScore>();
    tournamentScores
      .filter(ts => ts.scoreType === 'SCRATCH')
      .forEach(ts => map.set(ts.playerId, ts));
    return map;
  }, [tournamentScores]);

  /** Mapa activo según el tab seleccionado */
  const activeScoreMap = useMemo((): Map<number, TournamentScore> => {
    if (tournament?.tipo === 'CLASICO' && tournament?.scoringConfig != null) {
      if (activeTab === 'scratch') return scratchScoreMap;
      const catId = parseInt(activeTab);
      if (!isNaN(catId)) return categoryScoreMap.get(catId) ?? new Map();
      return new Map();
    }
    // FRUTALES o CLASICO sin admin: siempre scores globales
    return globalScoreMap;
  }, [tournament?.tipo, tournament?.scoringConfig, activeTab, globalScoreMap, categoryScoreMap, scratchScoreMap]);

  const daPlayerIds = useMemo(() => {
    if (!tournament?.scoringConfig || tournamentScores.length === 0) return new Set<number>();
    const scoresForTab = Array.from(activeScoreMap.values());
    const byNeto = new Map<string, number[]>();
    for (const entry of scoresForTab) {
      if (entry.status !== 'DELIVERED' || entry.scoreNeto == null || entry.position == null || entry.position > 6) continue;
      const key = entry.scoreNeto.toString();
      const ids = byNeto.get(key) || [];
      ids.push(entry.playerId);
      byNeto.set(key, ids);
    }
    const result = new Set<number>();
    for (const ids of byNeto.values()) {
      if (ids.length > 1) ids.forEach(pid => result.add(pid));
    }
    return result;
  }, [tournamentScores, activeScoreMap, tournament?.scoringConfig]);

  // Build tabs based on tournament categories
  const tabs = useMemo((): Tab[] => {
    if (!tournament || !tournament.categories) return [];
    if (tournament.categories.length === 0) return [];

    // Solo se comporta como CLASICO con admin (sin tab General) si tiene scoringConfig
    const isClasic = tournament.tipo === 'CLASICO' && tournament.scoringConfig != null;
    const tabsList: Tab[] = [];

    if (!isClasic) {
      // FRUTALES u otro tipo: tab General primero
      tabsList.push({ id: 'general', label: 'General', count: leaderboard.length });
    }

    // Categorías ordenadas por HCP mínimo
    const sortedCategories = [...tournament.categories].sort((a, b) => a.handicapMin - b.handicapMin);
    sortedCategories.forEach(category => {
      if (!category.id) return;
      const count = isClasic
        ? (categoryScoreMap.get(category.id)?.size ?? leaderboard.filter(e => e.categoryId === category.id).length)
        : leaderboard.filter(entry => entry.categoryId === category.id).length;
      tabsList.push({
        id: category.id.toString(),
        label: `${category.nombre} (${category.handicapMin}-${category.handicapMax})`,
        count,
      });
    });

    // Scratch tab: para CLASICO mostrar total de inscriptos (con o sin scores calculados)
    const scratchCount = isClasic
      ? leaderboard.length
      : leaderboard.filter(e => e.status === 'DELIVERED').length;
    tabsList.push({ id: 'scratch', label: 'Scratch', count: scratchCount });

    return tabsList;
  }, [tournament, leaderboard, categoryScoreMap, scratchScoreMap]);

  // Filter leaderboard based on active tab and recalculate positions per category
  const filteredByCategory = useMemo(() => {
    const isClasic = tournament?.tipo === 'CLASICO' && tournament?.scoringConfig != null;
    // Cuando el torneo calcula puntos (tiene scoringConfig), se usa posición secuencial clásica
    const hasScoring = tournament?.scoringConfig != null;

    if (activeTab === 'scratch') {
      if (isClasic) {
        if (scratchScoreMap.size > 0) {
          // CLASICO con scores calculados: ordenar por posición scratch
          const playersWithScores = leaderboard
            .filter(e => scratchScoreMap.has(e.playerId))
            .sort((a, b) => {
              const posA = scratchScoreMap.get(a.playerId)?.position ?? 9999;
              const posB = scratchScoreMap.get(b.playerId)?.position ?? 9999;
              return posA - posB;
            });
          return playersWithScores.map((e, i) => ({
            ...e,
            position: hasScoring
              ? i + 1
              : standardRank(playersWithScores, i, x => scratchScoreMap.get(x.playerId)?.scoreGross ?? 9999),
          }));
        }
        // CLASICO sin scores calculados: mostrar todos los inscriptos, entregados primero ordenados por gross
        const delivered = leaderboard
          .filter(e => e.status === 'DELIVERED')
          .sort((a, b) => (a.scoreGross ?? 0) - (b.scoreGross ?? 0));
        const others = leaderboard.filter(e => e.status !== 'DELIVERED');
        return [
          ...delivered.map((e, i) => ({
            ...e,
            position: hasScoring ? i + 1 : standardRank(delivered, i, x => x.scoreGross ?? 9999),
          })),
          ...others,
        ];
      }
      // FRUTALES: solo entregados, ordenados por Gross
      const delivered = leaderboard
        .filter(entry => entry.status === 'DELIVERED')
        .sort((a, b) => (a.scoreGross ?? 0) - (b.scoreGross ?? 0));
      return delivered.map((entry, i) => ({
        ...entry,
        position: hasScoring ? i + 1 : standardRank(delivered, i, x => x.scoreGross ?? 9999),
      }));
    }

    let filtered: LeaderboardEntry[] = [];
    if (activeTab === 'general') {
      filtered = [...leaderboard];
    } else {
      const categoryId = parseInt(activeTab);
      filtered = leaderboard.filter(entry => entry.categoryId === categoryId);
    }

    const withDeliveredScores = filtered.filter(entry => entry.status === 'DELIVERED');
    const withoutDeliveredScores = filtered.filter(entry => entry.status !== 'DELIVERED');

    // Si hay scores calculados para este tab, ordenar por posición
    if (activeScoreMap.size > 0) {
      withDeliveredScores.sort((a, b) => {
        const posA = activeScoreMap.get(a.playerId)?.position ?? 9999;
        const posB = activeScoreMap.get(b.playerId)?.position ?? 9999;
        return posA - posB;
      });
    }

    const withDeliveredAndPositions = withDeliveredScores.map((entry, index) => ({
      ...entry,
      position: hasScoring
        ? index + 1
        : standardRank(
            withDeliveredScores,
            index,
            x => activeScoreMap.size > 0 ? (activeScoreMap.get(x.playerId)?.scoreNeto ?? 9999) : (x.scoreNeto ?? 9999)
          ),
    }));

    return [...withDeliveredAndPositions, ...withoutDeliveredScores];
  }, [leaderboard, activeTab, activeScoreMap, scratchScoreMap, tournament?.tipo]);

  const handleEditScorecard = async (scorecardId: number) => {
    try {
      const scorecard = await scorecardService.getById(scorecardId);
      setScorecardError('');
      setMarkAsDelivered(scorecard.status === 'DELIVERED');
      setEditingScorecard(scorecard);
      setEditingScorecardId(scorecardId);
    } catch (err) {
      console.error('Error loading scorecard:', err);
      setError('No se pudo cargar la tarjeta');
    }
  };

  const handleCloseModal = () => {
    setEditingScorecardId(null);
    setEditingScorecard(null);
  };

  const handleScoreChange = (holeScoreId: number, value: string) => {
    if (!editingScorecard) return;
    const parsed = value === '' ? undefined : parseInt(value, 10);
    const newScore = parsed === undefined || Number.isNaN(parsed) ? undefined : parsed;

    setEditingScorecard({
      ...editingScorecard,
      holeScores: editingScorecard.holeScores.map((hs) =>
        hs.id === holeScoreId ? { ...hs, golpesPropio: newScore } : hs
      ),
    });
  };

  const handleSaveScorecard = async () => {
    if (!editingScorecard) return;

    try {
      setSavingScorecard(true);
      setScorecardError('');
      
      const holeScores = editingScorecard.holeScores.map(hs => ({
        holeId: hs.holeId,
        golpesPropio: hs.golpesPropio || undefined,
        golpesMarcador: hs.golpesMarcador || undefined
      }));

      await scorecardService.updateScorecard(editingScorecard.id, {
        holeScores
      });

      if (markAsDelivered && editingScorecard.status !== 'DELIVERED') {
        await scorecardService.deliverScorecard(editingScorecard.id);
      }

      await loadData();
      handleCloseModal();
    } catch (err: any) {
      console.error('Error saving scorecard:', err);
      setScorecardError(err.response?.data?.message || 'No se pudieron guardar los cambios');
    } finally {
      setSavingScorecard(false);
    }
  };

  const handlePaymentChange = (inscriptionId: number, pagado: boolean) => {
    // Encontrar el entry original en el leaderboard para comparar con el valor del servidor
    const originalEntry = leaderboard.find(entry => entry.inscriptionId === inscriptionId);
    const originalPagado = originalEntry?.pagado || false;
    
    setPaymentChanges((prev: Map<number, boolean>) => {
      const newMap = new Map(prev);
      
      // Si el nuevo valor es igual al original del servidor, remover el cambio
      if (pagado === originalPagado) {
        newMap.delete(inscriptionId);
      } else {
        // Si es diferente, agregar/actualizar el cambio
        newMap.set(inscriptionId, pagado);
      }
      
      return newMap;
    });
  };

  const getPaymentStatus = (entry: LeaderboardEntry): boolean => {
    // Si hay un cambio pendiente, usar ese valor
    if (paymentChanges.has(entry.inscriptionId)) {
      return paymentChanges.get(entry.inscriptionId)!;
    }
    // Si no hay cambio, usar el valor actual del servidor
    return entry.pagado || false;
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };
  
  const calculateTotalPaid = (): number => {
    if (!tournament?.valorInscripcion) return 0;
    
    let total = 0;
    leaderboard.forEach((entry: LeaderboardEntry) => {
      const isPaid = getPaymentStatus(entry);
      if (isPaid) {
        total += tournament.valorInscripcion || 0;
      }
    });
    
    return total;
  };

  const handleSavePayments = async () => {
    if (!id || paymentChanges.size === 0) return;

    try {
      setSavingPayments(true);
      
      // Convertir el Map a un array de PaymentUpdate
      const payments = Array.from(paymentChanges.entries()).map(([inscriptionId, pagado]) => ({
        inscriptionId,
        pagado
      }));

      await leaderboardService.updatePayments(parseInt(id), payments);

      // Limpiar los cambios pendientes
      setPaymentChanges(new Map());

      // Recargar datos
      await loadData();
      
      setError('');
    } catch (err: any) {
      console.error('Error saving payments:', err);
      setError(err.response?.data?.message || 'Error al guardar los pagos');
    } finally {
      setSavingPayments(false);
    }
  };

  const handleAssignPrize = async () => {
    if (!tournament || !prizeConfirmation) return;
    try {
      setAssigningPrize(true);
      await tournamentService.assignPrizeWinner(
        tournament.id,
        prizeConfirmation.prizeType,
        prizeConfirmation.row.inscriptionId
      );
      setPrizeConfirmation(null);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al asignar ganador');
      setPrizeConfirmation(null);
    } finally {
      setAssigningPrize(false);
    }
  };

  const handleRemoveInscription = (entry: LeaderboardEntry) => {
    setConfirmDialog({ kind: 'removeInscription', entry });
  };

  const copyResultsMessage = () => {
    if (!tournament) return;
    const message = buildResultsShareMessage(tournament);
    navigator.clipboard.writeText(message);
    setResultsMessageModal(message);
  };

  // Apply search filter to the category-filtered leaderboard
  const filteredLeaderboard = searchQuery
    ? filteredByCategory.filter((entry: LeaderboardEntry) =>
        `${entry.playerName} ${entry.matricula} ${entry.clubOrigen || ''}`.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : filteredByCategory;

  const deliveredCount = filteredByCategory.filter((entry) => entry.status === 'DELIVERED').length;
  const canInscribe = tournament?.estado === 'PENDING' || tournament?.estado === 'IN_PROGRESS';
  const getTabLabel = (tab: Tab) =>
    tab.count ? `${tab.label}, ${tab.count} ${tab.count === 1 ? 'jugador' : 'jugadores'}` : tab.label;

  // hasScoringConfig: tiene config de puntos (muestra el botón "Calcular Puntos")
  const hasScoringConfig = tournament?.scoringConfig != null;
  // hasScoringData: ya hay scores calculados (muestra las columnas de puntos)
  const hasScoringData = hasScoringConfig && tournamentScores.length > 0;

  // Scratch de CLASICO: To Par sobre Gross. Resto de tabs: To Par sobre Neto.
  const getToPar = (row: LeaderboardEntry) => {
    const isClasicScratch =
      tournament?.tipo === 'CLASICO' && tournament.scoringConfig != null && activeTab === 'scratch';
    return isClasicScratch ? row.scoreGross - row.totalPar : row.scoreToPar;
  };

  const PRIZE_LABELS: Record<string, string> = {
    LONG_DRIVER: 'Long Driver',
    BEST_DRIVER: 'Best Driver',
    BEST_APPROACH: 'Best Approach',
  };

  const prizeActions: TableAction<LeaderboardEntry>[] = (tournament?.prizes || []).map((prize) => ({
    label: PRIZE_LABELS[prize.prizeType] || prize.prizeType,
    onClick: (row) => {
      setPrizeConfirmation({
        prizeType: prize.prizeType,
        prizeLabel: PRIZE_LABELS[prize.prizeType] || prize.prizeType,
        row,
      });
    },
    variant: 'primary' as const,
    show: (row) => prize.winnerInscriptionId !== row.inscriptionId,
  }));

  const actions: TableAction<LeaderboardEntry>[] = [
    {
      label: 'Editar',
      onClick: (row) => {
        if (row.scorecardId) {
          handleEditScorecard(row.scorecardId);
        }
      },
      variant: 'primary',
      show: (row) => Boolean(row.scorecardId),
    },
    {
      label: 'Dar de baja',
      onClick: (row) => {
        handleRemoveInscription(row);
      },
      variant: 'danger',
    },
    {
      label: (row) => (row.status === 'DISQUALIFIED' ? 'Quitar Descalificación' : 'Descalificar'),
      onClick: (row) => {
        setConfirmDialog(
          row.status === 'DISQUALIFIED'
            ? { kind: 'undoDisqualify', entry: row }
            : { kind: 'disqualify', entry: row }
        );
      },
      variant: 'danger',
      show: (row) => Boolean(row.scorecardId),
    },
    {
      label: (row) => (row.status === 'CANCELLED' ? 'Habilitar Tarjeta' : 'Cancelar Tarjeta'),
      onClick: (row) => {
        setConfirmDialog(
          row.status === 'CANCELLED'
            ? { kind: 'undoCancelScorecard', entry: row }
            : { kind: 'cancelScorecard', entry: row }
        );
      },
      variant: 'danger',
      show: (row) => Boolean(row.scorecardId),
    },
    ...prizeActions,
  ];

  if (loading) return <p className="py-10 text-center font-brand text-lg text-pencil-soft">Cargando tabla...</p>;

  const actionItems: ActionMenuItem[] = [
    ...(tournament
      ? [{
          label: 'Definir Salidas',
          onClick: () => navigate(`/tournaments/${tournament.id}/tee-sheet`),
        }]
      : []),
    ...(tournament && (tournament.estado === 'PENDING' || tournament.estado === 'IN_PROGRESS')
      ? [{ label: 'Inscribir', onClick: () => setShowInscriptionModal(true) }]
      : []),
    ...(tournament
      ? [{ label: 'Imprimir Tarjetas', onClick: () => setShowPrintModal(true) }]
      : []),
    ...(tournament?.estado === 'FINALIZED'
      ? [{ label: 'Link Resultados', onClick: copyResultsMessage }]
      : []),
    ...(tournament?.estado === 'IN_PROGRESS'
      ? [{ label: 'Pausar Torneo', onClick: openPauseConfirm }]
      : []),
    ...(tournament?.estado === 'IN_PROGRESS'
      ? [{ label: 'Finalizar', onClick: openFinalizeConfirm, variant: 'danger' as const }]
      : []),
    ...(hasScoringConfig
      ? [{
          label: exportingInscriptions ? 'Exportando...' : 'Mover Inscriptos a TA',
          onClick: handleExportInscriptions,
          disabled: exportingInscriptions,
        }]
      : []),
    ...(hasScoringConfig
      ? [{
          label: calculating ? 'Calculando...' : 'Calcular Puntos',
          onClick: () => {
            setRecalculateHandicap(false);
            setShowCalculateModal(true);
          },
          disabled: calculating,
        }]
      : []),
    ...(tournament?.estado === 'FINALIZED'
      ? [{ label: 'Habilitar', onClick: openReopenConfirm }]
      : []),
    {
      label: savingPayments
        ? 'Guardando...'
        : `Guardar Pagos${paymentChanges.size > 0 ? ` (${paymentChanges.size})` : ''}`,
      onClick: handleSavePayments,
      disabled: savingPayments || paymentChanges.size === 0,
    },
  ];

  const exportItems: ActionMenuItem[] = [
    {
      label: exportingExcelInscriptions ? 'Descargando...' : 'Inscriptos Excel',
      onClick: handleExcelExportInscriptions,
      disabled: exportingExcelInscriptions,
    },
    {
      label: exportingExcelResults ? 'Descargando...' : 'Resultados Excel',
      onClick: handleExcelExportResults,
      disabled: exportingExcelResults,
    },
  ];

  return (
    <div className="mx-auto font-brand text-pencil">
      <Link
        to="/tournaments"
        className="inline-flex min-h-11 items-center gap-2 rounded-sm text-base font-semibold text-fairway underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        Volver a Torneos
      </Link>

      <header className="mb-6 mt-2 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-balance break-words text-3xl font-extrabold leading-tight">{tournament?.nombre}</h1>
          <p className="mt-1 text-lg leading-snug text-pencil-soft">
            {tournament?.courseName}
            {tournament?.fechaInicio && `, ${formatDateSafe(tournament.fechaInicio)}`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge className={`rounded-sm text-base ${getTournamentStatus(tournament?.estado).className}`}>
              {getTournamentStatus(tournament?.estado).label}
            </Badge>
            {tournament?.doublePoints && (
              <Badge variant="outline" className="rounded-sm border-pencil-soft bg-white text-base">Fecha doble</Badge>
            )}
            {isFinal && (
              <Badge variant="outline" className="rounded-sm border-pencil-soft bg-white text-base">
                Resultados finales
              </Badge>
            )}
          </div>
          <dl className="mt-4 flex flex-col gap-x-8 gap-y-1 text-base sm:flex-row sm:flex-wrap [&_dd]:font-bold [&_div]:flex [&_div]:gap-2 [&_dt]:text-pencil-soft">
            <div><dt>Código</dt><dd>{tournament?.codigo}</dd></div>
            <div><dt>Jugadores</dt><dd>{tournament?.currentInscriptos}</dd></div>
            <div><dt>Total recaudado</dt><dd className="tabular-nums">${formatCurrency(calculateTotalPaid())}</dd></div>
            {(tournament?.prizes || []).map((prize) => (
              <div key={prize.id}>
                <dt>{PRIZE_LABELS[prize.prizeType] || prize.prizeType}</dt>
                <dd>{prize.winnerName || 'Pendiente'}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex shrink-0 gap-3">
          <ActionMenu items={actionItems} appearance="brand" subject="el torneo" />
          <ActionMenu items={exportItems} appearance="brand" label="Exportar" />
        </div>
      </header>

      {tournament && tabs.length > 0 && (
        <>
          <div className="mb-4 md:hidden">
            <Label htmlFor="leaderboard-category" className="mb-2 block text-base font-semibold">Categoría</Label>
            <Select
              id="leaderboard-category"
              className="h-12 border-pencil-soft bg-white text-base font-semibold"
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value)}
            >
              {tabs.map((tab) => (
                <option key={tab.id} value={tab.id}>{getTabLabel(tab)}</option>
              ))}
            </Select>
          </div>
          <div role="group" aria-label="Categoría" className="mb-4 hidden flex-wrap gap-2 md:flex">
            {tabs.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                variant={activeTab === tab.id ? 'default' : 'outline'}
                className={`h-11 border text-base ${activeTab === tab.id ? 'border-primary' : 'border-pencil-soft hover:bg-mist'}`}
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
              >
                {getTabLabel(tab)}
              </Button>
            ))}
          </div>
        </>
      )}

      {leaderboard.length > 0 && (
        <div className="mb-4 md:max-w-lg">
          <Label htmlFor="leaderboard-search" className="mb-2 block text-base font-semibold">
            Buscar por nombre, matrícula o club
          </Label>
          <div className="relative">
            <Input
              id="leaderboard-search"
              type="text"
              inputMode="search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-12 border-pencil-soft bg-white pr-12 text-base"
            />
            {searchQuery && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0.5 top-0.5 size-11 text-pencil-soft [&_svg]:size-5"
                onClick={() => setSearchQuery('')}
                aria-label="Borrar búsqueda"
              >
                <X />
              </Button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-base text-red-800">
          {error}
        </div>
      )}

      {leaderboard.length === 0 ? (
        !error && (
          <div className="rounded-md border border-line bg-white px-4 py-10 sm:px-8">
            <h2 className="text-xl font-bold">Todavía no hay jugadores inscriptos</h2>
            {canInscribe && (
              <>
                <p className="mt-1 text-lg text-pencil-soft">Inscribí al primero para armar la tabla.</p>
                <Button
                  className="mt-5 h-12 w-full px-6 text-base font-bold sm:w-auto"
                  onClick={() => setShowInscriptionModal(true)}
                >
                  Inscribir
                </Button>
              </>
            )}
          </div>
        )
      ) : (
        <>
          <p className="mb-3 text-base text-pencil-soft" aria-live="polite">
            {searchQuery
              ? `Mostrando ${filteredLeaderboard.length} de ${filteredByCategory.length} jugadores.`
              : `Tarjetas entregadas: ${deliveredCount} de ${filteredByCategory.length}.`}
          </p>
          <LeaderboardTable
            entries={filteredLeaderboard}
            actions={actions}
            scores={activeScoreMap}
            tieBreakPlayerIds={daPlayerIds}
            showPoints={hasScoringData}
            showBirdies={hasScoringData && tournament!.scoringConfig!.birdiePoints > 0}
            showEagles={hasScoringData && tournament!.scoringConfig!.eaglePoints > 0}
            showAces={hasScoringData && tournament!.scoringConfig!.acePoints > 0}
            getToPar={getToPar}
            isPaid={getPaymentStatus}
            onPaidChange={handlePaymentChange}
            onOpenScorecard={(row) =>
              setScorecardRequest({
                scorecardId: row.scorecardId,
                playerName: row.playerName,
                handicapIndex: row.handicapIndex,
                handicapCourse: row.handicapCourse,
                tournamentId: tournament?.id,
              })
            }
          />
        </>
      )}

      {/* Los pagos marcados no se guardan solos: la barra queda a la vista hasta guardarlos */}
      {paymentChanges.size > 0 && (
        <div className="sticky bottom-3 z-30 mt-4 flex items-center justify-between gap-3 rounded-md bg-fairway p-3 pl-4 text-white shadow-lg">
          <p className="text-base font-semibold leading-tight" aria-live="polite">
            {paymentChanges.size === 1 ? '1 pago sin guardar' : `${paymentChanges.size} pagos sin guardar`}
          </p>
          <Button
            className="h-12 shrink-0 bg-tee px-5 text-base font-bold text-pencil hover:bg-white"
            onClick={handleSavePayments}
            disabled={savingPayments}
          >
            {savingPayments ? 'Guardando...' : 'Guardar pagos'}
          </Button>
        </div>
      )}

      {/* Export Inscriptions Result Modal */}
      <Modal
        isOpen={exportResult !== null}
        onClose={() => setExportResult(null)}
        title="Exportación completada"
        size="medium"
        footer={
          <Button className="h-12 w-full text-base font-bold" onClick={() => setExportResult(null)}>
            Cerrar
          </Button>
        }
      >
        {exportResult && (
          <div className="space-y-2 text-lg">
            <p>Torneo Administrativo: <strong>{exportResult.tournamentAdminNombre}</strong></p>
            <p>Inscriptos exportados: <strong>{exportResult.importedCount}</strong></p>
            <p>Ya estaban inscriptos: <strong>{exportResult.skippedAlreadyInscribed}</strong></p>
          </div>
        )}
      </Modal>

      <ResultsMessageModal
        message={resultsMessageModal}
        onClose={() => setResultsMessageModal(null)}
      />
      {tournament && (
        <ManualInscriptionModal
          isOpen={showInscriptionModal}
          onClose={() => setShowInscriptionModal(false)}
          tournament={tournament}
          onSuccess={async () => {
            setShowInscriptionModal(false);
            await loadData();
          }}
        />
      )}

      {tournament && (
        <PrintScorecardsModal
          isOpen={showPrintModal}
          onClose={() => setShowPrintModal(false)}
          tournament={tournament}
        />
      )}

      <Modal
        isOpen={showCalculateModal}
        onClose={() => setShowCalculateModal(false)}
        title="Calcular puntos"
        size="medium"
        footer={
          <ModalActions
            onCancel={() => setShowCalculateModal(false)}
            onConfirm={() => {
              setShowCalculateModal(false);
              void handleCalculateScores(recalculateHandicap);
            }}
            confirmLabel="Calcular puntos"
          />
        }
      >
        <p className="mb-4 text-lg leading-snug">
          Se van a recalcular las posiciones y los puntos de este torneo.
        </p>
        <CheckboxField className="items-start" checked={recalculateHandicap} onChange={setRecalculateHandicap}>
          <span>
            <strong>Recalcular HCP Course con el HCP Index actual</strong>
            <span className="mt-1 block leading-snug text-pencil-soft">
              Actualiza el HCP Course de las tarjetas entregadas de este torneo y puede cambiar el neto y las
              posiciones. Usalo solo en torneos por finalizar o recién finalizados. No se puede usar si la llave
              de Playoff ya está confirmada.
            </span>
          </span>
        </CheckboxField>
      </Modal>

      <Modal
        isOpen={confirmDialog !== null}
        onClose={() => {
          if (!confirmActionLoading) setConfirmDialog(null);
        }}
        title={
          confirmDialog?.kind === 'finalize'
            ? 'Finalizar torneo'
            : confirmDialog?.kind === 'reopen'
              ? 'Habilitar torneo'
              : confirmDialog?.kind === 'pause'
                ? 'Pausar torneo'
                : confirmDialog?.kind === 'removeInscription'
                ? 'Dar de baja'
                : confirmDialog?.kind === 'disqualify'
                  ? 'Descalificar tarjeta'
                  : confirmDialog?.kind === 'undoDisqualify'
                    ? 'Quitar descalificación'
                    : confirmDialog?.kind === 'cancelScorecard'
                      ? 'Cancelar tarjeta'
                      : 'Habilitar tarjeta'
        }
        size="medium"
        footer={
          <ModalActions
            onCancel={() => setConfirmDialog(null)}
            // «Cancelar» junto a «Cancelar tarjeta» se presta a confusión
            cancelLabel={confirmDialog?.kind === 'cancelScorecard' ? 'Volver' : 'Cancelar'}
            onConfirm={executeConfirmDialog}
            confirmLabel={
              confirmDialog?.kind === 'finalize'
                ? 'Finalizar torneo'
                : confirmDialog?.kind === 'pause'
                  ? 'Pausar torneo'
                  : confirmDialog?.kind === 'reopen'
                    ? 'Habilitar torneo'
                    : confirmDialog?.kind === 'removeInscription'
                      ? 'Dar de baja'
                      : confirmDialog?.kind === 'disqualify'
                        ? 'Descalificar'
                        : confirmDialog?.kind === 'undoDisqualify'
                          ? 'Quitar descalificación'
                          : confirmDialog?.kind === 'cancelScorecard'
                            ? 'Cancelar tarjeta'
                            : 'Habilitar tarjeta'
            }
            loading={confirmActionLoading}
            destructive={
              confirmDialog?.kind === 'removeInscription' ||
              confirmDialog?.kind === 'disqualify' ||
              confirmDialog?.kind === 'cancelScorecard'
            }
          />
        }
      >
        <p className="text-lg leading-relaxed">
          {confirmDialog?.kind === 'finalize' && tournament && (
            <>
              ¿Finalizar «{tournament.nombre}»? Se cancelarán las tarjetas aún en curso y el torneo
              quedará cerrado.
            </>
          )}
          {confirmDialog?.kind === 'pause' && tournament && (
            <>
              ¿Pausar «{tournament.nombre}»? El torneo pasará a Pendiente.
            </>
          )}
          {confirmDialog?.kind === 'reopen' && tournament && (
            <>
              ¿Habilitar «{tournament.nombre}»? El torneo volverá al estado En curso y se podrán cargar o
              corregir tarjetas.
            </>
          )}
          {confirmDialog?.kind === 'removeInscription' && (
            <>
              ¿Dar de baja a <strong>{confirmDialog.entry.playerName}</strong> de este torneo?
              {confirmDialog.entry.scorecardId ? ' Se eliminará también su tarjeta.' : ''}
            </>
          )}
          {confirmDialog?.kind === 'disqualify' && (
            <>
              ¿Descalificar la tarjeta de <strong>{confirmDialog.entry.playerName}</strong>?
            </>
          )}
          {confirmDialog?.kind === 'undoDisqualify' && (
            <>
              ¿Quitar la descalificación de <strong>{confirmDialog.entry.playerName}</strong>?
            </>
          )}
          {confirmDialog?.kind === 'cancelScorecard' && (
            <>
              ¿Cancelar la tarjeta de <strong>{confirmDialog.entry.playerName}</strong>? No se computarán sus golpes.
            </>
          )}
          {confirmDialog?.kind === 'undoCancelScorecard' && (
            <>
              ¿Habilitar nuevamente la tarjeta de <strong>{confirmDialog.entry.playerName}</strong>?
            </>
          )}
        </p>
      </Modal>

      {prizeConfirmation && (
        <Modal
          isOpen
          onClose={() => {
            if (!assigningPrize) setPrizeConfirmation(null);
          }}
          title="Asignar premio"
          size="medium"
          footer={
            <ModalActions
              onCancel={() => setPrizeConfirmation(null)}
              onConfirm={handleAssignPrize}
              confirmLabel="Asignar premio"
              loading={assigningPrize}
              loadingLabel="Guardando..."
            />
          }
        >
          <p className="text-lg leading-relaxed">
            ¿Asignar el premio <strong>{prizeConfirmation.prizeLabel}</strong> a{' '}
            <strong>{prizeConfirmation.row.playerName}</strong>?
          </p>
        </Modal>
      )}

      {editingScorecardId && editingScorecard && (
        <EditScorecardModal
          scorecard={editingScorecard}
          markAsDelivered={markAsDelivered}
          saving={savingScorecard}
          error={scorecardError}
          onScoreChange={handleScoreChange}
          onMarkAsDeliveredChange={setMarkAsDelivered}
          onSave={handleSaveScorecard}
          onClose={handleCloseModal}
        />
      )}

      <PublicScorecardModal request={scorecardRequest} onClose={() => setScorecardRequest(null)} />
    </div>
  );
};

export default TournamentLeaderboardPage;
