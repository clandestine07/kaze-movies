import { Check, Copy } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { copyTextToClipboard } from '../utils/clipboard';
import { routeToPath } from '../utils/routing';

interface CompareShareLinkProps {
  ids: string[];
  label: string;
  buttonLabel: string;
  alwaysShowInput?: boolean;
}

export function CompareShareLink({
  ids,
  label,
  buttonLabel,
  alwaysShowInput = false,
}: CompareShareLinkProps) {
  const inputId = useId();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const path = routeToPath({ view: 'compare', ids, you: [], save: false });
  const url = typeof window === 'undefined' ? path : `${window.location.origin}${path}`;

  function clearTimer() {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
    };
  }, []);

  useEffect(() => {
    setCopied(false);
    setError(false);
    clearTimer();
  }, [url]);

  async function handleCopy() {
    clearTimer();
    const ok = await copyTextToClipboard(url);
    if (!mountedRef.current) return;
    if (ok) {
      setError(false);
      setCopied(true);
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setCopied(false);
        timerRef.current = null;
      }, 2500);
    } else {
      setCopied(false);
      setError(true);
    }
  }

  const showInput = alwaysShowInput || error;

  return (
    <div className="w-full">
      {showInput && (
        <label htmlFor={inputId} className="block text-xs font-medium text-muted">
          {label}
        </label>
      )}
      <div className={`${showInput ? 'mt-1.5 ' : ''}flex flex-col gap-2 sm:flex-row sm:items-center`}>
        {showInput && (
          <input
            id={inputId}
            type="text"
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="h-11 min-w-0 flex-1 rounded-lg border border-black/15 bg-surface-raised px-3 text-sm text-ink dark:border-white/15"
          />
        )}
        <button
          type="button"
          onClick={() => {
            void handleCopy();
          }}
          className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-black/15 px-4 text-sm font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/6 ${
            showInput ? '' : 'w-full sm:w-auto'
          }`}
        >
          {copied ? (
            <Check className="h-4 w-4 text-success" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          {copied ? 'Copied!' : buttonLabel}
        </button>
      </div>
      <span role="status" className="sr-only">
        {copied ? 'Link copied.' : ''}
      </span>
      {error && (
        <p role="alert" className="mt-2 text-xs leading-relaxed text-accent-fg">
          Copy failed — select the link above and copy it manually.
        </p>
      )}
    </div>
  );
}
