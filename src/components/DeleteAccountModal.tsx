import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { UserAccount } from '../types/movie';
import { deleteAccount } from '../utils/api';

interface DeleteAccountModalProps {
  user: UserAccount;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteAccountModal({ user, onClose, onDeleted }: DeleteAccountModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      role="presentation"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        aria-describedby="delete-account-desc"
        className="w-full max-w-md rounded-2xl border border-[#e5484d]/35 bg-white p-6 shadow-2xl dark:bg-[#14171e]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[#e5484d]" aria-hidden="true" />
            <h2
              id="delete-account-title"
              className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]"
            >
              Delete your account?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cancel account deletion"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 text-[#696f78] hover:text-[#e5484d] disabled:opacity-50 dark:border-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div id="delete-account-desc" className="mt-3 space-y-2 text-sm leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
          <p>
            This permanently deletes <strong>{user.email}</strong> and everything attached to it:
          </p>
          <ul className="list-inside list-disc space-y-1 text-[13px]">
            <li>Your library, custom lists and taste profile</li>
            <li>All active sessions — you will be signed out everywhere</li>
            <li>Your reviews stay published but lose their author link</li>
          </ul>
          <p className="text-[13px] font-medium text-[#c8353a] dark:text-[#ff8c90]">
            This cannot be undone. Export your library (Library → Export JSON) first if you want a backup.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="delete-account-password"
              className="block text-xs font-medium text-[#474c54] dark:text-[#b4b9c0]"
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
              className="mt-1 h-10 w-full rounded-lg border border-black/15 bg-white px-3 text-sm text-[#141518] disabled:opacity-60 dark:border-white/15 dark:bg-[#1b1f28] dark:text-[#f5f3ee]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[#e5484d]/35 bg-[#e5484d]/10 px-3 py-2 text-xs text-[#c8353a] dark:text-[#ff8c90]"
            >
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-10 flex-1 rounded-lg border border-black/15 text-sm font-medium text-[#141518] hover:border-black/35 disabled:opacity-50 dark:border-white/20 dark:text-[#f5f3ee]"
            >
              Keep my account
            </button>
            <button
              type="submit"
              disabled={submitting || password.length === 0}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e5484d] text-sm font-semibold text-white hover:bg-[#cf393e] disabled:opacity-50"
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
