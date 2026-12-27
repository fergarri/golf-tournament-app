import { Button } from './ui/button';
import { cn } from '@/lib/utils';

interface ModalActionsProps {
  onCancel: () => void;
  confirmLabel: string;
  cancelLabel?: string;
  /** Sin `onConfirm`, el botón envía el formulario indicado en `form` */
  onConfirm?: () => void;
  form?: string;
  loading?: boolean;
  loadingLabel?: string;
  destructive?: boolean;
}

/** Pie de modal: cancelar queda en segundo plano y la acción principal dice qué hace. */
const ModalActions = ({
  onCancel,
  confirmLabel,
  cancelLabel = 'Cancelar',
  onConfirm,
  form,
  loading = false,
  loadingLabel = 'Procesando...',
  destructive = false,
}: ModalActionsProps) => (
  <div className="flex w-full gap-3 font-brand sm:justify-end">
    <Button
      type="button"
      variant="outline"
      className="h-12 border-pencil-soft px-5 text-base text-pencil hover:bg-mist"
      onClick={onCancel}
      disabled={loading}
    >
      {cancelLabel}
    </Button>
    <Button
      type={form ? 'submit' : 'button'}
      form={form}
      className={cn(
        'h-12 min-w-0 flex-1 whitespace-normal px-5 text-base font-bold leading-tight sm:flex-none',
        destructive && 'bg-red-700 text-white hover:bg-red-800'
      )}
      onClick={onConfirm}
      disabled={loading}
    >
      {loading ? loadingLabel : confirmLabel}
    </Button>
  </div>
);

export default ModalActions;
