import { useState } from 'react';
import { TASTE_PROFILE_CONFIG } from '../config/app.config';
import { ALL_GENRES } from '../data/catalog';
import type { Movie, TasteAxes, TasteProfile } from '../types/movie';
import { OverlayDialog } from './OverlayDialog';

export interface CalibrateValues {
  axes: TasteAxes;
  excludedGenres: string[];
  favoriteMovieIds: string[];
  axesTouched: boolean;
}

interface CalibrateDialogProps {
  tasteCatalog: Movie[];
  profile: TasteProfile;
  onClose: () => void;
  onApply: (values: CalibrateValues) => void;
}

const AXIS_LABELS: { key: keyof TasteAxes; label: string; low: string; high: string }[] = [
  { key: 'pacing', label: 'Pacing', low: 'Slow burn', high: 'Relentless' },
  { key: 'tone', label: 'Emotional tone', low: 'Lighthearted', high: 'Somber' },
  { key: 'scale', label: 'Story scale', low: 'Intimate study', high: 'Epic world' },
  { key: 'style', label: 'Visual style', low: 'Grounded', high: 'Surreal' },
];

export function CalibrateDialog({
  tasteCatalog,
  profile,
  onClose,
  onApply,
}: CalibrateDialogProps) {
  const [axes, setAxes] = useState<TasteAxes>({ ...profile.axes });
  const [excludedGenres, setExcludedGenres] = useState<string[]>([...profile.excludedGenres]);
  const [favoriteMovieIds, setFavoriteMovieIds] = useState<string[]>([
    ...profile.favoriteMovieIds,
  ]);
  const [axesTouched, setAxesTouched] = useState(false);

  const manualCalibration = Boolean(profile.calibratedAt) || axesTouched;

  function updateAxis(key: keyof TasteAxes, value: number) {
    setAxes((prev) => ({ ...prev, [key]: value }));
    setAxesTouched(true);
  }

  function toggleExcludedGenre(genre: string) {
    setExcludedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  }

  function toggleFavoriteSeed(id: string) {
    setFavoriteMovieIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength) return prev;
      return [...prev, id];
    });
  }

  return (
    <OverlayDialog
      titleId="calibrate-dialog-title"
      title="Calibrate your taste"
      description="Dial in the axes, exclusions, and anchor films behind your picks."
      onClose={onClose}
      widthClassName="sm:max-w-3xl"
      initialFocusSelector="#calibrate-axis-pacing"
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
              onApply({ axes, excludedGenres, favoriteMovieIds, axesTouched })
            }
            className="inline-flex h-11 items-center rounded-lg bg-accent-strong px-5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
          >
            Apply calibration
          </button>
        </>
      }
    >
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-base font-bold text-ink">Preference axes</h3>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
              manualCalibration
                ? 'border-accent/40 bg-accent/10 text-accent-fg'
                : 'border-black/12 bg-black/[0.03] text-muted dark:border-white/12 dark:bg-white/[0.04]'
            }`}
          >
            {manualCalibration ? 'Manual calibration' : 'Auto from your library ratings'}
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Drag a slider and your picks update when you apply. Changing any slider locks in manual
          calibration, so your library average no longer overrides your choice.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {AXIS_LABELS.map((axis) => (
            <div key={axis.key}>
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={`calibrate-axis-${axis.key}`}
                  className="font-medium text-ink"
                >
                  {axis.label}
                </label>
                <span className="tabular-nums text-muted">
                  {Math.round(axes[axis.key] * 100)}
                </span>
              </div>
              <input
                id={`calibrate-axis-${axis.key}`}
                type="range"
                aria-label={axis.label}
                min={0}
                max={1}
                step={0.05}
                value={axes[axis.key]}
                onChange={(e) => updateAxis(axis.key, Number(e.target.value))}
                className="kaze-slider mt-1 w-full"
              />
              <div className="mt-1 flex justify-between text-[11px] text-faint">
                <span>{axis.low}</span>
                <span>{axis.high}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 border-t border-black/8 pt-5 dark:border-white/8">
          <p className="text-xs font-medium text-muted">Exclude genres</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {ALL_GENRES.map((genre) => {
              const active = excludedGenres.includes(genre);
              return (
                <button
                  key={genre}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleExcludedGenre(genre)}
                  className={`min-h-11 rounded-md border px-3 text-xs transition-colors ${
                    active
                      ? 'border-accent-strong bg-accent-strong text-white'
                      : 'border-black/10 text-muted hover:border-black/25 dark:border-white/10 dark:hover:border-white/25'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-6 border-t border-black/8 pt-5 dark:border-white/8">
        <h3 className="font-display text-base font-bold text-ink">
          Anchor favorites ({favoriteMovieIds.length}/6)
        </h3>
        <p className="mt-1 text-xs text-muted">
          Pick up to six films that represent your gold standard.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {tasteCatalog.slice(0, 15).map((movie) => {
            const selected = favoriteMovieIds.includes(movie.id);
            const atLimit =
              !selected &&
              favoriteMovieIds.length >= TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength;
            return (
              <button
                key={movie.id}
                type="button"
                aria-pressed={selected}
                disabled={atLimit}
                title={
                  atLimit
                    ? 'Remove an anchor favorite before adding another (max 6).'
                    : undefined
                }
                onClick={() => toggleFavoriteSeed(movie.id)}
                className={`min-h-11 min-w-11 rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  selected
                    ? 'border-accent bg-accent/10'
                    : 'border-black/10 hover:border-black/25 dark:border-white/10 dark:hover:border-white/25'
                }`}
              >
                <p className="truncate font-display text-sm font-semibold text-ink">
                  {movie.title}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[11px] text-muted">
                  <span className="tabular-nums">{movie.year}</span>
                  <span>{movie.genres[0]}</span>
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </OverlayDialog>
  );
}
