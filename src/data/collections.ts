import type { CuratedCollection, MoodDefinition, TasteProfile } from '../types/movie';

export const MOODS: MoodDefinition[] = [
  {
    key: 'melancholic',
    label: 'Melancholic & Quiet',
    shortLabel: 'Melancholic',
    description: 'Contemplative pacing, bittersweet memory, and lingering scores.',
    targetAxes: { pacing: 0.25, tone: 0.7, scale: 0.35, style: 0.55 },
  },
  {
    key: 'thriller',
    label: 'High-Stakes Thriller',
    shortLabel: 'Thriller',
    description: 'Moral tension, airtight mysteries, and razor-sharp turns.',
    targetAxes: { pacing: 0.65, tone: 0.85, scale: 0.55, style: 0.35 },
  },
  {
    key: 'warm_slice',
    label: 'Warm & Cozy',
    shortLabel: 'Warm & Cozy',
    description: 'Found family, everyday comfort, and restorative warmth.',
    targetAxes: { pacing: 0.4, tone: 0.22, scale: 0.2, style: 0.28 },
  },
  {
    key: 'philosophical_scifi',
    label: 'Sci-Fi Ideas',
    shortLabel: 'Sci-Fi Ideas',
    description: 'Memory, identity, time, and the quiet edges of technology.',
    targetAxes: { pacing: 0.5, tone: 0.72, scale: 0.58, style: 0.6 },
  },
  {
    key: 'kinetic_action',
    label: 'Kinetic Action',
    shortLabel: 'Kinetic',
    description: 'High-craft set pieces, precision editing, and emotional payoffs.',
    targetAxes: { pacing: 0.84, tone: 0.52, scale: 0.72, style: 0.48 },
  },
  {
    key: 'cozy_fantasy',
    label: 'Wondrous Worlds',
    shortLabel: 'Fantasy',
    description: 'Textured worlds built for curiosity, colour, and awe.',
    targetAxes: { pacing: 0.44, tone: 0.46, scale: 0.68, style: 0.78 },
  },
];

export const CURATED_COLLECTIONS: CuratedCollection[] = [
  {
    id: 'weekend-epics',
    title: 'Weekend Epics',
    subtitle: 'Huge journeys that deserve a free Saturday and a big screen.',
    curator: 'Kaze Editorial Desk',
    essay:
      'These are films built at maximum scale — deserts, battlefields and starships rendered with total commitment. Queue one up, kill the lights, and let the runtime pay you back.',
    movieIds: ['dune-part-two', 'mad-max-fury-road', 'interstellar', 'oppenheimer'],
    palette: { bgFrom: '#4a2f16', bgTo: '#171006', accent: '#e3a857', ink: '#faf3e7', motif: 'horizon' },
  },
  {
    id: 'single-night-masterpieces',
    title: 'Single-Night Masterpieces',
    subtitle: 'Complete, unforgettable stories that finish before the night ends.',
    curator: 'Kenji Watanabe',
    essay:
      'Not every great film needs three hours. Each pick here lands a complete emotional arc in about two hours or less — dense, precise and done before midnight.',
    movieIds: ['parasite', 'whiplash', 'past-lives', 'knives-out', '1917', 'the-holdovers'],
    palette: { bgFrom: '#1f363d', bgTo: '#0d171c', accent: '#e5b96b', ink: '#eef4f5', motif: 'wave' },
  },
  {
    id: 'midnight-noir',
    title: 'Midnight Noir & Paranoia',
    subtitle: 'Detectives, fractured identities, and cities that never quite sleep.',
    curator: 'Sora Takahashi',
    essay:
      'When spectacle drops away, shadow takes over. These thrillers trade explosions for dread, clues and moral rot — queue them up after dark.',
    movieIds: ['the-batman', 'the-dark-knight', 'pulp-fiction', 'parasite', 'inception'],
    palette: { bgFrom: '#231d1c', bgTo: '#0e0c0c', accent: '#c94c4c', ink: '#f2ece9', motif: 'grid' },
  },
  {
    id: 'time-memory-scifi',
    title: 'Time, Memory & Sci-Fi',
    subtitle: 'Mind-bending speculative fiction anchored in deeply human stakes.',
    curator: 'Nadia Benali',
    essay:
      'The best sci-fi uses futuristic premises as a magnifying glass for love, grief and responsibility. These titles reward close attention on first viewing and rewatch alike.',
    movieIds: ['interstellar', 'inception', 'everything-everywhere', 'oppenheimer', 'dune-part-two'],
    palette: { bgFrom: '#1a2433', bgTo: '#0c1018', accent: '#d89b4b', ink: '#eef1f6', motif: 'circle' },
  },
];

export const DEFAULT_TASTE_PROFILE: TasteProfile = {
  favoriteMovieIds: ['interstellar', 'parasite'],
  excludedGenres: [],
  axes: { pacing: 0.45, tone: 0.65, scale: 0.55, style: 0.58 },
  maxRuntimeMin: null,
  calibratedAt: null,
};

export const PITCH_PILLARS = [
  {
    number: '01',
    title: 'Problem: Discovery Fatigue Across Millions of Titles',
    body: 'Legacy movie databases rank by raw popularity and box office — burying high-retention gems beneath franchise sequels and leaving viewers overwhelmed by endless scrolling.',
  },
  {
    number: '02',
    title: 'Product: Explainable Taste Vector Engine',
    body: 'Kaze pairs multi-axis mood vectors (pacing, tone, scale, style) with genre and theme overlap—showing users transparently why a recommendation fits before they press play.',
  },
  {
    number: '03',
    title: 'Retention Loop: Tracking Meets Curated Collections',
    body: 'Every rating, watchlist entry and custom list immediately recalibrates future recommendations, turning passive browsing into a durable weekly movie habit with low churn.',
  },
  {
    number: '04',
    title: 'Security & Scale Posture',
    body: 'Hardened server proxy shields third-party APIs with rate limiting, strict host allowlists, response caching, CSP headers, and async scrypt-salted authentication with HttpOnly cookie sessions.',
  },
];
