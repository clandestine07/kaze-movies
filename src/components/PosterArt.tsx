import { useEffect, useState } from 'react';
import type { Movie } from '../types/movie';
import { sanitizeExternalUrl } from '../utils/validation';

function MotifSvg({
  motif,
  accent,
  ink,
}: {
  motif: Movie['palette']['motif'];
  accent: string;
  ink: string;
}) {
  const strokeColor = accent;
  const muted = ink;
  switch (motif) {
    case 'arch':
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <path d="M55 320V165a65 65 0 0 1 130 0v155" fill="none" stroke={strokeColor} strokeWidth="1.5" />
          <path d="M80 320V168a40 40 0 0 1 80 0v152" fill="none" stroke={muted} strokeOpacity="0.35" strokeWidth="1" />
          <circle cx="120" cy="110" r="20" fill={strokeColor} fillOpacity="0.22" />
        </svg>
      );
    case 'circle':
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <circle cx="120" cy="135" r="78" fill="none" stroke={strokeColor} strokeWidth="1.5" />
          <circle cx="120" cy="135" r="52" fill={strokeColor} fillOpacity="0.14" />
          <line x1="20" y1="135" x2="220" y2="135" stroke={muted} strokeOpacity="0.3" strokeWidth="1" />
        </svg>
      );
    case 'horizon':
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <circle cx="120" cy="150" r="46" fill={strokeColor} fillOpacity="0.26" />
          <line x1="0" y1="190" x2="240" y2="190" stroke={strokeColor} strokeWidth="1.5" />
          <line x1="0" y1="208" x2="240" y2="208" stroke={muted} strokeOpacity="0.25" strokeWidth="1" />
          <line x1="0" y1="228" x2="240" y2="228" stroke={muted} strokeOpacity="0.16" strokeWidth="1" />
        </svg>
      );
    case 'grid':
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
          {[60, 120, 180].map((x) => (
            <line key={x} x1={x} y1="0" x2={x} y2="320" stroke={muted} strokeOpacity="0.22" strokeWidth="1" />
          ))}
          {[80, 160, 240].map((y) => (
            <line key={y} x1="0" y1={y} x2="240" y2={y} stroke={muted} strokeOpacity="0.22" strokeWidth="1" />
          ))}
          <rect x="60" y="80" width="60" height="80" fill={strokeColor} fillOpacity="0.2" />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <path d="M-20 180 Q60 120 120 175 T260 165" fill="none" stroke={strokeColor} strokeWidth="1.5" />
          <path d="M-20 205 Q60 145 120 200 T260 190" fill="none" stroke={muted} strokeOpacity="0.35" strokeWidth="1" />
          <path d="M-20 230 Q60 170 120 225 T260 215" fill="none" stroke={muted} strokeOpacity="0.2" strokeWidth="1" />
        </svg>
      );
    case 'peaks':
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <polyline points="0,250 72,118 135,205 182,135 240,245" fill="none" stroke={strokeColor} strokeWidth="1.5" />
          <polyline points="0,275 95,165 165,240 240,180" fill="none" stroke={muted} strokeOpacity="0.28" strokeWidth="1" />
        </svg>
      );
    case 'lantern':
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <line x1="120" y1="0" x2="120" y2="80" stroke={muted} strokeOpacity="0.4" strokeWidth="1" />
          <rect x="86" y="80" width="68" height="104" rx="34" fill={strokeColor} fillOpacity="0.2" stroke={strokeColor} strokeWidth="1.5" />
          <line x1="86" y1="115" x2="154" y2="115" stroke={strokeColor} strokeOpacity="0.4" strokeWidth="1" />
          <line x1="86" y1="149" x2="154" y2="149" stroke={strokeColor} strokeOpacity="0.4" strokeWidth="1" />
        </svg>
      );
    case 'prism':
    default:
      return (
        <svg viewBox="0 0 240 320" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <polygon points="120,62 204,218 36,218" fill={strokeColor} fillOpacity="0.14" stroke={strokeColor} strokeWidth="1.5" />
          <line x1="120" y1="62" x2="120" y2="218" stroke={muted} strokeOpacity="0.28" strokeWidth="1" />
        </svg>
      );
  }
}

interface PosterArtProps {
  movie: Movie;
  variant?: 'poster' | 'hero' | 'banner';
  compact?: boolean;
  /** Background-only rendering: gradient + motif, no fallback text (use when an overlay provides its own title). */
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
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden select-none ${
        compact ? 'p-2' : 'p-4'
      } ${className}`}
      style={{
        background: `linear-gradient(155deg, ${movie.palette.bgFrom} 0%, ${movie.palette.bgTo} 100%)`,
        color: movie.palette.ink,
      }}
    >
      <MotifSvg motif={movie.palette.motif} accent={movie.palette.accent} ink={movie.palette.ink} />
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
