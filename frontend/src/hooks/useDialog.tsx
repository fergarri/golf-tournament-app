import { useCallback, useRef, useState } from 'react';
import Modal from '../components/Modal';

interface DialogOptions {
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'confirm';
  confirmText?: string;
}

/**
 * Reemplazo de alert() y confirm() del navegador usando components/Modal.
 * Renderizar `dialog` después de los demás modales para que quede por encima.
 */
export const useDialog = () => {
  const [options, setOptions] = useState<DialogOptions | null>(null);
  const resolver = useRef<((accepted: boolean) => void) | null>(null);

  const open = useCallback((next: DialogOptions) => {
    resolver.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (accepted: boolean) => {
    resolver.current?.(accepted);
    resolver.current = null;
    setOptions(null);
  };

  const askConfirm = useCallback(
    (title: string, message: string, confirmText = 'Aceptar') =>
      open({ title, message, confirmText, type: 'confirm' }),
    [open]
  );

  const showMessage = useCallback(
    async (title: string, message: string, type: 'success' | 'warning' | 'error' = 'success') => {
      await open({ title, message, type });
    },
    [open]
  );

  const dialog = options && (
    <Modal
      isOpen
      {...options}
      onConfirm={() => close(true)}
      onClose={() => close(false)}
    />
  );

  return { askConfirm, showMessage, dialog };
};
