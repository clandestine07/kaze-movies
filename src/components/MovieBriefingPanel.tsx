import { ScrollText, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Movie } from '../types/movie';
import type { AiMovieBriefingResponse } from '../types/ai';
import { requestAiMovieBriefing } from '../utils/api';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface MovieBriefingPanelProps {
  movie: Movie;
  onClose: () => void;
}

export function MovieBriefingPanel({ movie, onClose }: MovieBriefingPanelProps) {
  const [result, setResult] = useState<AiMovieBriefingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const dialogRef = useDialogFocus(onClose);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    requestAiMovieBriefing({ movieId: movie.id }).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (res.ok) setResult(res.data);
      else setError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [movie.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close movie briefing"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-sm"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Movie briefing for ${movie.title}`}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-black/10 bg-surface p-6 shadow-2xl dark:border-white/10"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 shrink-0 text-accent-fg" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-ink">Briefing: {movie.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close movie briefing"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-black/12 text-faint transition-colors hover:text-accent-fg dark:border-white/15"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <p className="mt-5 flex items-center gap-2 text-sm text-muted">
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> Preparing your
            briefing…
          </p>
        ) : error ? (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-fg"
          >
            {error}
          </p>
        ) : result ? (
          <div className="mt-4 space-y-4" aria-live="polite">
            <div>
              <p className="text-xs font-medium text-ink-soft">Briefing</p>
              <p className="mt-1 text-sm leading-relaxed text-ink">{result.briefing}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-soft">Why for you</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">{result.whyForYou}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-muted">
              <span>
                Runtime {result.runtimeMin > 0 ? `${result.runtimeMin} min` : 'unknown'}
              </span>
              <span>Confidence: {result.confidence}</span>
            </div>
            {result.cautions.length > 0 && (
              <ul className="list-inside list-disc text-xs text-warning">
                {result.cautions.map((caution) => (
                  <li key={caution}>{caution}</li>
                ))}
              </ul>
            )}
            <p className="text-[11px] leading-relaxed text-faint">
              Built from the official overview and your taste snapshot, and kept spoiler-light.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
