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
  /** Overrides the variant default (poster=lazy, hero/banner=eager). Use lazy for below-the-fold hero-variant art. */
  loading?: 'lazy' | 'eager';
  className?: string;
}

const TMDB_SIZE_SEGMENT = /\/w\d+\//;

/** Derives responsive TMDB candidates from a sized image URL (e.g. /w500/ -> /w185/, /w342/). Non-TMDB URLs pass through unchanged. */
function responsiveImage(
  src: string,
  widths: number[],
  defaultWidth: number,
  sizes: string,
): { src: string; srcSet?: string; sizes?: string } {
  if (!TMDB_SIZE_SEGMENT.test(src)) return { src };
  const urlFor = (w: number) => src.replace(TMDB_SIZE_SEGMENT, `/w${w}/`);
  return {
    src: urlFor(defaultWidth),
    srcSet: widths.map((w) => `${urlFor(w)} ${w}w`).join(', '),
    sizes,
  };
}

export function PosterArt({ movie, variant = 'poster', compact = false, decorative = false, loading, className = '' }: PosterArtProps) {
  const rawUrl = variant === 'hero' || variant === 'banner' ? movie.backdropImage || movie.posterImage : movie.posterImage;
  const safeSrc = sanitizeExternalUrl(rawUrl);
  const isHeroLike = variant === 'hero' || variant === 'banner';
  const imgLoading = loading ?? (variant === 'poster' ? 'lazy' : 'eager');
  const responsive = safeSrc
    ? responsiveImage(
        safeSrc,
        isHeroLike ? [780, 1280] : [185, 342, 500],
        isHeroLike ? 780 : 342,
        compact
          ? '56px'
          : isHeroLike
            ? variant === 'banner'
              ? '(max-width: 767px) 100vw, 896px'
              : '(max-width: 1023px) 100vw, 760px'
            : '(max-width: 639px) 45vw, (max-width: 1023px) 30vw, 250px',
      )
    : { src: '' };
  const [imgFailed, setImgFailed] = useState(false);

  // A reused PosterArt instance (spotlight rotation, similar-title switching)
  // must retry the new image instead of keeping a previous failure sticky.
  useEffect(() => {
    setImgFailed(false);
  }, [safeSrc]);

  if (safeSrc && !imgFailed) {
    return (
      <img
        src={responsive.src}
        srcSet={responsive.srcSet}
        sizes={responsive.sizes}
        alt={`${movie.title} artwork`}
        width={isHeroLike ? 1280 : 500}
        height={isHeroLike ? 720 : 750}
        referrerPolicy="no-referrer"
        loading={imgLoading}
        decoding="async"
        fetchPriority={imgLoading === 'lazy' ? 'auto' : 'high'}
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
          {!compact && (
            <div className="relative z-10 flex items-center gap-2 pr-9 text-[11px] tabular-nums opacity-75">
              <span>{movie.year}</span>
              <span>{movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'}</span>
            </div>
          )}
          <div
            className={
              compact
                ? 'relative z-10 flex h-full flex-col justify-end'
                : 'relative z-10'
            }
          >
            <Film
              className={compact ? 'mb-1 h-4 w-4 text-accent' : 'mb-2 h-6 w-6 text-accent'}
              aria-hidden="true"
            />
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
                    ? 'text-[10px] leading-[1.15] line-clamp-3 break-words [overflow-wrap:anywhere]'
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
