import type { Movie, TasteAxes } from './movie';

export interface AiTastePilotRequest {
  minutes: number;
  mood?: string;
  energy?: string;
  avoid?: string[];
  prompt?: string;
  feedbackAvoid?: string[];
}

export interface AiPlanStep {
  movie: Movie;
  order: number;
  reason: string;
  confidence: number;
}

export interface AiTastePilotResponse {
  headline: string;
  steps: AiPlanStep[];
  fallback: AiPlanStep | null;
}

export interface TasteDnaStats {
  totalTitles: number;
  watchedCount: number;
  watchingCount: number;
  completionRate: number;
  avgUserRating: number | null;
  totalHours: number;
  topGenres: { name: string; count: number }[];
  topThemes: { name: string; count: number }[];
  topMoods: { name: string; count: number }[];
  favoriteTitles: string[];
  averageAxes: TasteAxes;
}

export interface AiTasteDnaTrait {
  label: string;
  description: string;
}

export interface AiTasteDnaResponse {
  archetypeName: string;
  headline: string;
  traits: AiTasteDnaTrait[];
  comfortPicks: Movie[];
  stats: TasteDnaStats;
}

export interface AiMovieBriefingRequest {
  movieId: string;
}

export type AiConfidence = 'low' | 'medium' | 'high';

export interface AiMovieBriefingResponse {
  movieId: string;
  title: string;
  runtimeMin: number;
  briefing: string;
  whyForYou: string;
  confidence: AiConfidence;
  cautions: string[];
}
