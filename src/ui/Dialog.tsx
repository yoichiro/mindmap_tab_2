import { useEffect, useRef, type ReactNode, type SyntheticEvent } from 'react';
import { Card } from './Card';
import styles from './Dialog.module.css';

interface DialogProps {
  open: boolean;
  dismissible: boolean;
  onClose: () => void;
  label: string;
  size?: 'default' | 'wide';
  children: ReactNode;
}

export function Dialog({
  open,
  dismissible,
  onClose,
  label,
  size = 'default',
  children,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      // React's autoFocus runs before the dialog is shown, so the focus is moved here.
      element.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && element.open) element.close();
  }, [open]);

  // Escape and backdrop clicks ask to close; the parent decides through `open`.
  const handleCancel = (event: SyntheticEvent) => {
    // A request that cannot be cancelled ends in the close event below.
    if (!event.cancelable) return;
    event.preventDefault();
    if (dismissible) onClose();
  };

  // The browser may close a modal dialog on its own (for example on a repeated Escape).
  const handleClose = () => {
    const element = dialog.current;
    if (!open || !element || element.open) return;
    if (dismissible) onClose();
    else element.showModal();
  };

  // Spread because React 18 types do not know this attribute yet.
  const lightDismiss = { closedby: dismissible ? 'any' : 'none' };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-label={label}
      onCancel={handleCancel}
      onClose={handleClose}
      {...lightDismiss}
    >
      <Card className={size === 'wide' ? `${styles.panel} ${styles.panelWide}` : styles.panel}>
        {children}
      </Card>
    </dialog>
  );
}
