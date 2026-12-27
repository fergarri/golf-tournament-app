import Modal from './Modal';
import ModalActions from './ModalActions';

interface ResultsMessageModalProps {
  message: string | null;
  onClose: () => void;
}

const ResultsMessageModal = ({ message, onClose }: ResultsMessageModalProps) => {
  return (
    <Modal
      isOpen={message != null}
      onClose={onClose}
      title="Mensaje copiado"
      size="medium"
      footer={
        <ModalActions
          onCancel={onClose}
          cancelLabel="Cerrar"
          onConfirm={() => {
            if (message) navigator.clipboard.writeText(message);
          }}
          confirmLabel="Copiar de nuevo"
        />
      }
    >
      <p className="whitespace-pre-wrap break-words rounded-md border border-line bg-mist p-4 text-base">{message}</p>
    </Modal>
  );
};

export default ResultsMessageModal;
