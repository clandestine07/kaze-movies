import { useState } from 'react';
import { MOODS } from '../data/collections';
import type { MoodKey } from '../types/movie';
import { OverlayDialog } from './OverlayDialog';

export interface SurpriseValues {
  mood: MoodKey | 'any';
  maxRuntime: number | null;
  excludeWatched: boolean;
}

interface SurpriseDialogProps {
  initial: SurpriseValues;
  onClose: () => void;
  onApply: (values: SurpriseValues) => void;
}

export function SurpriseDialog({ initial, onClose, onApply }: SurpriseDialogProps) {
  const [mood, setMood] = useState<MoodKey | 'any'>(initial.mood);
  const [maxRuntime, setMaxRuntime] = useState<number | null>(initial.maxRuntime);
  const [excludeWatched, setExcludeWatched] = useState(initial.excludeWatched);

  return (
    <OverlayDialog
      titleId="surprise-dialog-title"
      title="Tonight's constraints"
      description="Set a few limits and we will pick something worth starting."
      onClose={onClose}
      initialFocusSelector="#surprise-mood"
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
            onClick={() => onApply({ mood, maxRuntime, excludeWatched })}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent-strong px-5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
          >
            Apply &amp; pick
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <label htmlFor="surprise-mood" className="block text-xs font-medium text-muted">
            Mood
          </label>
          <select
            id="surprise-mood"
            value={mood}
            onChange={(e) => setMood(e.target.value as MoodKey | 'any')}
            className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
          >
            <option value="any">Any mood</option>
            {MOODS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="surprise-runtime" className="block text-xs font-medium text-muted">
            Time commitment
          </label>
          <select
            id="surprise-runtime"
            value={maxRuntime ?? ''}
            onChange={(e) => setMaxRuntime(e.target.value ? Number(e.target.value) : null)}
            className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
          >
            <option value="">No limit</option>
            <option value="120">Under 2 hours</option>
            <option value="180">Up to 3 hours</option>
          </select>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-ink-soft">
          <input
            type="checkbox"
            checked={excludeWatched}
            onChange={(e) => setExcludeWatched(e.target.checked)}
            className="h-4 w-4 accent-accent"
          />
          Exclude titles already in my library
        </label>
      </div>
    </OverlayDialog>
  );
}
