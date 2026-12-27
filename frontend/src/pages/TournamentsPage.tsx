import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { tournamentService } from '../services/tournamentService';
import { courseService } from '../services/courseService';
import { Tournament, Course, TournamentCategory } from '../types';
import { TableAction } from '../components/Table';
import ModalActions from '../components/ModalActions';
import TournamentForm from '../components/TournamentForm';
import TournamentTable from '../components/TournamentTable';
import { Button } from '../components/ui/button';
import Pagination from '../components/Pagination';
import Modal from '../components/Modal';
import ResultsMessageModal from '../components/ResultsMessageModal';
import ManualInscriptionModal from '../components/ManualInscriptionModal';
import { buildResultsShareMessage } from '../utils/resultsMessage';
import { useAuth } from '../hooks/useAuth';
import '../components/Form.css';

const TournamentsPage = () => {
  const navigate = useNavigate();
  const { canDelete } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listReady, setListReady] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const listRequestId = useRef(0);
  const [showModal, setShowModal] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [showCopyLinkModal, setShowCopyLinkModal] = useState(false);
  const [resultsMessageModal, setResultsMessageModal] = useState<string | null>(null);
  const [showStartBlockedModal, setShowStartBlockedModal] = useState(false);
  const [startBlockedMessage, setStartBlockedMessage] = useState('');
  const [showInscriptionModal, setShowInscriptionModal] = useState(false);
  const [showCreatedModal, setShowCreatedModal] = useState(false);
  const [selectedTournamentForLink, setSelectedTournamentForLink] = useState<Tournament | null>(null);
  const [selectedTournamentForInscription, setSelectedTournamentForInscription] = useState<Tournament | null>(null);
  const [createdTournament, setCreatedTournament] = useState<Tournament | null>(null);
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [tournamentConfirm, setTournamentConfirm] = useState<
    null | { type: 'finalize' | 'reopen' | 'pause' | 'delete'; tournament: Tournament }
  >(null);
  const [tournamentConfirmLoading, setTournamentConfirmLoading] = useState(false);
  const [formData, setFormData] = useState<any>({
    nombre: '',
    tipo: 'CLASICO',
    modalidad: 'MEDAL_PLAY',
    courseId: '',
    cantidadHoyosJuego: '',
    teeMasculinoId: '',
    teeFemeninoId: '',
    fechaInicio: '',
    fechaFin: '',
    horarioInicio: '00:00',
    horarioCierre: '',
    limiteInscriptos: '',
    valorInscripcion: '',
    doublePoints: false,
    controlCruzado: false,
    prizes: [] as string[],
    categories: [{ nombre: 'General', handicapMin: 0, handicapMax: 54, sexoCategoria: 'X' }],
  });

  // Función para formatear número a formato argentino/europeo (punto miles, coma decimales)
  const formatCurrency = (value: string | number): string => {
    if (!value && value !== 0) return '';
    
    // Si ya es un número, convertirlo directamente
    let num: number;
    if (typeof value === 'number') {
      num = value;
    } else {
      // Si es string, parsearlo (viene del backend en formato estándar: 10500.15)
      num = parseFloat(String(value));
    }
    
    if (isNaN(num)) return '';
    
    // Formatear con separador de miles (punto) y decimales (coma)
    return num.toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  // Función para parsear formato argentino/europeo a número
  const parseCurrency = (formatted: string): number | null => {
    if (!formatted) return null;
    
    // Remover puntos (separador de miles) y reemplazar coma por punto (separador decimal)
    const cleaned = formatted.replace(/\./g, '').replace(/,/g, '.');
    const num = parseFloat(cleaned);
    
    return isNaN(num) ? null : num;
  };

  useEffect(() => {
    const loadCourses = async () => {
      try {
        const coursesData = await courseService.getAll();
        setCourses(coursesData);
      } catch (err: any) {
        setError(err.response?.data?.message || 'Error al cargar los campos');
      }
    };
    loadCourses();
  }, []);

  const loadTournaments = useCallback(async () => {
    const requestId = ++listRequestId.current;
    try {
      setLoading(true);
      const data = await tournamentService.getPage(page, pageSize);
      if (requestId !== listRequestId.current) return;
      if (data.totalPages === 0 && page !== 0) {
        setPage(0);
        return;
      }
      if (data.totalPages > 0 && page > data.totalPages - 1) {
        setPage(data.totalPages - 1);
        return;
      }
      setTournaments(data.content);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
      setError('');
    } catch (err: any) {
      if (requestId !== listRequestId.current) return;
      setError(err.response?.data?.message || 'Error al cargar los torneos');
    } finally {
      if (requestId === listRequestId.current) {
        setLoading(false);
        setListReady(true);
      }
    }
  }, [page, pageSize]);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments]);

  const handleCreate = () => {
    setFormError('');
    setEditingTournament(null);
    setFormData({
      nombre: '',
      tipo: 'CLASICO',
      modalidad: 'MEDAL_PLAY',
      courseId: courses.length > 0 ? courses[0].id : '',
      cantidadHoyosJuego: '',
      teeMasculinoId: '',
      teeFemeninoId: '',
      fechaInicio: '',
      fechaFin: '',
      horarioInicio: '00:00',
      horarioCierre: '',
      limiteInscriptos: '',
      valorInscripcion: '',
      doublePoints: false,
      controlCruzado: false,
      prizes: [] as string[],
      categories: [{ nombre: 'General', handicapMin: 0, handicapMax: 54, sexoCategoria: 'X' }],
    });
    setShowModal(true);
  };

  const handleEdit = (tournament: Tournament) => {
    setFormError('');
    setEditingTournament(tournament);
    setFormData({
      nombre: tournament.nombre,
      tipo: tournament.tipo,
      modalidad: tournament.modalidad,
      courseId: tournament.courseId,
      cantidadHoyosJuego: tournament.cantidadHoyosJuego || '',
      teeMasculinoId: tournament.teeMasculinoId || '',
      teeFemeninoId: tournament.teeFemeninoId || '',
      fechaInicio: tournament.fechaInicio,
      fechaFin: tournament.fechaFin || '',
      horarioInicio: tournament.horarioInicio || '00:00',
      horarioCierre: tournament.horarioCierre || '',
      limiteInscriptos: tournament.limiteInscriptos || '',
      valorInscripcion: tournament.valorInscripcion ? formatCurrency(tournament.valorInscripcion) : '',
      doublePoints: tournament.doublePoints || false,
      controlCruzado: tournament.controlCruzado || false,
      prizes: (tournament.prizes || []).map((p) => p.prizeType),
      categories: tournament.categories.map((category) => ({
        ...category,
        sexoCategoria: category.sexoCategoria || 'X',
      })),
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formData.horarioInicio) {
      setFormError('El horario de inicio es obligatorio.');
      return;
    }
    if (formData.horarioCierre && formData.horarioInicio >= formData.horarioCierre) {
      setFormError('El horario de inicio debe ser anterior al horario de cierre.');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...formData,
        courseId: parseInt(formData.courseId),
        cantidadHoyosJuego: formData.cantidadHoyosJuego ? parseInt(formData.cantidadHoyosJuego) : null,
        teeMasculinoId: formData.teeMasculinoId ? parseInt(formData.teeMasculinoId) : null,
        teeFemeninoId: formData.teeFemeninoId ? parseInt(formData.teeFemeninoId) : null,
        limiteInscriptos: formData.limiteInscriptos ? parseInt(formData.limiteInscriptos) : null,
        horarioInicio: formData.horarioInicio,
        horarioCierre: formData.horarioCierre || null,
        valorInscripcion: parseCurrency(formData.valorInscripcion),
        doublePoints: formData.tipo === 'FRUTALES' ? (formData.doublePoints || false) : false,
        controlCruzado: formData.controlCruzado || false,
        categories: formData.tipo === 'FRUTALES'
          ? []
          : formData.categories.map((category: TournamentCategory) => ({
              ...category,
              sexoCategoria: category.sexoCategoria || 'X',
            })),
      };

      if (editingTournament) {
        await tournamentService.update(editingTournament.id, payload);
        setShowModal(false);
        loadTournaments();
      } else {
        const created = await tournamentService.create(payload);
        setCreatedTournament(created);
        setShowModal(false);
        setShowCreatedModal(true);
        if (page === 0) {
          loadTournaments();
        } else {
          setPage(0);
        }
      }
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'No se pudo guardar el torneo');
    } finally {
      setSaving(false);
    }
  };

  const handleInscribePlayers = (tournament: Tournament) => {
    setSelectedTournamentForInscription(tournament);
    setShowInscriptionModal(true);
  };

  const getInscriptionLink = (codigo: string) => {
    return `${window.location.origin}/inscribe/${codigo}`;
  };

  const getInscriptionShareText = (tournament: Pick<Tournament, 'codigo' | 'nombre'>) => {
    return `Inscripción Torneo ${tournament.nombre}\n${getInscriptionLink(tournament.codigo)}`;
  };

  const requestFinalizeTournament = (tournament: Tournament) => {
    setTournamentConfirm({ type: 'finalize', tournament });
  };

  const requestReopenTournament = (tournament: Tournament) => {
    setTournamentConfirm({ type: 'reopen', tournament });
  };

  const requestPauseTournament = (tournament: Tournament) => {
    setTournamentConfirm({ type: 'pause', tournament });
  };

  const requestDeleteTournament = (tournament: Tournament) => {
    setTournamentConfirm({ type: 'delete', tournament });
  };

  const executeTournamentConfirm = async () => {
    if (!tournamentConfirm) return;
    try {
      setTournamentConfirmLoading(true);
      const t = tournamentConfirm.tournament;
      if (tournamentConfirm.type === 'finalize') {
        await tournamentService.finalize(t.id);
        await loadTournaments();
        if (t.tipo === 'FRUTALES') {
          navigate(`/tournaments/${t.id}/frutales-leaderboard?final=true`);
        } else {
          navigate(`/tournaments/${t.id}/leaderboard?final=true`);
        }
      } else if (tournamentConfirm.type === 'reopen') {
        await tournamentService.reopen(t.id);
        await loadTournaments();
      } else if (tournamentConfirm.type === 'pause') {
        await tournamentService.pause(t.id);
        await loadTournaments();
      } else {
        await tournamentService.delete(t.id);
        await loadTournaments();
      }
      setTournamentConfirm(null);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al procesar la acción');
    } finally {
      setTournamentConfirmLoading(false);
    }
  };

  const handleStartTournament = async (tournament: Tournament) => {
    try {
      await tournamentService.start(tournament.id);
      setSelectedTournamentForLink(tournament);
      setShowLinkModal(true);
      loadTournaments();
    } catch (err: any) {
      const message = err.response?.data?.message || 'No se pudo iniciar el torneo';
      if (message.startsWith('Imposible iniciar el torneo')) {
        setStartBlockedMessage(message);
        setShowStartBlockedModal(true);
      } else {
        setError(message);
      }
    }
  };

  const handleViewLeaderboard = (tournament: Tournament) => {
    if (tournament.tipo === 'FRUTALES') {
      navigate(`/tournaments/${tournament.id}/frutales-leaderboard`);
    } else {
      navigate(`/tournaments/${tournament.id}/leaderboard`);
    }
  };

  const copyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    setShowCopyLinkModal(true);
  };

  const copyResultsMessage = (tournament: Tournament) => {
    const message = buildResultsShareMessage(tournament);
    navigator.clipboard.writeText(message);
    setResultsMessageModal(message);
  };

  const getPlayLink = (codigo: string) => {
    return `${window.location.origin}/play/${codigo}`;
  };

  const getPlayShareText = (tournament: Pick<Tournament, 'codigo' | 'nombre'>) => {
    return `Tarjetas Torneo ${tournament.nombre}\n${getPlayLink(tournament.codigo)}`;
  };

  const tournamentActions: TableAction<Tournament>[] = [
    {
      label: 'Inscribir',
      onClick: handleInscribePlayers,
      variant: 'secondary',
      show: (tournament) => tournament.estado === 'PENDING' || tournament.estado === 'IN_PROGRESS',
    },
    {
      label: 'Link Inscripción',
      onClick: (tournament) => copyLink(getInscriptionShareText(tournament)),
      variant: 'secondary',
      show: (tournament) => tournament.estado === 'PENDING' || tournament.estado === 'IN_PROGRESS',
    },
    {
      label: 'Definir Salidas',
      onClick: (tournament) => navigate(`/tournaments/${tournament.id}/tee-sheet`),
      variant: 'secondary',
    },
    {
      label: 'Iniciar Torneo',
      onClick: handleStartTournament,
      variant: 'primary',
      show: (tournament) => tournament.estado === 'PENDING',
    },
    {
      label: 'Link Tarjetas',
      onClick: (tournament) => copyLink(getPlayShareText(tournament)),
      variant: 'secondary',
      show: (tournament) => tournament.estado === 'IN_PROGRESS',
    },
    {
      label: 'Link Resultados',
      onClick: (tournament) => copyResultsMessage(tournament),
      variant: 'secondary',
      show: (tournament) => tournament.estado === 'FINALIZED',
    },
    {
      label: 'Tabla de Líderes',
      onClick: handleViewLeaderboard,
      variant: 'primary',
    },
    {
      label: 'Editar',
      onClick: handleEdit,
      variant: 'default',
    },
    {
      label: 'Pausar Torneo',
      onClick: requestPauseTournament,
      variant: 'default',
      show: (tournament) => tournament.estado === 'IN_PROGRESS',
    },
    {
      label: 'Finalizar',
      onClick: requestFinalizeTournament,
      variant: 'danger',
      show: (tournament) => tournament.estado === 'IN_PROGRESS',
    },
    {
      label: 'Habilitar',
      onClick: requestReopenTournament,
      variant: 'primary',
      show: (tournament) => tournament.estado === 'FINALIZED',
    },
    {
      label: 'Eliminar',
      onClick: requestDeleteTournament,
      variant: 'danger',
      show: () => canDelete,
    },
  ];

  if (!listReady) return <p className="py-10 text-center font-brand text-lg text-pencil-soft">Cargando torneos...</p>;

  return (
    <div className="font-brand text-pencil">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-3xl font-extrabold leading-tight">Torneos</h1>
        <Button onClick={handleCreate} className="h-12 px-6 text-base font-bold">
          Crear torneo
        </Button>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-base text-red-800">
          {error}
        </div>
      )}

      <div className={loading ? 'tournaments-table-loading' : undefined}>
        <TournamentTable
          tournaments={tournaments}
          actions={tournamentActions}
          emptyMessage="Todavía no hay torneos. Creá el primero para empezar."
          showType
        />
      </div>

      <Pagination
        page={page}
        pageSize={pageSize}
        totalPages={totalPages}
        totalElements={totalElements}
        disabled={loading}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(0);
        }}
      />

      <Modal
        isOpen={tournamentConfirm !== null}
        onClose={() => {
          if (!tournamentConfirmLoading) setTournamentConfirm(null);
        }}
        title={
          tournamentConfirm?.type === 'finalize'
            ? 'Finalizar torneo'
            : tournamentConfirm?.type === 'reopen'
              ? 'Habilitar torneo'
              : tournamentConfirm?.type === 'pause'
                ? 'Pausar torneo'
                : 'Eliminar torneo'
        }
        size="medium"
        footer={
          <ModalActions
            onCancel={() => setTournamentConfirm(null)}
            onConfirm={executeTournamentConfirm}
            confirmLabel={
              tournamentConfirm?.type === 'finalize'
                ? 'Finalizar torneo'
                : tournamentConfirm?.type === 'reopen'
                  ? 'Habilitar torneo'
                  : tournamentConfirm?.type === 'pause'
                    ? 'Pausar torneo'
                    : 'Eliminar torneo'
            }
            loading={tournamentConfirmLoading}
            destructive={tournamentConfirm?.type === 'delete'}
          />
        }
      >
        <p className="text-lg leading-relaxed">
          {tournamentConfirm?.type === 'finalize' && (
            <>
              ¿Finalizar «{tournamentConfirm.tournament.nombre}»? Se cerrará el torneo y se mostrarán los
              resultados finales; las tarjetas aún en curso se cancelarán.
            </>
          )}
          {tournamentConfirm?.type === 'reopen' && (
            <>
              ¿Habilitar «{tournamentConfirm.tournament.nombre}»? El torneo volverá al estado En curso y se
              podrán cargar o corregir tarjetas.
            </>
          )}
          {tournamentConfirm?.type === 'pause' && (
            <>
              ¿Pausar «{tournamentConfirm.tournament.nombre}»? El torneo pasará a Pendiente.
            </>
          )}
          {tournamentConfirm?.type === 'delete' && (
            <>
              ¿Eliminar definitivamente «{tournamentConfirm.tournament.nombre}»? Esta acción no se puede
              deshacer.
            </>
          )}
        </p>
      </Modal>

      <ResultsMessageModal
        message={resultsMessageModal}
        onClose={() => setResultsMessageModal(null)}
      />

      <Modal
        isOpen={showStartBlockedModal}
        onClose={() => setShowStartBlockedModal(false)}
        title="No es posible iniciar el torneo"
        size="medium"
        footer={
          <Button className="h-12 w-full text-base font-bold" onClick={() => setShowStartBlockedModal(false)}>
            Entendido
          </Button>
        }
      >
        <p className="text-lg leading-relaxed">{startBlockedMessage}</p>
      </Modal>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingTournament ? 'Editar torneo' : 'Crear torneo'}
        size="large"
        footer={
          <>
            {formError && (
              <p role="alert" className="mb-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-base text-red-800">
                {formError}
              </p>
            )}
            <ModalActions
              onCancel={() => setShowModal(false)}
              form="tournament-form"
              confirmLabel={editingTournament ? 'Guardar cambios' : 'Crear torneo'}
              loading={saving}
              loadingLabel="Guardando..."
            />
          </>
        }
      >
        <TournamentForm
          id="tournament-form"
          formData={formData}
          courses={courses}
          onChange={setFormData}
          onSubmit={handleSubmit}
        />
      </Modal>

      {createdTournament && (
        <Modal
          isOpen={showCreatedModal}
          onClose={() => {
            setShowCreatedModal(false);
            setCreatedTournament(null);
          }}
          title="Torneo creado"
          size="medium"
          footer={
            <Button
              className="h-12 w-full text-base font-bold"
              onClick={() => copyLink(getInscriptionShareText(createdTournament))}
            >
              Copiar link de inscripción
            </Button>
          }
        >
          <h3 className="break-words text-2xl font-extrabold leading-tight">{createdTournament.nombre}</h3>
          <p className="mt-2 text-lg">
            Código: <strong>{createdTournament.codigo}</strong>
          </p>
          <p className="mt-5 text-base text-pencil-soft">Compartí este link para que los jugadores se inscriban:</p>
          <p className="mt-2 whitespace-pre-line break-all rounded-md bg-mist p-4 text-base">
            {getInscriptionShareText(createdTournament)}
          </p>
        </Modal>
      )}

      {selectedTournamentForLink && (
        <Modal
          isOpen={showLinkModal}
          onClose={() => {
            setShowLinkModal(false);
            setSelectedTournamentForLink(null);
          }}
          title="Torneo iniciado"
          size="medium"
          footer={
            <Button
              className="h-12 w-full text-base font-bold"
              onClick={() => copyLink(getPlayShareText(selectedTournamentForLink))}
            >
              Copiar link de tarjetas
            </Button>
          }
        >
          <h3 className="break-words text-2xl font-extrabold leading-tight">
            {selectedTournamentForLink.nombre} está en curso
          </h3>
          <p className="mt-4 text-base text-pencil-soft">
            Compartí este link para que los jugadores abran su tarjeta. Van a necesitar su matrícula.
          </p>
          <p className="mt-2 whitespace-pre-line break-all rounded-md bg-mist p-4 text-base">
            {getPlayShareText(selectedTournamentForLink)}
          </p>
        </Modal>
      )}

      {selectedTournamentForInscription && (
        <ManualInscriptionModal
          isOpen={showInscriptionModal}
          onClose={() => {
            setShowInscriptionModal(false);
            setSelectedTournamentForInscription(null);
          }}
          tournament={selectedTournamentForInscription}
          onSuccess={() => {
            loadTournaments();
            setShowInscriptionModal(false);
            setSelectedTournamentForInscription(null);
          }}
        />
      )}

      {/* Va al final para quedar por encima del modal desde el que se copia */}
      <Modal
        isOpen={showCopyLinkModal}
        onClose={() => setShowCopyLinkModal(false)}
        title="Link copiado"
        message="Ya podés pegarlo en un mensaje para los jugadores."
        type="success"
        confirmText="Cerrar"
      />
    </div>
  );
};

export default TournamentsPage;
