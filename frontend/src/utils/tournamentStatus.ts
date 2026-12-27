// El color del estado funciona como las marcas de salida: se reconoce de un vistazo
const STATUS: Record<string, { label: string; className: string }> = {
  IN_PROGRESS: { label: 'En curso', className: 'bg-fairway text-white hover:bg-fairway' },
  PENDING: { label: 'Pendiente', className: 'bg-tee text-pencil hover:bg-tee' },
  FINALIZED: { label: 'Finalizado', className: 'bg-mist text-pencil hover:bg-mist' },
};

export const getTournamentStatus = (estado?: string): { label: string; className: string } =>
  STATUS[estado || 'PENDING'] ?? { label: estado ?? '', className: 'bg-mist text-pencil hover:bg-mist' };
