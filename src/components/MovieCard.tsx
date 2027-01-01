import { Bookmark, Check, Star } from 'lucide-react';
import type { Movie, LibraryEntry } from '../types/movie';
import { PosterArt } from './PosterArt';

interface MovieCardProps {
  movie: Movie;
  libraryEntry?: LibraryEntry;
  matchScore?: number;
  matchReason?: string;
  onSelect: (movie: Movie) => void;
  onQuickToggle: (movie: Movie) => void;
}

export function MovieCard({
  movie,
  libraryEntry,
  matchScore,
  matchReason,
  onSelect,
  onQuickToggle,
}: MovieCardProps) {
  const isSaved = Boolean(libraryEntry);
  const kazeNote = movie.isLiveResult
    ? movie.genres.slice(0, 2).join(' / ') || 'Film'
    : movie.editorialNote.trim();

  return (
    <article className="flex flex-col">
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-black/10 bg-surface dark:border-white/10">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="block h-full w-full text-left"
          aria-label={`View details for ${movie.title}`}
        >
          <PosterArt movie={movie} variant="poster" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickToggle(movie);
          }}
          aria-pressed={isSaved}
          aria-label={isSaved ? `Remove ${movie.title} from library` : `Save ${movie.title} to watchlist`}
          className={`absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-md border backdrop-blur-sm transition-colors ${
            isSaved
              ? 'border-accent-strong bg-accent-strong text-white'
              : 'border-white/25 bg-black/55 text-white hover:bg-black/80'
          }`}
        >
          {isSaved ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Bookmark className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {typeof matchScore === 'number' && (
          <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium tabular-nums text-white">
            {matchScore}% match
          </div>
        )}
      </div>

      <div className="mt-2.5 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="-my-1 inline-flex min-h-11 items-center py-1 text-left font-display text-[15px] font-semibold leading-snug line-clamp-1 text-ink transition-colors hover:text-accent-hover"
        >
          {movie.title}
        </button>
        <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-muted">
          <span className="tabular-nums">{movie.year}</span>
          <span>{movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'}</span>
          <span className="inline-flex items-center gap-1 text-ink">
            <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
            <span className="sr-only">Catalog score</span>
            <span className="tabular-nums">{movie.score.toFixed(1)}</span>
          </span>
        </div>
        <p className="border-l-2 border-accent/70 pl-2 text-xs leading-snug text-ink-soft line-clamp-2">
          <span className="sr-only">Kaze note: </span>
          {kazeNote}
        </p>
        {matchReason && (
          <p className="text-[11px] leading-snug text-muted line-clamp-2">{matchReason}</p>
        )}
      </div>
    </article>
  );
}
