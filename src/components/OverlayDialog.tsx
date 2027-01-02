import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface OverlayDialogProps {
  titleId: string;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  widthClassName?: string;
  initialFocusSelector?: string;
}

/**
 * Shared blurred-backdrop dialog with a fixed header/footer and a scrollable
 * body. Used for mobile-friendly bottom sheets on small screens.
 */
export function OverlayDialog({
  titleId,
  title,
  description,
  onClose,
  children,
  footer,
  widthClassName = 'sm:max-w-2xl',
  initialFocusSelector,
}: OverlayDialogProps) {
  const dialogRef = useDialogFocus(onClose, initialFocusSelector);

  return (
    <div className="modal-backdrop-in fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Close ${title}`}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/75 backdrop-blur-sm"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`modal-panel-in relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-black/10 bg-bg shadow-2xl dark:border-white/12 sm:rounded-2xl ${widthClassName}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-black/8 px-5 py-4 dark:border-white/8 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <h2
              id={titleId}
              tabIndex={-1}
              className="font-display text-xl font-bold text-ink"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/12 text-muted transition-colors hover:text-ink dark:border-white/12"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center gap-3 border-t border-black/8 px-5 py-4 dark:border-white/8 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
