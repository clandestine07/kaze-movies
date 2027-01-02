import { ArrowLeft, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { COMPARE_CONFIG } from '../config/app.config';
import type { AppView, Movie, TasteProfile } from '../types/movie';
import {
  computeTasteCompare,
  resolveCompareFavorites,
} from '../utils/compare';
import { filterTasteReadyCatalog } from '../utils/recommender';
import type { Route } from '../utils/routing';
import { ComparePicker } from './ComparePicker';
import { CompareResult } from './CompareResult';
import { CompareShareLink } from './CompareShareLink';
import { OverlayDialog } from './OverlayDialog';
import { PosterArt } from './PosterArt';

interface CompareViewProps {
  catalog: Movie[];
  route: Extract<Route, { view: 'compare' }>;
  isSignedIn: boolean;
  tasteProfile: TasteProfile;
  onSelectMovie: (movie: Movie) => void;
  onSaveTasteProfile?: (pickIds: string[]) => void;
  onReplaceRoute?: (next: Route) => void;
  onSignInFor?: (nextPath: string) => void;
  onNavigate: (view: AppView) => void;
}

const PRIMARY_BUTTON_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover disabled:cursor-not-allowed disabled:opacity-50';

const SECONDARY_BUTTON_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-black/15 px-4 text-sm font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/6';

export function CompareView({
  catalog,
  route,
  isSignedIn,
  tasteProfile,
  onSelectMovie,
  onSaveTasteProfile,
  onReplaceRoute,
  onSignInFor,
  onNavigate,
}: CompareViewProps) {
  const minPicks = COMPARE_CONFIG.minFavorites;
  const maxPicks = COMPARE_CONFIG.maxFavorites;
  const tasteCatalog = useMemo(() => filterTasteReadyCatalog(catalog), [catalog]);
  const inviterPicks = useMemo(
    () => resolveCompareFavorites(tasteCatalog, route.ids),
    [tasteCatalog, route.ids],
  );
  const inviterIds = useMemo(
    () => inviterPicks.map((movie) => movie.id),
    [inviterPicks],
  );
  const isInviteMode = route.ids.length > 0;
  const incompleteInvite = isInviteMode && inviterPicks.length < minPicks;
  const handoffPicks = useMemo(
    () => (isSignedIn ? resolveCompareFavorites(tasteCatalog, route.you) : []),
    [isSignedIn, tasteCatalog, route.you],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (!isSignedIn) return [];
    if (handoffPicks.length >= minPicks) {
      return handoffPicks.map((movie) => movie.id);
    }
    return resolveCompareFavorites(tasteCatalog, tasteProfile.favoriteMovieIds).map(
      (movie) => movie.id,
    );
  });
  const [showResult, setShowResult] = useState(
    () =>
      isSignedIn &&
      route.save &&
      handoffPicks.length >= minPicks &&
      inviterPicks.length >= minPicks,
  );
  const [shareOpen, setShareOpen] = useState(false);

  const handoffSignatureRef = useRef<string | null>(null);
  const pickerHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusPickerAfterChangeRef = useRef(false);
  const wasBelowMinRef = useRef(selectedIds.length < minPicks);

  // Saves the visitor's picks once after sign-in, then strips the handoff query
  // so a refresh keeps the clean invite URL and never saves twice.
  useEffect(() => {
    if (!isSignedIn || !route.save || !onSaveTasteProfile || !onReplaceRoute) return;
    if (handoffPicks.length < minPicks) return;
    const pickIds = handoffPicks.map((movie) => movie.id);
    const signature = `${route.ids.join(',')}|${pickIds.join(',')}`;
    if (handoffSignatureRef.current === signature) return;
    handoffSignatureRef.current = signature;
    onSaveTasteProfile(pickIds);
    onReplaceRoute({ view: 'compare', ids: route.ids, you: [], save: false });
  }, [
    isSignedIn,
    route.save,
    route.ids,
    handoffPicks,
    minPicks,
    onSaveTasteProfile,
    onReplaceRoute,
  ]);

  // Auto-open the share popup only when a pick crosses the 3-film threshold;
  // prefilled profiles and later 4th/5th picks keep the top bar trigger instead.
  useEffect(() => {
    const belowMin = selectedIds.length < minPicks;
    if (!isInviteMode && wasBelowMinRef.current && !belowMin) setShareOpen(true);
    wasBelowMinRef.current = belowMin;
  }, [isInviteMode, selectedIds.length, minPicks]);

  useEffect(() => {
    if (showResult || !focusPickerAfterChangeRef.current) return;
    focusPickerAfterChangeRef.current = false;
    const node = pickerHeadingRef.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [showResult]);

  const result = useMemo(() => {
    if (!showResult) return null;
    return computeTasteCompare(tasteCatalog, inviterIds, selectedIds);
  }, [showResult, tasteCatalog, inviterIds, selectedIds]);

  function handleToggle(movieId: string) {
    setSelectedIds((prev) => {
      if (prev.includes(movieId)) return prev.filter((id) => id !== movieId);
      if (prev.length >= maxPicks) return prev;
      return [...prev, movieId];
    });
  }

  function handleCloseResult() {
    focusPickerAfterChangeRef.current = true;
    setShowResult(false);
  }

  if (incompleteInvite) {
    return (
      <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
        <section className="max-w-2xl py-4 sm:py-8">
          <p className="text-xs font-semibold text-accent-fg">Taste Compare</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            This compare link is incomplete
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            A usable compare link needs 3–5 films from the Kaze shelf. Ask your friend to share a
            fresh link, or pick your own favorites and start a new compare.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('compare')}
            className={`${PRIMARY_BUTTON_CLASS} mt-6`}
          >
            Start a new compare
          </button>
        </section>
      </div>
    );
  }

  if (!isInviteMode) {
    const remaining = Math.max(0, minPicks - selectedIds.length);
    const linkReady = selectedIds.length >= minPicks;
    return (
      <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
        <header className="max-w-2xl">
          <p className="text-xs font-semibold text-accent-fg">Taste Compare</p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-[1.06] tracking-tight text-ink text-balance sm:text-[2.85rem]">
            Find your film twin
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft sm:text-base">
            Pick 3–5 films you love, then share one link. Friends pick theirs without signing up
            and see your matching score, what you share, and films you would both love.
          </p>
        </header>

        <section aria-label="Pick your favorite films" className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-black/10 py-4 dark:border-white/10">
            <p className="text-sm font-medium text-ink-soft">
              {linkReady
                ? 'Your compare link is ready.'
                : `Pick ${remaining} more ${remaining === 1 ? 'film' : 'films'} to unlock your compare link.`}
            </p>
            {linkReady && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className={SECONDARY_BUTTON_CLASS}
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share link
              </button>
            )}
          </div>
          <div className="mt-5">
            <ComparePicker
              catalog={tasteCatalog}
              selectedIds={selectedIds}
              onToggle={handleToggle}
            />
          </div>
        </section>

        {shareOpen && linkReady && (
          <OverlayDialog
            titleId="compare-link-heading"
            title="Your compare link is ready"
            description="Send it to a friend. They can pick their favorites without an account and see how you two line up."
            onClose={() => setShareOpen(false)}
            widthClassName="sm:max-w-xl"
            initialFocusSelector="input[readonly]"
            footer={
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className={SECONDARY_BUTTON_CLASS}
              >
                Keep picking
              </button>
            }
          >
            <CompareShareLink
              ids={selectedIds}
              label="Your compare link"
              buttonLabel="Copy link"
              alwaysShowInput
            />
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Your link carries only the films you pick. Nothing else.
            </p>
          </OverlayDialog>
        )}
      </div>
    );
  }

  const remaining = Math.max(0, minPicks - selectedIds.length);

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold text-accent-fg">Taste Compare</p>
        <h1 className="mt-2 font-display text-4xl font-bold leading-[1.06] tracking-tight text-ink text-balance sm:text-[2.85rem]">
          Are you film twins?
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft sm:text-base">
          They picked {inviterPicks.length} favorite {inviterPicks.length === 1 ? 'film' : 'films'}.
          Pick 3–5 of your own to see your compatibility score, what you share, and films you would
          both love. No account needed.
        </p>
      </header>

      <section
        aria-labelledby="compare-their-picks"
        className="mt-7 border-y border-black/10 py-6 dark:border-white/10"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="compare-their-picks"
            className="font-display text-xl font-bold tracking-tight text-ink"
          >
            Their picks
          </h2>
          <p className="text-xs text-muted">Open a poster for film details</p>
        </div>
        <ul className="rail-scroll -mx-1 mt-4 flex snap-x gap-4 overflow-x-auto px-1 pb-2">
          {inviterPicks.map((movie) => (
            <li key={movie.id} className="w-28 shrink-0 snap-start sm:w-32">
              <button
                type="button"
                onClick={() => onSelectMovie(movie)}
                aria-label={`View details for ${movie.title}`}
                className="group block w-full text-left"
              >
                <span className="block aspect-[2/3] w-full overflow-hidden rounded-lg border border-black/10 bg-surface transition-colors group-hover:border-black/30 dark:border-white/10 dark:group-hover:border-white/30">
                  <PosterArt movie={movie} variant="poster" compact />
                </span>
                <span className="mt-2 block font-display text-sm font-semibold leading-snug text-ink line-clamp-1">
                  {movie.title}
                </span>
                <span className="block text-xs tabular-nums text-muted">{movie.year}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="compare-your-picks-heading" className="mt-8">
        <h2
          id="compare-your-picks-heading"
          ref={pickerHeadingRef}
          tabIndex={-1}
          className="scroll-mt-24 font-display text-2xl font-bold tracking-tight text-ink"
        >
          Pick your favorites
        </h2>
        <div className="mt-4">
          <ComparePicker
            catalog={tasteCatalog}
            selectedIds={selectedIds}
            onToggle={handleToggle}
          />
        </div>
        <div className="mt-6 flex flex-col gap-3 border-t border-black/10 pt-5 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-soft">
            {selectedIds.length < minPicks
              ? `Pick ${remaining} more ${remaining === 1 ? 'film' : 'films'} to see your match.`
              : `${selectedIds.length} of ${maxPicks} picked — ready when you are.`}
          </p>
          <button
            type="button"
            onClick={() => setShowResult(true)}
            disabled={selectedIds.length < minPicks}
            className={PRIMARY_BUTTON_CLASS}
          >
            See our match
          </button>
        </div>
      </section>

      {result && (
        <OverlayDialog
          titleId="compare-result-heading"
          title="Your film twin score"
          onClose={handleCloseResult}
          widthClassName="sm:max-w-4xl"
          initialFocusSelector="#compare-result-heading"
          footer={
            <button
              type="button"
              onClick={handleCloseResult}
              className={SECONDARY_BUTTON_CLASS}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Change picks
            </button>
          }
        >
          <CompareResult
            inviterIds={inviterIds}
            yourIds={selectedIds}
            result={result}
            isSignedIn={isSignedIn}
            tasteProfile={tasteProfile}
            onSelectMovie={onSelectMovie}
            onSaveTasteProfile={onSaveTasteProfile}
            onSignInFor={onSignInFor}
            onNavigate={onNavigate}
          />
        </OverlayDialog>
      )}
    </div>
  );
}
