import { Dna, Download, Share2 } from 'lucide-react';
import { useState } from 'react';
import { APP_CONFIG, FEATURES_CONFIG } from '../config/app.config';
import type { AiTasteDnaResponse } from '../types/ai';
import type { LibraryEntry } from '../types/movie';
import { requestAiTasteDna } from '../utils/api';

interface TasteDnaPanelProps {
  library: Record<string, LibraryEntry>;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cursorY);
    cursorY += lineHeight;
  }
  return cursorY;
}

function downloadTasteDnaCard(dna: AiTasteDnaResponse) {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const rootStyles = getComputedStyle(document.documentElement);
  const token = (name: string) => rootStyles.getPropertyValue(name).trim();
  ctx.fillStyle = token('--kaze-surface');
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = token('--kaze-accent');
  ctx.beginPath();
  ctx.arc(width - 140, 120, 220, 0, Math.PI * 2);
  ctx.globalAlpha = 0.22;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = token('--kaze-ink');
  ctx.font = '600 28px sans-serif';
  ctx.fillText(`${APP_CONFIG.name} Taste DNA`, 64, 84);
  ctx.font = '700 64px sans-serif';
  let y = wrapText(ctx, dna.archetypeName, 64, 170, width - 128, 74);
  ctx.font = '400 30px sans-serif';
  ctx.fillStyle = token('--kaze-faint');
  y = wrapText(ctx, dna.headline, 64, y + 16, width - 128, 40);

  ctx.font = '600 24px sans-serif';
  ctx.fillStyle = token('--kaze-ink');
  for (const trait of dna.traits.slice(0, 4)) {
    y += 18;
    ctx.font = '700 24px sans-serif';
    ctx.fillText(trait.label, 64, y);
    ctx.font = '400 22px sans-serif';
    ctx.fillStyle = token('--kaze-ink-soft');
    y = wrapText(ctx, trait.description, 64, y + 28, width - 128, 30);
    ctx.fillStyle = token('--kaze-ink');
  }

  const statsLine = [
    `${dna.stats.totalTitles} titles`,
    `${dna.stats.watchedCount} completed`,
    dna.stats.avgUserRating !== null ? `${dna.stats.avgUserRating.toFixed(1)} avg rating` : null,
    dna.stats.topGenres.length ? dna.stats.topGenres.slice(0, 3).map((g) => g.name).join(', ') : null,
  ]
    .filter(Boolean)
    .join('   |   ');
  ctx.font = '400 22px sans-serif';
  ctx.fillStyle = token('--kaze-muted');
  wrapText(ctx, statsLine, 64, height - 92, width - 128, 30);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kaze-taste-dna.png';
    link.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

export function TasteDnaPanel({ library }: TasteDnaPanelProps) {
  const [dna, setDna] = useState<AiTasteDnaResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [shared, setShared] = useState(false);

  if (!FEATURES_CONFIG.aiTasteDnaEnabled) return null;

  const tracked = Object.keys(library).length;

  async function handleGenerate() {
    if (loading) return;
    setLoading(true);
    setError(null);
    setShared(false);
    const res = await requestAiTasteDna();
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDna(res.data);
  }

  async function handleShare() {
    if (!dna) return;
    const text = `${APP_CONFIG.name} Taste DNA: ${dna.archetypeName}. ${dna.headline}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${APP_CONFIG.name} Taste DNA`, text });
      } else {
        await navigator.clipboard.writeText(text);
        setShared(true);
      }
    } catch {
      // User dismissed the share sheet; nothing to do.
    }
  }

  return (
    <div className="rounded-xl border border-accent/30 bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Dna className="h-5 w-5 shrink-0 text-accent-fg" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-ink">Your Taste DNA card</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || tracked < 3}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-accent-strong px-3.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover disabled:opacity-50"
          >
            <Dna className="h-4 w-4" aria-hidden="true" />
            {loading ? 'Generating…' : dna ? 'Regenerate' : 'Generate my card'}
          </button>
          {dna && (
            <>
              <button
                type="button"
                onClick={() => downloadTasteDnaCard(dna)}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-black/15 px-3 text-xs font-medium text-ink transition-colors hover:border-black/35 dark:border-white/20"
              >
                <Download className="h-4 w-4" aria-hidden="true" /> Download
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-black/15 px-3 text-xs font-medium text-ink transition-colors hover:border-black/35 dark:border-white/20"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" /> {shared ? 'Copied!' : 'Share'}
              </button>
            </>
          )}
        </div>
      </div>

      {tracked < 3 && (
        <p className="mt-2 text-xs text-faint">
          Track and rate at least 3 titles first, then your Taste DNA becomes much sharper.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-fg"
        >
          {error}
        </p>
      )}

      {dna ? (
        <div className="mt-5" aria-live="polite">
          <p className="font-display text-2xl font-bold text-ink">{dna.archetypeName}</p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">{dna.headline}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {dna.traits.map((trait) => (
              <div key={trait.label} className="rounded-lg bg-surface/70 p-3 dark:bg-white/[0.04]">
                <p className="text-sm font-semibold text-ink">{trait.label}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">{trait.description}</p>
              </div>
            ))}
          </div>
          {dna.comfortPicks.length > 0 && (
            <p className="mt-4 text-xs text-muted">
              Comfort picks: {dna.comfortPicks.map((a) => a.title).join(', ')}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] tabular-nums text-faint">
            <span>{dna.stats.totalTitles} titles</span>
            <span>{dna.stats.watchedCount} completed</span>
            <span>
              {dna.stats.avgUserRating !== null
                ? `${dna.stats.avgUserRating.toFixed(1)} avg rating`
                : 'no ratings yet'}
            </span>
            {dna.stats.topGenres.length > 0 && (
              <span>{dna.stats.topGenres.slice(0, 3).map((g) => g.name).join(', ')}</span>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">
          A shareable personality card built from your real library statistics, written by AI.
        </p>
      )}
    </div>
  );
}
