import { Film } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Movie } from '../types/movie';
import { sanitizeExternalUrl } from '../utils/validation';

interface PosterArtProps {
  movie: Movie;
  variant?: 'poster' | 'hero' | 'banner';
  compact?: boolean;
  /** Background-only rendering: solid surface, no fallback text (use when an overlay provides its own title). */
  decorative?: boolean;
  className?: string;
}

export function PosterArt({ movie, variant = 'poster', compact = false, decorative = false, className = '' }: PosterArtProps) {
  const rawUrl = variant === 'hero' || variant === 'banner' ? movie.backdropImage || movie.posterImage : movie.posterImage;
  const safeSrc = sanitizeExternalUrl(rawUrl);
  const [imgFailed, setImgFailed] = useState(false);

  // A reused PosterArt instance (spotlight rotation, similar-title switching)
  // must retry the new image instead of keeping a previous failure sticky.
  useEffect(() => {
    setImgFailed(false);
  }, [safeSrc]);

  if (safeSrc && !imgFailed) {
    return (
      <img
        src={safeSrc}
        alt={`${movie.title} artwork`}
        referrerPolicy="no-referrer"
        loading={variant === 'poster' ? 'lazy' : 'eager'}
        decoding="async"
        fetchPriority={variant === 'poster' ? 'auto' : 'high'}
        onError={() => setImgFailed(true)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden select-none bg-surface-raised text-ink ${
        compact ? 'p-2' : 'p-4'
      } ${className}`}
    >
      {decorative ? null : (
        <>
          <div className="relative z-10 flex items-center gap-1.5 pr-9 text-[11px] font-mono tabular-nums tracking-wide opacity-75">
            <span>{movie.year}</span>
            {!compact && (
              <>
                <span aria-hidden="true">·</span>
                <span>{movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'}</span>
              </>
            )}
          </div>
          <div className="relative z-10">
            <Film className="mb-2 h-6 w-6 text-accent" aria-hidden="true" />
            {!compact && (
              <p
                className="mb-1 text-[11px] opacity-65 truncate"
                style={{ letterSpacing: '0.06em' }}
              >
                {movie.originalTitle}
              </p>
            )}
            <p
              className={`font-display font-semibold leading-tight tracking-tight ${
                variant === 'hero' || variant === 'banner'
                  ? 'text-2xl sm:text-3xl max-w-md'
                  : compact
                    ? 'text-[10px] leading-[1.15] line-clamp-4 break-words [overflow-wrap:anywhere]'
                    : 'text-lg line-clamp-3'
              }`}
            >
              {movie.title}
            </p>
            {!compact && (
              <p className="mt-2 text-[11px] opacity-70 truncate">
                {movie.production}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
