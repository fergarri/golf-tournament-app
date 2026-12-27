import { useEffect, ReactNode } from 'react';
import { X, CheckCircle2, XCircle, AlertTriangle, Info, HelpCircle } from 'lucide-react';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
  title: string;
  message?: string;
  type?: 'info' | 'success' | 'warning' | 'error' | 'confirm';
  confirmText?: string;
  cancelText?: string;
  size?: 'small' | 'medium' | 'large';
  children?: ReactNode;
  footer?: ReactNode;
}

const sizeClasses = {
  small: 'max-w-sm',
  medium: 'max-w-lg',
  large: 'max-w-2xl',
};

const typeConfig = {
  success: { icon: CheckCircle2, iconClass: 'text-primary', bgClass: 'bg-mist' },
  error: { icon: XCircle, iconClass: 'text-red-700', bgClass: 'bg-red-50' },
  warning: { icon: AlertTriangle, iconClass: 'text-amber-700', bgClass: 'bg-amber-50' },
  confirm: { icon: HelpCircle, iconClass: 'text-fairway', bgClass: 'bg-mist' },
  info: { icon: Info, iconClass: 'text-fairway', bgClass: 'bg-mist' },
};

const Modal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  type = 'info',
  confirmText = 'OK',
  cancelText = 'Cancelar',
  size = 'small',
  children,
  footer,
}: ModalProps) => {
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : 'unset';
    return () => { document.body.style.overflow = 'unset'; };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm?.();
    onClose();
  };

  const config = typeConfig[type];
  const Icon = config.icon;

  return (
    /* El overlay hace scroll cuando el contenido es más alto que la pantalla */
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className={cn(
            'relative w-full bg-white rounded-md shadow-xl text-pencil flex flex-col',
            sizeClasses[size],
            /* Máximo alto = viewport menos padding, el body hace scroll internamente */
            'max-h-[calc(100dvh-2rem)]'
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {children ? (
            /* Custom content mode — header y footer fijos, body scrollable */
            <>
              <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 flex-shrink-0">
                <h2 className="min-w-0 break-words text-xl font-extrabold leading-snug">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Cerrar"
                  className="-my-2 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-md text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 text-base sm:p-6">{children}</div>
              {footer && (
                <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-slate-200 flex-shrink-0">
                  {footer}
                </div>
              )}
            </>
          ) : (
            /* Alert / Confirm mode */
            <div className="p-6 text-center overflow-y-auto">
              <div className={cn('mx-auto w-14 h-14 rounded-full flex items-center justify-center mb-4', config.bgClass)}>
                <Icon className={cn('h-7 w-7', config.iconClass)} />
              </div>
              <h2 className="mb-2 text-xl font-extrabold leading-snug">{title}</h2>
              {message && <p className="mb-6 whitespace-pre-line text-lg leading-snug text-pencil-soft">{message}</p>}
              <div className="flex flex-wrap justify-center gap-3">
                {type === 'confirm' && (
                  <Button variant="outline" onClick={onClose}>
                    {cancelText}
                  </Button>
                )}
                <Button
                  variant={type === 'error' || type === 'confirm' ? (type === 'error' ? 'destructive' : 'default') : 'default'}
                  onClick={handleConfirm}
                >
                  {confirmText}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Modal;
