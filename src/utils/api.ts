import type {
  Movie,
  CustomList,
  LibraryEntry,
  Review,
  ServerHealthInfo,
  TasteProfile,
  UserAccount,
} from '../types/movie';
import type {
  AiMovieBriefingRequest,
  AiTasteDnaResponse,
  AiTastePilotRequest,
  AiTastePilotResponse,
  AiMovieBriefingResponse,
} from '../types/ai';

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers a single handler invoked whenever a protected API request returns
 * 401. App uses this to drop the local session and return to the sign-in gate.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

/**
 * Sessions are carried by an HttpOnly, SameSite=Lax cookie set by the server.
 * No credential is ever readable from or written to JS storage here.
 */
async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }> {
  try {
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(path, { ...options, headers, credentials: 'same-origin' });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      if (res.status === 401 && !path.startsWith('/api/auth/')) {
        unauthorizedHandler?.();
      }
      return {
        ok: false,
        status: res.status,
        error: typeof json.error === 'string' ? json.error : 'Request failed. Please try again.',
      };
    }
    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the server. Check your connection and try again.',
    };
  }
}

export async function loginAccount(email: string, password: string) {
  return apiFetch<{ user: UserAccount }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function registerAccount(name: string, email: string, password: string, otpCode?: string) {
  return apiFetch<{ user: UserAccount }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, ...(otpCode ? { otpCode } : {}) }),
  });
}

export async function fetchEmailOtpStatus() {
  return apiFetch<{ enabled: boolean }>('/api/auth/otp-status');
}

export async function requestEmailOtp(email: string) {
  return apiFetch<{ ok: boolean; expiresInMinutes: number }>('/api/auth/register/request-otp', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function fetchCurrentUser() {
  return apiFetch<{ user: UserAccount }>('/api/auth/me');
}

export async function logoutAccount() {
  return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function fetchLiveMovieSearch(query: string, genres: string[] = []) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  const genreList = genres.map((genre) => genre.trim()).filter(Boolean);
  if (genreList.length > 0) params.set('genre', genreList.join(','));
  return apiFetch<{ results: Movie[]; source: 'tmdb' | 'cache' }>(
    `/api/movies/search?${params.toString()}`,
  );
}

export async function fetchCatalogPosters(tmdbIds: number[]) {
  return apiFetch<{ posters: Record<number, { posterImage?: string; backdropImage?: string }> }>(
    '/api/movies/posters',
    {
      method: 'POST',
      body: JSON.stringify({ tmdbIds }),
    },
  );
}

export async function fetchReviewsFromServer(movieId: string) {
  return apiFetch<{ reviews: Review[] }>(
    `/api/reviews?movieId=${encodeURIComponent(movieId)}`,
  );
}

export async function postReviewToServer(payload: {
  movieId: string;
  rating: number;
  body: string;
  containsSpoilers: boolean;
}) {
  return apiFetch<{ review: Review }>('/api/reviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchLibraryFromServer() {
  return apiFetch<{
    library: Record<string, LibraryEntry>;
    customLists: CustomList[];
    tasteProfile?: TasteProfile;
    syncedAt: string;
    version: number;
  }>('/api/library');
}

export async function syncLibraryToServer(payload: {
  library: Record<string, LibraryEntry>;
  customLists: CustomList[];
  tasteProfile: TasteProfile;
  version: number;
}) {
  return apiFetch<{ syncedAt: string; version: number }>('/api/library', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchHealthInfo() {
  return apiFetch<ServerHealthInfo>('/api/health');
}

export async function requestAiTastePilotPlan(payload: AiTastePilotRequest) {
  return apiFetch<AiTastePilotResponse>('/api/ai/plan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function requestAiTasteDna() {
  return apiFetch<AiTasteDnaResponse>('/api/ai/taste-dna', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function requestAiMovieBriefing(payload: AiMovieBriefingRequest) {
  return apiFetch<AiMovieBriefingResponse>('/api/ai/briefing', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteAccount(password: string) {
  return apiFetch<{ ok: boolean; deleted: boolean }>('/api/auth/delete-account', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}
