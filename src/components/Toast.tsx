import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'success' | 'info' | 'error';
  action?: ToastAction;
}

interface ToastProps {
  toast: ToastItem | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;
  const accent =
    toast.tone === 'error'
      ? 'border-accent/50'
      : toast.tone === 'success'
        ? 'border-success/50'
        : 'border-black/15 dark:border-white/15';

  return (
    <div
      role="status"
      aria-live="polite"
      className="modal-panel-in fixed bottom-4 left-4 right-4 z-50 flex justify-end sm:bottom-5 sm:left-auto sm:right-5"
    >
      <div
        className={`flex w-full max-w-sm items-center gap-2 rounded-lg border bg-surface py-1.5 pl-4 pr-1.5 text-sm text-ink shadow-xl ${accent}`}
      >
        {toast.tone === 'success' ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <Info
            className={`h-4 w-4 shrink-0 ${toast.tone === 'error' ? 'text-accent-fg' : 'text-muted'}`}
            aria-hidden="true"
          />
        )}
        <span className="min-w-0 flex-1 py-1 leading-snug">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              const action = toast.action;
              onDismiss();
              action?.onClick();
            }}
            className="inline-flex h-11 shrink-0 items-center rounded-md px-2.5 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent/10"
          >
            {toast.action.label}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
