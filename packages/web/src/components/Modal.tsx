import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/**
 * Accessible modal built on native `<dialog>` (`showModal()`), supporting Esc,
 * `closedby="any"` + coordinate backdrop light-dismiss fallback, and scroll lock.
 */
export function Modal({ open, onClose, title, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const isOutside = (clientX: number, clientY: number, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom;
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="vibe-modal"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (ref.current) ref.current.returnValue = '';
        onClose();
      }}
      onPointerDown={(e) => {
        if (ref.current && !('closedBy' in HTMLDialogElement.prototype)) {
          pressedOutsideRef.current = isOutside(e.clientX, e.clientY, ref.current);
        }
      }}
      onPointerUp={(e) => {
        if (ref.current && !('closedBy' in HTMLDialogElement.prototype) && pressedOutsideRef.current) {
          if (isOutside(e.clientX, e.clientY, ref.current)) {
            ref.current.close();
          }
          pressedOutsideRef.current = false;
        }
      }}
    >
      <div className="flex flex-col p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--hairline)]">
          <h1 id={titleId} className="vibe-heading text-[17px] tracking-tight text-[var(--text-primary)]">
            {title}
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        <div className="pt-4">{children}</div>
      </div>
    </dialog>
  );
}
