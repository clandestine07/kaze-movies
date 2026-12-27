export type MovieStatus =
  | 'Released'
  | 'Upcoming'
  | 'In Production'
  | 'Post Production'
  | 'Cancelled';

export type MoodKey =
  | 'melancholic'
  | 'thriller'
  | 'warm_slice'
  | 'philosophical_scifi'
  | 'kinetic_action'
  | 'cozy_fantasy';

export type WatchStatus =
  | 'watchlist'
  | 'watching'
  | 'watched'
  | 'paused'
  | 'dropped';

export type AppView = 'discover' | 'browse' | 'matcher' | 'library' | 'insights';

export interface TasteAxes {
  /** 0 = Slow burn, 1 = Relentless pacing */
  pacing: number;
  /** 0 = Lighthearted, 1 = Somber / heavy */
  tone: number;
  /** 0 = Intimate character study, 1 = Epic world-scale */
  scale: number;
  /** 0 = Grounded realism, 1 = Surreal / fantastical */
  style: number;
}

export interface StreamingLink {
  platform: string;
  url: string;
}

export interface PosterPalette {
  bgFrom: string;
  bgTo: string;
  accent: string;
  ink: string;
  motif: 'arch' | 'horizon' | 'grid' | 'circle' | 'wave' | 'peaks' | 'lantern' | 'prism';
}

export interface Movie {
  id: string;
  tmdbId?: number;
  title: string;
  originalTitle: string;
  year: number;
  releaseDate?: string;
  status: MovieStatus;
  runtimeMin: number;
  score: number;
  votes: number;
  popularity?: number;
  rank?: number;
  certification?: string;
  production: string;
  director: string;
  source: string;
  genres: string[];
  themes: string[];
  moods: MoodKey[];
  axes: TasteAxes;
  overview: string;
  editorialNote: string;
  backdropImage?: string;
  posterImage?: string;
  palette: PosterPalette;
  streaming: StreamingLink[];
  isLiveResult?: boolean;
}

export interface LibraryEntry {
  movieId: string;
  status: WatchStatus;
  rating: number | null;
  favorite: boolean;
  notes: string;
  updatedAt: string;
}

export interface CustomList {
  id: string;
  name: string;
  description: string;
  movieIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  movieId: string;
  authorName: string;
  authorId?: string;
  rating: number;
  body: string;
  containsSpoilers: boolean;
  helpfulCount: number;
  createdAt: string;
}

export interface TasteProfile {
  favoriteMovieIds: string[];
  excludedGenres: string[];
  axes: TasteAxes;
  maxRuntimeMin: number | null;
  calibratedAt: string | null;
}

export interface MatchBreakdown {
  total: number;
  themeScore: number;
  toneScore: number;
  productionEraScore: number;
  pacingScore: number;
  reasons: string[];
}

export interface RecommendationResult {
  movie: Movie;
  match: MatchBreakdown;
}

export interface CuratedCollection {
  id: string;
  title: string;
  subtitle: string;
  curator: string;
  essay: string;
  movieIds: string[];
  coverImage?: string;
  palette: PosterPalette;
}

export interface MoodDefinition {
  key: MoodKey;
  label: string;
  shortLabel: string;
  description: string;
  targetAxes: TasteAxes;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface ServerHealthInfo {
  status: string;
  catalogSize: number;
  cacheEntries: number;
  cacheHits: number;
  avgMatchLatencyMs: number;
  uptimeSeconds: number;
  securityHeaders: string[];
  rateLimitWindowSec: number;
  authScheme: string;
  movieApiHost: string;
  database?: string;
}
