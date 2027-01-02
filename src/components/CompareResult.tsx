import { ArrowLeft, Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { AppView, Movie, TasteProfile } from '../types/movie';
import type { TasteComparison } from '../utils/compare';
import { routeToPath } from '../utils/routing';
import { CompareShareLink } from './CompareShareLink';
import { PosterArt } from './PosterArt';

interface CompareResultProps {
  inviterIds: string[];
  yourIds: string[];
  result: TasteComparison;
  isSignedIn: boolean;
  tasteProfile: TasteProfile;
  onSelectMovie: (movie: Movie) => void;
  onSaveTasteProfile?: (pickIds: string[]) => void;
  onSignInFor?: (nextPath: string) => void;
  onNavigate: (view: AppView) => void;
  onChangePicks: () => void;
}

const BREAKDOWN_ROWS: { key: keyof TasteComparison['breakdown']; label: string }[] = [
  { key: 'stories', label: 'Stories' },
  { key: 'tone', label: 'Tone' },
  { key: 'pacing', label: 'Pacing' },
  { key: 'sharedFavorites', label: 'Shared favorites' },
];

const PRIMARY_BUTTON_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover';

const SECONDARY_BUTTON_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-black/15 px-4 text-sm font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/6';

export function CompareResult({
  inviterIds,
  yourIds,
  result,
  isSignedIn,
  tasteProfile,
  onSelectMovie,
  onSaveTasteProfile,
  onSignInFor,
  onNavigate,
  onChangePicks,
}: CompareResultProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const node = headingRef.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const allSaved =
    yourIds.length > 0 &&
    yourIds.every((id) => tasteProfile.favoriteMovieIds.includes(id));
  const signInNextPath = routeToPath({
    view: 'compare',
    ids: inviterIds,
    you: yourIds,
    save: true,
  });

  return (
    <section aria-labelledby="compare-result-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent-fg">Taste Compare</p>
          <h2
            id="compare-result-heading"
            ref={headingRef}
            tabIndex={-1}
            className="mt-1 scroll-mt-24 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl"
          >
            Your film twin score
          </h2>
        </div>
        <button type="button" onClick={onChangePicks} className={SECONDARY_BUTTON_CLASS}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Change picks
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10 sm:p-7 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
        <div>
          <p className="font-display text-6xl font-bold leading-none tracking-tight text-ink tabular-nums sm:text-7xl">
            {result.score}
            <span className="ml-1 text-3xl text-accent-fg sm:text-4xl">%</span>
          </p>
          <p className="mt-3 font-display text-xl font-bold tracking-tight text-ink">
            {result.headline}
          </p>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-soft">
            {result.summary}
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            How you line up
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {BREAKDOWN_ROWS.map(({ key, label }) => {
              const value = result.breakdown[key];
              return (
                <div key={key}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-ink">{label}</span>
                    <span className="text-xs tabular-nums text-muted">{value}%</span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${value}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className={`mt-8 grid grid-cols-1 gap-8 ${
          result.sharedFilms.length > 0 ? 'md:grid-cols-2' : ''
        }`}
      >
        <section aria-labelledby="compare-shared-ground">
          <h3
            id="compare-shared-ground"
            className="font-display text-xl font-bold tracking-tight text-ink"
          >
            What you have in common
          </h3>
          <ul className="mt-3 space-y-2">
            {result.reasons.map((reason) => (
              <li key={reason} className="flex gap-2.5 text-sm leading-relaxed text-ink-soft">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-fg" aria-hidden="true" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-l-2 border-accent pl-3">
            <p className="text-xs font-semibold text-accent-fg">Where you differ</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">{result.differenceNote}</p>
          </div>
        </section>

        {result.sharedFilms.length > 0 && (
          <section aria-labelledby="compare-both-picked">
            <h3
              id="compare-both-picked"
              className="font-display text-xl font-bold tracking-tight text-ink"
            >
              You both picked
            </h3>
            <div className="mt-3 flex flex-wrap gap-3">
              {result.sharedFilms.map((movie) => (
                <button
                  key={movie.id}
                  type="button"
                  onClick={() => onSelectMovie(movie)}
                  aria-label={`View details for ${movie.title}`}
                  className="flex min-h-11 items-center gap-3 rounded-lg border border-black/10 bg-surface p-2 pr-3 text-left transition-colors hover:border-black/25 dark:border-white/10 dark:hover:border-white/25"
                >
                  <span className="block aspect-[2/3] w-10 shrink-0 overflow-hidden rounded-md border border-black/10 dark:border-white/10">
                    <PosterArt movie={movie} variant="poster" compact />
                  </span>
                  <span className="block">
                    <span className="block font-display text-sm font-semibold text-ink">
                      {movie.title}
                    </span>
                    <span className="block text-xs tabular-nums text-muted">{movie.year}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <section aria-labelledby="compare-both-love" className="mt-10">
        <div className="border-b border-black/10 pb-3 dark:border-white/10">
          <h3
            id="compare-both-love"
            className="font-display text-2xl font-bold tracking-tight text-ink"
          >
            Films both of you would love
          </h3>
          <p className="mt-1 text-sm text-muted">
            Scored by matching each film against both of your taste profiles.
          </p>
        </div>

        {result.bothWouldLove.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            You two have cleared the shelf — no unpicked films left to suggest.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {result.bothWouldLove.map(({ movie, match }) => (
              <article key={movie.id} className="flex flex-col">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-black/10 bg-surface dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    aria-label={`View details for ${movie.title}`}
                    className="block h-full w-full text-left"
                  >
                    <PosterArt movie={movie} variant="poster" />
                  </button>
                  <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium tabular-nums text-white">
                    {match.total}% match
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectMovie(movie)}
                  className="mt-2 inline-flex min-h-11 items-center py-1 text-left font-display text-[15px] font-semibold leading-snug text-ink transition-colors hover:text-accent-hover"
                >
                  {movie.title}
                </button>
                <p className="-mt-1 text-xs tabular-nums text-muted">{movie.year}</p>
                <p className="mt-1 text-xs leading-snug text-ink-soft">{match.reasons[0]}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section
        aria-labelledby="compare-save-heading"
        className="mt-10 rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            <h3
              id="compare-save-heading"
              className="font-display text-xl font-bold tracking-tight text-ink"
            >
              Save your taste profile
            </h3>
            {isSignedIn ? (
              allSaved ? (
                <>
                  <p
                    role="status"
                    className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-ink-soft"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                    Saved to your taste profile.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('forYou')}
                    className={`${SECONDARY_BUTTON_CLASS} mt-4`}
                  >
                    Open For You
                  </button>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Keep these films as your taste anchors and get picks shaped around them.
                  </p>
                  <button
                    type="button"
                    onClick={() => onSaveTasteProfile?.(yourIds)}
                    className={`${PRIMARY_BUTTON_CLASS} mt-4 w-full sm:w-auto`}
                  >
                    Save to my taste profile
                  </button>
                </>
              )
            ) : (
              <>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Keep these films as your taste anchors, sync them across devices, and get
                  picks shaped around what you love.
                </p>
                <button
                  type="button"
                  onClick={() => onSignInFor?.(signInNextPath)}
                  className={`${PRIMARY_BUTTON_CLASS} mt-4 w-full sm:w-auto`}
                >
                  Save your taste profile
                </button>
              </>
            )}
          </div>

          <div className="md:border-l md:border-black/10 md:pl-8 md:dark:border-white/10">
            <h3 className="font-display text-xl font-bold tracking-tight text-ink">
              Invite the next friend
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Share your own picks so a friend can compare their taste with yours.
            </p>
            <div className="mt-4">
              <CompareShareLink
                ids={yourIds}
                label="Your compare link"
                buttonLabel="Copy my compare link"
              />
            </div>
          </div>
        </div>
      </section>
    </section>
  );
}
