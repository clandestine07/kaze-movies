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
      ? 'border-[#e5484d]/50'
      : toast.tone === 'success'
        ? 'border-[#2ea043]/50'
        : 'border-black/15 dark:border-white/15';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 modal-panel-in"
    >
      <div
        className={`flex max-w-sm items-center gap-3 rounded-lg border bg-white px-4 py-3 text-xs font-medium text-[#141518] shadow-xl dark:bg-[#161920] dark:text-[#f5f3ee] ${accent}`}
      >
        {toast.tone === 'success' ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2ea043]" aria-hidden="true" />
        ) : (
          <Info
            className={`h-4 w-4 shrink-0 ${toast.tone === 'error' ? 'text-[#e5484d]' : 'text-[#9ba1a6]'}`}
            aria-hidden="true"
          />
        )}
        <span className="leading-relaxed">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-1 rounded p-0.5 text-[#5d626b] hover:text-[#141518] dark:text-[#9ba1a6] dark:hover:text-[#f5f3ee]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
