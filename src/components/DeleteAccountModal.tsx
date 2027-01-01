import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { UserAccount } from '../types/movie';
import { deleteAccount } from '../utils/api';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface DeleteAccountModalProps {
  user: UserAccount;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteAccountModal({ user, onClose, onDeleted }: DeleteAccountModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useDialogFocus(() => {
    if (!submitting) onClose();
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || password.length === 0) return;
    setError(null);
    setSubmitting(true);
    const res = await deleteAccount(password);
    if (!res.ok) {
      setSubmitting(false);
      setError(res.error);
      return;
    }
    onDeleted();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close account deletion dialog"
        onClick={() => {
          if (!submitting) onClose();
        }}
        className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        aria-describedby="delete-account-desc"
        className="relative z-10 w-full max-w-md rounded-2xl border border-accent/35 bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0 text-accent-fg" aria-hidden="true" />
            <h2 id="delete-account-title" className="font-display text-lg font-bold text-ink">
              Delete your account?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cancel account deletion"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-black/12 text-faint transition-colors hover:text-accent-fg disabled:opacity-50 dark:border-white/15"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div id="delete-account-desc" className="mt-3 space-y-2 text-sm leading-relaxed text-ink-soft">
          <p>
            This permanently deletes <strong>{user.email}</strong> and everything attached to it:
          </p>
          <ul className="list-inside list-disc space-y-1 text-[13px]">
            <li>Your library, custom lists, and taste profile</li>
            <li>All active sessions: you will be signed out everywhere</li>
            <li>Your reviews stay published but lose their author link</li>
          </ul>
          <p className="text-[13px] font-medium text-accent-fg">
            This cannot be undone. Export a backup from your Library first if you want to keep a
            copy.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="delete-account-password"
              className="block text-xs font-medium text-ink-soft"
            >
              Enter your current password to confirm
            </label>
            <input
              id="delete-account-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              disabled={submitting}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your current password"
              className="mt-1 h-11 w-full rounded-lg border border-black/15 bg-surface-raised px-3 text-sm text-ink disabled:opacity-60 dark:border-white/15"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-fg"
            >
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-11 flex-1 rounded-lg border border-black/15 text-sm font-medium text-ink transition-colors hover:border-black/35 disabled:opacity-50 dark:border-white/20"
            >
              Keep my account
            </button>
            <button
              type="submit"
              disabled={submitting || password.length === 0}
              className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent-strong text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Deleting…' : 'Delete permanently'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
