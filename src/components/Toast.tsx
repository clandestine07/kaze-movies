import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'success' | 'info' | 'error';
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
      className="fixed bottom-5 right-5 z-50 modal-panel-in"
    >
      <div
        className={`flex max-w-sm items-center gap-3 rounded-lg border bg-surface px-4 py-3 text-xs font-medium text-ink shadow-xl   ${accent}`}
      >
        {toast.tone === 'success' ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <Info
            className={`h-4 w-4 shrink-0 ${toast.tone === 'error' ? 'text-accent' : 'text-muted'}`}
            aria-hidden="true"
          />
        )}
        <span className="leading-relaxed">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-1 rounded p-0.5 text-muted hover:text-ink "
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
