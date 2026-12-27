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

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-black/10 bg-[#e8e5df] dark:border-white/10 dark:bg-[#15181e]">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="block h-full w-full text-left focus-visible:outline-offset-[-2px]"
          aria-label={`View details for ${movie.title}`}
        >
          <div className="h-full w-full transition-transform duration-200 ease-out group-hover:scale-[1.03]">
            <PosterArt movie={movie} variant="poster" />
          </div>
          {movie.posterImage && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickToggle(movie);
          }}
          aria-label={isSaved ? `Remove ${movie.title} from library` : `Save ${movie.title} to watchlist`}
          className={`absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-md border backdrop-blur-sm transition-colors duration-150 ${
            isSaved
              ? 'border-[#e5484d] bg-[#e5484d] text-white'
              : 'border-white/25 bg-black/55 text-white hover:bg-black/80'
          }`}
        >
          {isSaved ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
        </button>

        {typeof matchScore === 'number' && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 font-mono text-xs font-medium tabular-nums text-white drop-shadow-sm">
            {matchScore}% match
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="text-left font-display text-[15px] font-semibold leading-snug text-[#141518] transition-colors hover:text-[#e5484d] dark:text-[#f5f3ee] dark:hover:text-[#ff6b6f] line-clamp-1"
        >
          {movie.title}
        </button>
        <div className="flex items-center gap-1.5 text-xs text-[#5d626b] dark:text-[#9ba1a6] font-mono tabular-nums">
          <span>{movie.year}</span>
          <span aria-hidden="true">·</span>
          <span>{movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-[#141518] dark:text-[#f5f3ee]">
            <Star className="h-3 w-3 fill-[#d9a441] text-[#d9a441]" aria-hidden="true" />
            {movie.score.toFixed(1)}
          </span>
        </div>
        <p className="text-xs text-[#696f78] dark:text-[#868d96] truncate">
          {matchReason ? matchReason : `${movie.genres.slice(0, 2).join(' · ')} · ${movie.production}`}
        </p>
      </div>
    </article>
  );
}
