import { Compass, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AI_UI_CONFIG } from '../config/app.config';
import type { Movie } from '../types/movie';
import type { AiPlanStep, AiTastePilotResponse } from '../types/ai';
import { requestAiTastePilotPlan } from '../utils/api';
import { PosterArt } from './PosterArt';

interface TastePilotPanelProps {
  catalog?: Movie[];
  onSelectMovie: (movie: Movie) => void;
}

const MOOD_OPTIONS = ['', 'relaxed', 'cozy', 'excited', 'thoughtful', 'intense'];
const ENERGY_OPTIONS = ['low', 'normal', 'high'];
const AVOID_OPTIONS = ['sad endings', 'filler', 'spoilers', 'too long', 'childish'];
const FEEDBACK_OPTIONS: { id: string; label: string; avoid: string[] }[] = [
  { id: 'perfect', label: 'Perfect', avoid: [] },
  { id: 'too-slow', label: 'Too slow', avoid: ['slow pacing'] },
  { id: 'too-sad', label: 'Too sad', avoid: ['sad endings', 'heavy tone'] },
];

function formatMinutes(minutes: number): string {
  return minutes >= 60 ? `${minutes / 60}h` : `${minutes}m`;
}

function PlanStepCard({
  step,
  label,
  onSelectMovie,
}: {
  step: AiPlanStep;
  label: string;
  onSelectMovie: (movie: Movie) => void;
}) {
  const approxMinutes = step.movie.runtimeMin;
  return (
    <div className="flex gap-4 rounded-xl border border-black/10 bg-surface p-4 dark:border-white/10">
      <button
        type="button"
        onClick={() => onSelectMovie(step.movie)}
        aria-label={`Open ${step.movie.title}`}
        className="aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-md border border-black/10 dark:border-white/10"
      >
        <PosterArt movie={step.movie} variant="poster" compact />
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-accent-fg">{label}</p>
        <button
          type="button"
          onClick={() => onSelectMovie(step.movie)}
          className="mt-0.5 flex min-h-11 max-w-full items-center truncate text-left font-display text-base font-bold text-ink transition-colors hover:text-accent-hover"
        >
          {step.movie.title}
        </button>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs tabular-nums text-muted">
          <span>{step.movie.year}</span>
          <span>{approxMinutes > 0 ? `~${approxMinutes} min` : 'Runtime unknown'}</span>
          <span>{step.confidence}% match</span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{step.reason}</p>
      </div>
    </div>
  );
}

