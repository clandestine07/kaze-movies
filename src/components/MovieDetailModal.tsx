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
  user: UserAccount;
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
    const rec = recommendForProfile([movie], tasteProfile, {}, { limit: 1 });
    return rec[0]?.match ?? null;
  }, [movie, tasteProfile]);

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

  async function handleReviewSubmit(e: FormEvent) {
    e.preventDefault();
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
    <div
      className="modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-panel-in relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-black/10 bg-[#faf9f6] shadow-2xl outline-none dark:border-white/12 dark:bg-[#111318]"
      >
        {/* Banner Header */}
        <div className="relative h-60 w-full overflow-hidden sm:h-72">
          <PosterArt movie={movie} variant="banner" decorative />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/45 to-black/25" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail view"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
            <p className="font-mono text-xs tabular-nums text-white/80">
              {movie.year} · {movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'} · {movie.production}
            </p>
            <h2
              id="detail-modal-title"
              className="mt-1 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              {movie.title}
            </h2>
            <p className="mt-1 text-xs text-white/70">
              {movie.originalTitle} · Directed by {movie.director}{movie.certification ? ` · ${movie.certification}` : ''}
            </p>
          </div>
        </div>

        {/* Body Content */}
        <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-12">
          {/* Left Main Column */}
          <div className="space-y-7 lg:col-span-8">
            <div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#141518] dark:text-[#f5f3ee]">
                  <Star className="h-4 w-4 fill-[#d9a441] text-[#d9a441]" aria-hidden="true" />
                  {movie.score.toFixed(1)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{movie.genres.join(' · ')}</span>
                <span aria-hidden="true">·</span>
                <span>{movie.source}</span>
              </div>
              <p className="mt-4 text-[15px] leading-relaxed text-[#2f333a] dark:text-[#d0d4da]">
                {movie.overview}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-[#5d626b] dark:text-[#9ba1a6]">
                {movie.editorialNote}
              </p>
            </div>

            {/* Why It Matches */}
            {matchInfo && (
              <div className="rounded-xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161920]">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#141518] dark:text-[#f5f3ee]">
                    Your Taste Match
                  </h3>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#e5484d]">
                    {matchInfo.total}%
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
                  {matchInfo.reasons.join(' · ')}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-4 font-mono text-[11px] tabular-nums">
                  {[
                    { label: 'Themes', val: matchInfo.themeScore, color: '#e5484d' },
                    { label: 'Tone', val: matchInfo.toneScore, color: '#d9a441' },
                    { label: 'Pacing', val: matchInfo.pacingScore, color: '#6e8ca0' },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="flex justify-between text-[#5d626b] dark:text-[#9ba1a6]">
                        <span>{m.label}</span>
                        <span>{m.val}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-black/8 dark:bg-white/10">
                        <div className="h-full rounded-full" style={{ width: `${m.val}%`, backgroundColor: m.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Reviews Section */}
            <div>
              <h3 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Community Reviews ({movieReviews.length})
              </h3>

              <form onSubmit={handleReviewSubmit} className="mt-4 rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs">
                    <label htmlFor="review-rating" className="font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                      Your score:
                    </label>
                    <select
                      id="review-rating"
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="rounded-md border border-black/12 bg-white px-2.5 py-1 font-mono text-xs text-[#141518] dark:border-white/12 dark:bg-[#1e222b] dark:text-[#f5f3ee]"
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
                  <label className="inline-flex items-center gap-2 text-xs text-[#5d626b] dark:text-[#9ba1a6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewSpoilers}
                      onChange={(e) => setReviewSpoilers(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#e5484d]"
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
                  placeholder="Share what stood out—direction, pacing, score, or character writing..."
                  className="mt-3 w-full rounded-lg border border-black/12 bg-white px-3 py-2 text-sm text-[#141518] placeholder:text-[#7c828b] disabled:opacity-60 dark:border-white/12 dark:bg-[#111318] dark:text-[#f5f3ee]"
                />
                {reviewError && (
                  <p role="alert" className="mt-2 text-xs text-[#e5484d] dark:text-[#ff8c90]">
                    {reviewError}
                  </p>
                )}
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[11px] text-[#696f78] dark:text-[#868d96]">
                    Posting as {user.name}
                  </span>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="inline-flex h-9 items-center rounded-md bg-[#e5484d] px-4 text-xs font-semibold text-white hover:bg-[#cf393e] disabled:opacity-60"
                  >
                    {submittingReview ? 'Posting…' : 'Post review'}
                  </button>
                </div>
              </form>

              <div className="mt-4 space-y-3">
                {movieReviews.length === 0 ? (
                  <p className="text-xs text-[#696f78] dark:text-[#868d96]">
                    No reviews yet. Be the first to share your thoughts.
                  </p>
                ) : (
                  movieReviews.map((rev) => {
                    const hidden = rev.containsSpoilers && !revealedSpoilers.has(rev.id);
                    return (
                      <div
                        key={rev.id}
                        className="rounded-xl border border-black/8 bg-white p-4 dark:border-white/8 dark:bg-[#161920]"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#141518] dark:text-[#f5f3ee]">
                            {rev.authorName}
                          </span>
                          <span className="font-mono tabular-nums text-[#d9a441]">
                            ★ {rev.rating}/10
                          </span>
                        </div>
                        {hidden ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedSpoilers((prev) => new Set(prev).add(rev.id))
                            }
                            className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-black/12 px-3 py-1.5 text-xs font-medium text-[#5d626b] hover:text-[#141518] dark:border-white/12 dark:text-[#9ba1a6] dark:hover:text-[#f5f3ee]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Spoiler hidden — reveal review
                          </button>
                        ) : (
                          <p className="mt-2 text-xs leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
                            {rev.body}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Similar Titles */}
            <div>
              <h3 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Because you’re viewing {movie.title}
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {similarTitles.map(({ movie: sim, match }) => (
                  <button
                    key={sim.id}
                    type="button"
                    onClick={() => onSelectMovie(sim)}
                    className="group text-left"
                  >
                    <div className="aspect-[3/4] overflow-hidden rounded-lg border border-black/10 dark:border-white/10">
                      <div className="h-full w-full transition-transform duration-200 group-hover:scale-[1.03]">
                        <PosterArt movie={sim} variant="poster" />
                      </div>
                    </div>
                    <p className="mt-2 text-xs font-semibold text-[#141518] group-hover:text-[#e5484d] dark:text-[#f5f3ee] truncate">
                      {sim.title}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                      {match.total}% match
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Action Sidebar */}
          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161920]">
              <h3 className="font-display text-base font-bold text-[#141518] dark:text-[#f5f3ee]">
                Track Progress
              </h3>

              <div className="mt-3 space-y-3">
                <label htmlFor="detail-status" className="block text-xs text-[#5d626b] dark:text-[#9ba1a6]">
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
                  className="h-10 w-full rounded-lg border border-black/12 bg-white px-3 text-xs font-medium text-[#141518] dark:border-white/12 dark:bg-[#1e222b] dark:text-[#f5f3ee]"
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
                    className={`inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      entry?.favorite
                        ? 'border-[#e5484d] bg-[#e5484d]/10 text-[#e5484d]'
                        : 'border-black/12 text-[#141518] hover:bg-black/5 dark:border-white/12 dark:text-[#f5f3ee]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${entry?.favorite ? 'fill-current' : ''}`} />
                    {entry?.favorite ? 'Favorited' : 'Favorite'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEntry(movie.id, {
                        status: entry?.status === 'watched' ? 'watchlist' : 'watched',
                      })
                    }
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-[#e5484d] text-xs font-semibold text-white hover:bg-[#cf393e]"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {entry?.status === 'watched' ? 'Watched' : 'Mark watched'}
                  </button>
                </div>

                <div className="pt-2">
                  <label htmlFor="detail-rating" className="block text-xs text-[#5d626b] dark:text-[#9ba1a6]">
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
                    className="mt-1 h-10 w-full rounded-lg border border-black/12 bg-white px-3 font-mono text-xs text-[#141518] dark:border-white/12 dark:bg-[#1e222b] dark:text-[#f5f3ee]"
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
                  <label htmlFor="detail-notes" className="block text-xs text-[#5d626b] dark:text-[#9ba1a6]">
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
                    placeholder="Saved privately on blur..."
                    className="mt-1 w-full rounded-lg border border-black/12 bg-white px-3 py-2 text-xs text-[#141518] dark:border-white/12 dark:bg-[#1e222b] dark:text-[#f5f3ee]"
                  />
                </div>
              </div>
            </div>

            {/* Custom Lists */}
            {customLists.length > 0 && (
              <div className="rounded-xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161920]">
                <h3 className="font-display text-sm font-bold text-[#141518] dark:text-[#f5f3ee]">
                  Add to Custom List
                </h3>
                <div className="mt-3 space-y-2">
                  {customLists.map((list) => {
                    const included = list.movieIds.includes(movie.id);
                    return (
                      <button
                        key={list.id}
                        type="button"
                        onClick={() => onToggleInList(list.id, movie.id)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                          included
                            ? 'border-[#e5484d] bg-[#e5484d]/10 text-[#141518] dark:text-[#f5f3ee]'
                            : 'border-black/10 text-[#5d626b] hover:border-black/25 dark:border-white/10 dark:text-[#9ba1a6]'
                        }`}
                      >
                        <span className="truncate">{list.name}</span>
                        <Bookmark className={`h-3.5 w-3.5 shrink-0 ${included ? 'fill-[#e5484d] text-[#e5484d]' : ''}`} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Where to Watch */}
            <div className="rounded-xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161920]">
              <h3 className="font-display text-sm font-bold text-[#141518] dark:text-[#f5f3ee]">
                Where to Watch
              </h3>
              <div className="mt-3 space-y-2">
                {movie.streaming.map((link) => {
                  const safeUrl = resolveWatchUrl(link.url, movie.title);
                  if (!safeUrl) return null;
                  return (
                    <a
                      key={link.platform}
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg border border-black/10 px-3 py-2 text-xs font-medium text-[#141518] transition-colors hover:border-[#e5484d] hover:text-[#e5484d] dark:border-white/10 dark:text-[#f5f3ee]"
                    >
                      <span>{link.platform}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
