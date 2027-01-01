import { Bookmark, Check, ExternalLink, Eye, Heart, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import type {
  Movie,
  CustomList,
  LibraryEntry,
  Review,
  TasteProfile,
  UserAccount,
  WatchStatus,
} from '../types/movie';
import { LIBRARY_CONFIG, REVIEW_CONFIG } from '../config/app.config';
import { computePairMatch, recommendForProfile } from '../utils/recommender';
import { resolveWatchUrl, validateReviewPayload } from '../utils/validation';
import { PosterArt } from './PosterArt';

interface MovieDetailModalProps {
  movie: Movie;
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
  customLists: CustomList[];
  tasteProfile: TasteProfile;
  reviews: Review[];
  user: UserAccount | null;
  onRequireAuth: () => void;
  onClose: () => void;
  onSelectMovie: (movie: Movie) => void;
  onUpdateEntry: (movieId: string, patch: Partial<LibraryEntry>) => void;
  onRemoveEntry: (movieId: string) => void;
  onToggleInList: (listId: string, movieId: string) => void;
  onSubmitReview: (payload: {
    movieId: string;
    rating: number;
    body: string;
    containsSpoilers: boolean;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
}

export function MovieDetailModal({
  movie,
  catalog,
  library,
  customLists,
  tasteProfile,
  reviews,
  user,
  onRequireAuth,
  onClose,
  onSelectMovie,
  onUpdateEntry,
  onRemoveEntry,
  onToggleInList,
  onSubmitReview,
}: MovieDetailModalProps) {
  const dialogRef = useDialogFocus(onClose);
  const entry = library[movie.id];
  const [noteDraft, setNoteDraft] = useState(entry?.notes ?? '');
  const [reviewRating, setReviewRating] = useState(9);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewSpoilers, setReviewSpoilers] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(new Set());

  useEffect(() => {
    setNoteDraft(entry?.notes ?? '');
  }, [movie.id, entry?.notes]);

  // The modal instance can stay mounted while the user hops between similar
  // titles. Never carry a review draft or spoiler reveal state across titles.
  useEffect(() => {
    setReviewRating(9);
    setReviewBody('');
    setReviewSpoilers(false);
    setReviewError(null);
    setSubmittingReview(false);
    setRevealedSpoilers(new Set());
  }, [movie.id]);

  const matchInfo = useMemo(() => {
    if (!user) return null;
    const rec = recommendForProfile([movie], tasteProfile, {}, { limit: 1 });
    return rec[0]?.match ?? null;
  }, [movie, tasteProfile, user]);

  const similarTitles = useMemo(() => {
    return catalog
      .filter((item) => item.id !== movie.id && !item.isLiveResult)
      .map((item) => ({ movie: item, match: computePairMatch(movie, item) }))
      .sort((a, b) => b.match.total - a.match.total)
      .slice(0, 4);
  }, [movie, catalog]);

  const movieReviews = useMemo(
    () => reviews.filter((r) => r.movieId === movie.id),
    [reviews, movie.id],
  );

  const streamingLinks = movie.streaming ?? [];
  const validStreamingLinks = streamingLinks
    .map((link) => ({ ...link, safeUrl: resolveWatchUrl(link.url, movie.title) }))
    .filter((link): link is typeof link & { safeUrl: string } => Boolean(link.safeUrl));

  async function handleReviewSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (submittingReview) return;
    const check = validateReviewPayload({ rating: reviewRating, body: reviewBody });
    if (!check.valid) {
      setReviewError(check.error);
      return;
    }
    setReviewError(null);
    setSubmittingReview(true);
    const result = await onSubmitReview({
      movieId: movie.id,
      rating: check.rating,
      body: check.body,
      containsSpoilers: reviewSpoilers,
    });
    setSubmittingReview(false);
    if (!result.ok) {
      setReviewError(result.error);
      return;
    }
    setReviewBody('');
    setReviewSpoilers(false);
  }

  return (
    <div className="modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close film details"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/75 backdrop-blur-sm"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        className="modal-panel-in relative z-10 max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-black/10 bg-bg shadow-2xl dark:border-white/12"
      >
        {/* Banner header */}
        <div className="relative h-60 w-full overflow-hidden sm:h-72">
          <PosterArt movie={movie} variant="banner" decorative />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail view"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="absolute inset-x-0 bottom-0 bg-black/70 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
              <span className="tabular-nums">{movie.year}</span>
              <span>{movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'}</span>
              <span>{movie.production}</span>
            </div>
            <h2
              id="detail-modal-title"
              className="mt-1 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              {movie.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-white/75">
              <span>{movie.originalTitle}</span>
              <span>Directed by {movie.director}</span>
              {movie.certification && <span>{movie.certification}</span>}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-12">
          {/* Left main column */}
          <div className="space-y-7 lg:col-span-8">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-ink">
                  <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
                  <span className="sr-only">Catalog score</span>
                  {movie.score.toFixed(1)}
                </span>
                <span>{movie.genres.join(', ')}</span>
              </div>
              <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">{movie.overview}</p>
              <div className="mt-4 border-l-2 border-accent pl-3">
                <p className="text-[11px] font-semibold text-accent-fg">Kaze note</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                  {movie.editorialNote || movie.genres.join(', ') || 'A film from the Kaze shelf.'}
                </p>
              </div>
            </div>

            {/* Why it matches */}
            {user && matchInfo && (
              <div className="rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-bold text-ink">Your taste match</h3>
                  <span className="text-sm font-semibold tabular-nums text-accent-fg">
                    {matchInfo.total}%
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  {matchInfo.reasons.map((reason, idx) => (
                    <span key={reason}>
                      {idx > 0 ? ', ' : ''}
                      {reason}
                    </span>
                  ))}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-4 text-[11px] tabular-nums">
                  {[
                    { label: 'Themes', val: matchInfo.themeScore, backgroundColor: 'var(--kaze-accent)' },
                    { label: 'Tone', val: matchInfo.toneScore, backgroundColor: 'var(--kaze-warning)' },
                    { label: 'Pacing', val: matchInfo.pacingScore, backgroundColor: 'var(--kaze-muted)' },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="flex justify-between text-muted">
                        <span>{m.label}</span>
                        <span>{m.val}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-black/8 dark:bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${m.val}%`, backgroundColor: m.backgroundColor }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Reviews */}
            <div>
              <h3 className="font-display text-lg font-bold text-ink">
                Community reviews ({movieReviews.length})
              </h3>

              {user ? (
                <form
                  onSubmit={handleReviewSubmit}
                  className="mt-4 rounded-xl border border-black/10 bg-surface p-4 dark:border-white/10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs">
                      <label htmlFor="review-rating" className="font-medium text-muted">
                        Your score
                      </label>
                      <select
                        id="review-rating"
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="h-11 rounded-md border border-black/12 bg-surface-raised px-2.5 text-xs tabular-nums text-ink dark:border-white/12"
                      >
                        {Array.from(
                          { length: REVIEW_CONFIG.ratingMax - REVIEW_CONFIG.ratingMin + 1 },
                          (_, i) => REVIEW_CONFIG.ratingMax - i,
                        ).map((n) => (
                          <option key={n} value={n}>
                            {n} / 10
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs text-muted">
                      <input
                        type="checkbox"
                        checked={reviewSpoilers}
                        onChange={(e) => setReviewSpoilers(e.target.checked)}
                        className="h-4 w-4 accent-accent"
                      />
                      Contains spoilers
                    </label>
                  </div>
                  <label htmlFor="review-body" className="sr-only">
                    Write a review for {movie.title}
                  </label>
                  <textarea
                    id="review-body"
                    rows={2}
                    maxLength={REVIEW_CONFIG.bodyMaxLength}
                    value={reviewBody}
                    disabled={submittingReview}
                    onChange={(e) => setReviewBody(e.target.value)}
                    placeholder="Share what stood out: direction, pacing, score, or character writing..."
                    className="mt-2 w-full rounded-lg border border-black/12 bg-surface px-3 py-2 text-sm text-ink placeholder:text-faint disabled:opacity-60 dark:border-white/12"
                  />
                  {reviewError && (
                    <p role="alert" className="mt-2 text-xs text-accent-fg">
                      {reviewError}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-faint">Posting as {user.name}</span>
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="inline-flex min-h-11 items-center rounded-md bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover disabled:opacity-60"
                    >
                      {submittingReview ? 'Posting...' : 'Post review'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-4 rounded-xl border border-black/10 bg-surface p-4 dark:border-white/10">
                  <p className="text-sm text-ink">Sign in to review this film.</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Reviews are tied to your account, so people know who wrote them.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="mt-3 inline-flex h-11 items-center rounded-lg bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
                  >
                    Sign in to review
                  </button>
                </div>
              )}

              <div className="mt-4 space-y-3">
                {movieReviews.length === 0 ? (
                  <p className="text-xs text-faint">
                    No reviews yet. Be the first to share your thoughts.
                  </p>
                ) : (
                  movieReviews.map((rev) => {
                    const hidden = rev.containsSpoilers && !revealedSpoilers.has(rev.id);
                    return (
                      <div
                        key={rev.id}
                        className="rounded-xl border border-black/8 bg-surface p-4 dark:border-white/8"
                      >
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-semibold text-ink">{rev.authorName}</span>
                          <span className="inline-flex items-center gap-1 tabular-nums text-accent-fg">
                            <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
                            {rev.rating}/10
                          </span>
                        </div>
                        {hidden ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedSpoilers((prev) => new Set(prev).add(rev.id))
                            }
                            className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-black/12 px-3 text-xs font-medium text-muted transition-colors hover:text-ink dark:border-white/12"
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            Spoiler hidden. Reveal review
                          </button>
                        ) : (
                          <p className="mt-2 text-xs leading-relaxed text-ink-soft">{rev.body}</p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Similar titles */}
            <div>
              <h3 className="font-display text-lg font-bold text-ink">
                More like {movie.title}
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {similarTitles.map(({ movie: sim, match }) => (
                  <button
                    key={sim.id}
                    type="button"
                    onClick={() => onSelectMovie(sim)}
                    className="group text-left"
                  >
                    <div className="aspect-[2/3] overflow-hidden rounded-lg border border-black/10 dark:border-white/10">
                      <PosterArt movie={sim} variant="poster" />
                    </div>
                    <p className="mt-2 truncate text-xs font-semibold text-ink transition-colors group-hover:text-accent-hover">
                      {sim.title}
                    </p>
                    <p className="text-[11px] tabular-nums text-muted">{match.total}% match</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right action sidebar */}
          <div className="space-y-5 lg:col-span-4">
            {user ? (
              <>
                <div className="rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10">
                  <h3 className="font-display text-base font-bold text-ink">Track progress</h3>

                  <div className="mt-3 space-y-3">
                    <label htmlFor="detail-status" className="block text-xs text-muted">
                      Status
                    </label>
                    <select
                      id="detail-status"
                      value={entry?.status ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          onRemoveEntry(movie.id);
                          return;
                        }
                        const nextStatus = val as WatchStatus;
                        onUpdateEntry(movie.id, {
                          status: nextStatus,
                        });
                      }}
                      className="h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-xs font-medium text-ink dark:border-white/12"
                    >
                      <option value="">Not in library</option>
                      <option value="watching">Watching</option>
                      <option value="watchlist">Watchlist</option>
                      <option value="watched">Watched</option>
                      <option value="paused">Paused</option>
                      <option value="dropped">Dropped</option>
                    </select>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEntry(movie.id, { favorite: !(entry?.favorite ?? false) })
                        }
                        aria-pressed={entry?.favorite ?? false}
                        className={`inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          entry?.favorite
                            ? 'border-accent bg-accent/10 text-accent-fg'
                            : 'border-black/12 text-ink hover:bg-black/5 dark:border-white/12'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${entry?.favorite ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                        {entry?.favorite ? 'Favorited' : 'Favorite'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEntry(movie.id, {
                            status: entry?.status === 'watched' ? 'watchlist' : 'watched',
                          })
                        }
                        className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent-strong px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        {entry?.status === 'watched' ? 'Watched' : 'Mark watched'}
                      </button>
                    </div>

                    <div className="pt-2">
                      <label htmlFor="detail-rating" className="block text-xs text-muted">
                        Personal rating
                      </label>
                      <select
                        id="detail-rating"
                        value={entry?.rating ?? ''}
                        onChange={(e) =>
                          onUpdateEntry(movie.id, {
                            rating: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="mt-1 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-xs tabular-nums text-ink dark:border-white/12"
                      >
                        <option value="">Unrated</option>
                        {Array.from(
                          { length: LIBRARY_CONFIG.ratingMax - LIBRARY_CONFIG.ratingMin + 1 },
                          (_, i) => LIBRARY_CONFIG.ratingMax - i,
                        ).map((n) => (
                          <option key={n} value={n}>
                            {n} / 10
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="pt-2">
                      <label htmlFor="detail-notes" className="block text-xs text-muted">
                        Personal note
                      </label>
                      <textarea
                        id="detail-notes"
                        rows={2}
                        maxLength={LIBRARY_CONFIG.notesMaxLength}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        onBlur={() => {
                          if (entry || noteDraft.trim()) {
                            onUpdateEntry(movie.id, { notes: noteDraft.trim() });
                          }
                        }}
                        placeholder="Private notes, saved when you leave the field"
                        className="mt-1 w-full rounded-lg border border-black/12 bg-surface-raised px-3 py-2 text-xs text-ink dark:border-white/12"
                      />
                    </div>
                  </div>
                </div>

                {customLists.length > 0 && (
                  <div className="rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10">
                    <h3 className="font-display text-sm font-bold text-ink">Add to custom list</h3>
                    <div className="mt-3 space-y-2">
                      {customLists.map((list) => {
                        const included = list.movieIds.includes(movie.id);
                        return (
                          <button
                            key={list.id}
                            type="button"
                            aria-pressed={included}
                            onClick={() => onToggleInList(list.id, movie.id)}
                            className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 text-xs transition-colors ${
                              included
                                ? 'border-accent bg-accent/10 text-ink'
                                : 'border-black/10 text-muted hover:border-black/25 dark:border-white/10'
                            }`}
                          >
                            <span className="truncate">{list.name}</span>
                            <Bookmark
                              className={`h-4 w-4 shrink-0 ${included ? 'fill-accent text-accent' : ''}`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10">
                <h3 className="font-display text-base font-bold text-ink">Keep track of this film</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Sign in to save it to your library, mark what you watch, and add private notes.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-lg bg-accent-strong px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover"
                >
                  Sign in to save
                </button>
              </div>
            )}

            {/* Where to watch */}
            <div className="rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10">
              <h3 className="font-display text-sm font-bold text-ink">Where to watch</h3>
              {validStreamingLinks.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {validStreamingLinks.map((link) => (
                    <a
                      key={link.platform}
                      href={link.safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-black/10 px-3 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent-fg dark:border-white/10"
                    >
                      <span>{link.platform}</span>
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  No streaming links for this title yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