export function TastePilotPanel({ catalog = [], onSelectMovie }: TastePilotPanelProps) {
  const catalogById = useMemo(() => new Map(catalog.map((a) => [a.id, a])), [catalog]);
  const hydrateStep = (step: AiPlanStep): AiPlanStep => ({
    ...step,
    movie: catalogById.get(step.movie.id) ?? step.movie,
  });
  const [minutes, setMinutes] = useState(60);
  const [mood, setMood] = useState('');
  const [energy, setEnergy] = useState('normal');
  const [avoid, setAvoid] = useState<string[]>([]);
  const [prompt, setPrompt] = useState('');
  const [feedbackAvoid, setFeedbackAvoid] = useState<string[]>([]);
  const [plan, setPlan] = useState<AiTastePilotResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function toggleAvoid(value: string) {
    setAvoid((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));
  }

  async function handlePlan() {
    if (loading) return;
    setLoading(true);
    setError(null);
    const res = await requestAiTastePilotPlan({
      minutes,
      mood: mood || undefined,
      energy,
      avoid,
      prompt: prompt.trim() || undefined,
      feedbackAvoid,
    });
    setLoading(false);
    if (!res.ok) {
      setPlan(null);
      setError(res.error);
      return;
    }
    setPlan(res.data);
  }

  return (
    <div className="mt-8 space-y-6">
      <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 shrink-0 text-accent-fg" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-ink">
            TastePilot: plan my watch session
          </h2>
        </div>
        <p className="mt-1 text-sm text-muted">
          Tell TastePilot your time and mood. It builds tonight&apos;s plan from your taste profile
          and library.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <p className="text-xs font-medium text-ink-soft">Free time</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {AI_UI_CONFIG.timeOptionsMinutes.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMinutes(option)}
                  aria-pressed={minutes === option}
                  className={`min-h-11 rounded-full px-4 text-xs font-medium transition-colors ${
                    minutes === option
                      ? 'bg-accent-strong text-white'
                      : 'border border-black/15 text-ink-soft hover:border-black/30 dark:border-white/20'
                  }`}
                >
                  {formatMinutes(option)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tp-mood" className="text-xs font-medium text-ink-soft">
                Mood
              </label>
              <select
                id="tp-mood"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-2.5 text-sm text-ink dark:border-white/12"
              >
                {MOOD_OPTIONS.map((option) => (
                  <option key={option || 'any'} value={option}>
                    {option ? option[0].toUpperCase() + option.slice(1) : 'Any mood'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tp-energy" className="text-xs font-medium text-ink-soft">
                Energy
              </label>
              <select
                id="tp-energy"
                value={energy}
                onChange={(e) => setEnergy(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-2.5 text-sm text-ink dark:border-white/12"
              >
                {ENERGY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option[0].toUpperCase() + option.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-ink-soft">Avoid</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {AVOID_OPTIONS.map((option) => {
                const active = avoid.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => toggleAvoid(option)}
                    aria-pressed={active}
                    className={`min-h-11 rounded-full px-4 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-ink text-bg'
                        : 'border border-black/15 text-ink-soft hover:border-black/30 dark:border-white/20'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="tp-prompt" className="text-xs font-medium text-ink-soft">
              Describe tonight (optional)
            </label>
            <textarea
              id="tp-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={AI_UI_CONFIG.promptMaxLength}
              rows={2}
              placeholder="e.g. Stressed after work, want something calm but not childish"
              className="mt-1.5 w-full rounded-lg border border-black/12 bg-surface-raised px-3 py-2 text-sm text-ink dark:border-white/12"
            />
            <p className="mt-1 text-right text-[11px] tabular-nums text-faint">
              {prompt.length}/{AI_UI_CONFIG.promptMaxLength}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePlan}
          disabled={loading}
          className="mt-2 inline-flex h-11 items-center gap-2 rounded-lg bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover disabled:opacity-60"
        >
          {loading ? (
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Compass className="h-4 w-4" aria-hidden="true" />
          )}
          {loading ? 'Planning…' : 'Plan my session'}
        </button>
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-fg"
          >
            {error} Try Blend, Calibrate, or Surprise instead.
          </p>
        )}
      </div>

      {plan && (
        <div className="space-y-3" aria-live="polite">
          <h3 className="font-display text-xl font-bold text-ink">{plan.headline}</h3>
          {plan.steps.map((step, idx) => (
            <PlanStepCard
              key={`${step.movie.id}-${idx}`}
              step={hydrateStep(step)}
              label={`Step ${idx + 1}`}
              onSelectMovie={onSelectMovie}
            />
          ))}
          {plan.fallback && (
            <PlanStepCard
              step={hydrateStep(plan.fallback)}
              label="If it's not clicking"
              onSelectMovie={onSelectMovie}
            />
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-muted">How was it?</span>
            {FEEDBACK_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setFeedbackAvoid(option.avoid)}
                aria-pressed={JSON.stringify(feedbackAvoid) === JSON.stringify(option.avoid)}
                className="min-h-11 rounded-full border border-black/15 px-4 text-xs font-medium text-ink-soft transition-colors hover:border-accent hover:text-accent-fg dark:border-white/20"
              >
                {option.label}
              </button>
            ))}
            <span className="text-[11px] text-faint">Feedback shapes your next plan.</span>
          </div>
        </div>
      )}
    </div>
  );
}
