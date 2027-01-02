import { useState } from 'react';
import type { Movie } from '../types/movie';
import { OverlayDialog } from './OverlayDialog';

export interface BlendValues {
  titleAId: string;
  titleBId: string;
  ratioA: number;
  maxRuntime: number | null;
  hideTracked: boolean;
}

interface BlendDialogProps {
  tasteCatalog: Movie[];
  initial: BlendValues;
  onClose: () => void;
  onApply: (values: BlendValues) => void;
}

export function BlendDialog({ tasteCatalog, initial, onClose, onApply }: BlendDialogProps) {
  const [titleAId, setTitleAId] = useState(initial.titleAId);
  const [titleBId, setTitleBId] = useState(initial.titleBId);
  const [ratioA, setRatioA] = useState(initial.ratioA);
  const [maxRuntime, setMaxRuntime] = useState<number | null>(initial.maxRuntime);
  const [hideTracked, setHideTracked] = useState(initial.hideTracked);

  const titleAName = tasteCatalog.find((movie) => movie.id === titleAId)?.title ?? 'First film';
  const titleBName = tasteCatalog.find((movie) => movie.id === titleBId)?.title ?? 'Second film';

  return (
    <OverlayDialog
      titleId="blend-dialog-title"
      title="Blend two films"
      description="Pick two anchors and how much of each should shape the matches."
      onClose={onClose}
      initialFocusSelector="#blend-a"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center rounded-lg border border-black/12 bg-surface px-4 text-xs font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onApply({ titleAId, titleBId, ratioA, maxRuntime, hideTracked })
            }
            className="inline-flex h-11 items-center rounded-lg bg-accent-strong px-5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
          >
            Apply blend
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="blend-a" className="block text-xs font-medium text-muted">
            First film
          </label>
          <select
            id="blend-a"
            value={titleAId}
            onChange={(e) => setTitleAId(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
          >
            {tasteCatalog.map((movie) => (
              <option key={movie.id} value={movie.id}>
                {movie.title} ({movie.year})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="blend-b" className="block text-xs font-medium text-muted">
            Second film
          </label>
          <select
            id="blend-b"
            value={titleBId}
            onChange={(e) => setTitleBId(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
          >
            {tasteCatalog.map((movie) => (
              <option key={movie.id} value={movie.id}>
                {movie.title} ({movie.year})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between gap-3 text-xs tabular-nums">
          <span className="min-w-0 max-w-[42%] truncate font-medium text-ink">
            {titleAName} <span className="text-muted">{ratioA}%</span>
          </span>
          <span className="shrink-0 text-muted">Blend ratio</span>
          <span className="min-w-0 max-w-[42%] truncate text-right font-medium text-ink">
            {titleBName} <span className="text-muted">{100 - ratioA}%</span>
          </span>
        </div>
        <input
          type="range"
          aria-label="Adjust blend weight between the two films"
          min={0}
          max={100}
          value={ratioA}
          onChange={(e) => setRatioA(Number(e.target.value))}
          className="kaze-slider mt-1 w-full"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 border-t border-black/8 pt-5 dark:border-white/8 sm:grid-cols-2">
        <div>
          <label htmlFor="blend-runtime" className="block text-xs font-medium text-muted">
            Max runtime
          </label>
          <select
            id="blend-runtime"
            value={maxRuntime ?? ''}
            onChange={(e) => setMaxRuntime(e.target.value ? Number(e.target.value) : null)}
            className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
          >
            <option value="">Any runtime</option>
            <option value="100">Under 100 min</option>
            <option value="140">Up to 140 min</option>
            <option value="180">Up to 180 min</option>
          </select>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-2 self-end text-xs text-ink-soft">
          <input
            type="checkbox"
            checked={hideTracked}
            onChange={(e) => setHideTracked(e.target.checked)}
            className="h-4 w-4 accent-accent"
          />
          Hide titles already in my library
        </label>
      </div>
    </OverlayDialog>
  );
}
