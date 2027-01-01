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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Movie briefing for ${movie.title}`}
        className="w-full max-w-lg rounded-2xl bg-surface p-6 shadow-2xl "
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-ink ">
              Briefing: {movie.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close movie briefing"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 text-faint hover:text-accent dark:border-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <p className="mt-5 flex items-center gap-2 text-sm text-muted ">
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> Preparing your briefing…
          </p>
        ) : error ? (
          <p role="alert" className="mt-4 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-fg ">
            {error}
          </p>
        ) : result ? (
          <div className="mt-4 space-y-4" aria-live="polite">
            <div>
              <p className="text-xs font-medium text-ink-soft ">Briefing</p>
              <p className="mt-1 text-sm leading-relaxed text-ink ">{result.briefing}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-soft ">Why for you</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft ">{result.whyForYou}</p>
            </div>
            <p className="font-mono text-xs tabular-nums text-muted ">
              Runtime {result.runtimeMin > 0 ? `${result.runtimeMin} min` : 'unknown'} · Confidence: {result.confidence}
            </p>
            {result.cautions.length > 0 && (
              <ul className="list-inside list-disc text-xs text-warning ">
                {result.cautions.map((caution) => (
                  <li key={caution}>{caution}</li>
                ))}
              </ul>
            )}
            <p className="text-[11px] leading-relaxed text-faint ">
              Briefing is generated from the official overview and your taste snapshot — written to stay spoiler-light.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
