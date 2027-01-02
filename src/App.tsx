import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { BrowseView } from './components/BrowseView';
import { CollectionModal } from './components/CollectionModal';
import { CompareView } from './components/CompareView';
import { DeleteAccountModal } from './components/DeleteAccountModal';
import { DiscoverView } from './components/DiscoverView';
import { Footer } from './components/Footer';
import { LibraryView } from './components/LibraryView';
import { MatcherView } from './components/MatcherView';
import { MovieDetailModal } from './components/MovieDetailModal';
import { TasteDnaView } from './components/TasteDnaView';
import { Toast, type ToastAction, type ToastItem } from './components/Toast';
import { TopBar } from './components/TopBar';
import { APP_CONFIG, UI_CONFIG } from './config/app.config';
import { CATALOG } from './data/catalog';
import { DEFAULT_TASTE_PROFILE } from './data/collections';
import type {
  AppView,
  CuratedCollection,
  CustomList,
  LibraryEntry,
  Movie,
  Review,
  TasteProfile,
  UserAccount,
} from './types/movie';
import {
  fetchCatalogPosters,
  fetchCurrentUser,
  fetchLibraryFromServer,
  fetchReviewsFromServer,
  logoutAccount,
  postReviewToServer,
  setUnauthorizedHandler,
  syncLibraryToServer,
} from './utils/api';
import { mergeFavoritePicks, resolveCompareFavorites } from './utils/compare';
import {
  deriveTasteProfileFromLibrary,
  filterTasteReadyCatalog,
} from './utils/recommender';
import {
  parseRoute,
  routeFromPath,
  routeNavView,
  routeToPath,
  safeNextPath,
  type Route,
} from './utils/routing';
import {
  clearAllLocalData,
  loadLocalReviews,
  loadTheme,
  saveCustomLists,
  saveLibrary,
  saveLocalReviews,
  saveTasteProfile,
  saveTheme,
  setStorageScope,
} from './utils/storage';

interface WorkspaceSeed {
  library: Record<string, LibraryEntry>;
  customLists: CustomList[];
  tasteProfile: TasteProfile;
  reviews: Review[];
  version: number;
}

type AuthStatus = 'checking' | 'signedOut' | 'signedIn';

function viewRoute(view: AppView): Route {
  switch (view) {
    case 'browse':
      return { view: 'browse', q: '' };
    case 'compare':
      return { view: 'compare', ids: [], you: [], save: false };
    case 'forYou':
      return { view: 'forYou' };
    case 'library':
      return { view: 'library' };
    case 'tasteDna':
      return { view: 'tasteDna' };
    case 'discover':
    default:
      return { view: 'discover' };
  }
}

function filmOriginPath(): string | null {
  const state = window.history.state as { kazeFilmOrigin?: string } | null;
  return state?.kazeFilmOrigin ?? null;
}

function resolveBackgroundRoute(route: Route): Route {
  if (route.view !== 'film') return route;
  const origin = filmOriginPath();
  return origin ? routeFromPath(origin) : { view: 'discover' };
}

function FilmNotFound({ onBack }: { onBack: () => void }) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-start px-4 py-20 sm:px-6">
      <p className="text-sm font-medium text-accent-fg">Film not found</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink">
        We couldn&apos;t find that film in the Kaze shelf
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        The link may be out of date, or the title may not be in our curated catalog yet. Head back to
        Discover to keep looking.
      </p>
      <button
        type="button"
        onClick={onBack}
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover"
      >
        Back to Discover
      </button>
    </section>
  );
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSeed | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>(() =>
    parseRoute(window.location.pathname, window.location.search),
  );
  const routeRef = useRef(route);
  const signedInRef = useRef(false);

  // Sync Tailwind v4 `.dark` class on <html> (initial class is set pre-paint by /theme-init.js)
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveTheme(theme);
  }, [theme]);

  const navigate = useCallback((next: Route, options?: { replace?: boolean }) => {
    const current = routeRef.current;
    const currentLocation = window.location.pathname + window.location.search;
    const targetPath = routeToPath(next);
    const previousOrigin = filmOriginPath();
    const filmToFilm = next.view === 'film' && current.view === 'film';
    const replace = Boolean(options?.replace) || filmToFilm;

    if (replace) {
      const state = next.view === 'film' && previousOrigin ? { kazeFilmOrigin: previousOrigin } : null;
      window.history.replaceState(state, '', targetPath);
    } else if (targetPath !== currentLocation) {
      const state =
        next.view === 'film' && current.view !== 'film'
          ? { kazeFilmOrigin: currentLocation }
          : null;
      window.history.pushState(state, '', targetPath);
    }

    routeRef.current = next;
    setRoute(next);
    if (next.view !== 'film' && next.view !== current.view) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const handlePop = () => {
      const next = parseRoute(window.location.pathname, window.location.search);
      routeRef.current = next;
      setRoute(next);
      if (next.view !== 'film') window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  // Legacy bookmarks and unknown paths settle on their canonical URL so shared
  // links and refreshes always show the clean address.
  useEffect(() => {
    const canonical = routeToPath(route);
    const current = window.location.pathname + window.location.search;
    if (canonical !== current) {
      window.history.replaceState(window.history.state, '', canonical);
    }
  }, [route]);

  /**
   * Hydrates a freshly authenticated account from the server before the
   * workspace mounts. The server is authoritative for existing accounts, while
   * brand-new accounts start from the clean workspace created at registration.
   */
  async function hydrateAccount(account: UserAccount): Promise<WorkspaceSeed> {
    const res = await fetchLibraryFromServer();
    if (!res.ok) {
      throw new Error(res.error || 'Could not load your cloud workspace.');
    }

    setStorageScope(`user_${account.id}`);

    const serverLibrary = res.data.library ?? {};
    const serverLists = res.data.customLists ?? [];
    const serverHasWorkspace =
      Object.keys(serverLibrary).length > 0 || serverLists.length > 0;
    const tasteProfile = res.data.tasteProfile ?? {
      ...DEFAULT_TASTE_PROFILE,
      axes: { ...DEFAULT_TASTE_PROFILE.axes },
    };

    return {
      library: serverHasWorkspace ? serverLibrary : {},
      customLists: serverHasWorkspace ? serverLists : [],
      tasteProfile,
      reviews: loadLocalReviews(),
      version: res.data.version ?? 1,
    };
  }

  // Restore an existing HttpOnly-cookie session on page load. Until this
  // resolves, neither the workspace nor any protected API call is rendered.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await fetchCurrentUser();
      if (cancelled) return;
      if (!me.ok) {
        if (me.status !== 401) setAuthNotice(me.error);
        signedInRef.current = false;
        setAuthStatus('signedOut');
        return;
      }
      try {
        const seed = await hydrateAccount(me.data.user);
        if (cancelled) return;
        signedInRef.current = true;
        setUser(me.data.user);
        setWorkspace(seed);
        setAuthNotice(null);
        setAuthStatus('signedIn');
      } catch (err) {
        if (cancelled) return;
        signedInRef.current = false;
        setAuthNotice(err instanceof Error ? err.message : 'Could not load your workspace.');
        setAuthStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Any protected request that returns 401 drops the local session and returns
  // to the sign-in page, remembering where the visitor was heading.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!signedInRef.current) return;
      signedInRef.current = false;
      const current = routeRef.current;
      const next =
        current.view === 'signin'
          ? current.next
          : safeNextPath(window.location.pathname + window.location.search);
      setUser(null);
      setWorkspace(null);
      setAuthNotice('Your session expired. Sign in again to continue.');
      setAuthStatus('signedOut');
      navigate({ view: 'signin', next }, { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate]);

  // Signed-in visitors never need the sign-in page.
  useEffect(() => {
    if (authStatus !== 'signedIn' || route.view !== 'signin') return;
    const target = route.next ? routeFromPath(route.next) : ({ view: 'discover' } as Route);
    navigate(target.view === 'signin' ? { view: 'discover' } : target, { replace: true });
  }, [authStatus, route, navigate]);

  async function handleAuthenticated(account: UserAccount): Promise<void> {
    const seed = await hydrateAccount(account);
    signedInRef.current = true;
    setAuthNotice(null);
    setUser(account);
    setWorkspace(seed);
    setAuthStatus('signedIn');
    const current = routeRef.current;
    const target = current.view === 'signin' && current.next
      ? routeFromPath(current.next)
      : ({ view: 'discover' } as Route);
    navigate(target.view === 'signin' ? { view: 'discover' } : target, { replace: true });
  }

  function handleSignedOut(notice?: string): void {
    signedInRef.current = false;
    setUser(null);
    setWorkspace(null);
    setAuthNotice(notice ?? null);
    setAuthStatus('signedOut');
    navigate({ view: 'signin', next: null }, { replace: true });
  }

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  if (authStatus === 'checking') {
    return <SessionCheckScreen />;
  }

  if (authStatus === 'signedIn' && user && workspace) {
    return (
      <Workspace
        key={user.id}
        user={user}
        seed={workspace}
        theme={theme}
        onToggleTheme={toggleTheme}
        route={route}
        navigate={navigate}
        onSignedOut={handleSignedOut}
      />
    );
  }

  return (
    <GuestShell
      theme={theme}
      onToggleTheme={toggleTheme}
      route={route}
      navigate={navigate}
      authNotice={authNotice}
      onAuthenticated={handleAuthenticated}
    />
  );
}

function SessionCheckScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-bg px-4 text-ink">
      <span className="font-display text-2xl font-bold tracking-tight">{APP_CONFIG.name}</span>
      <div role="status" aria-live="polite" className="flex items-center gap-3 text-sm text-muted">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-accent/30 border-t-accent"
          aria-hidden="true"
        />
        Checking your session...
      </div>
    </div>
  );
}

interface GuestShellProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  route: Route;
  navigate: (next: Route, options?: { replace?: boolean }) => void;
  authNotice: string | null;
  onAuthenticated: (user: UserAccount) => Promise<void>;
}

function GuestShell({
  theme,
  onToggleTheme,
  route,
  navigate,
  authNotice,
  onAuthenticated,
}: GuestShellProps) {
  const [selectedCollection, setSelectedCollection] = useState<CuratedCollection | null>(null);

  // Protected pages send signed-out visitors to sign in, then right back.
  useEffect(() => {
    if (route.view === 'forYou' || route.view === 'library' || route.view === 'tasteDna') {
      const next = safeNextPath(routeToPath(route));
      navigate({ view: 'signin', next }, { replace: true });
    }
  }, [route, navigate]);

  const backgroundRoute = resolveBackgroundRoute(route);
  const activeView = routeNavView(backgroundRoute);

  function goSignIn() {
    const next = safeNextPath(window.location.pathname + window.location.search);
    navigate({ view: 'signin', next });
  }

  function navigateToView(view: AppView) {
    navigate(viewRoute(view));
  }

  function openFilm(movie: Movie) {
    navigate({ view: 'film', filmId: movie.id });
  }

  function closeFilm() {
    if (filmOriginPath()) {
      window.history.back();
      return;
    }
    navigate({ view: 'discover' }, { replace: true });
  }

  const film =
    route.view === 'film' ? CATALOG.find((movie) => movie.id === route.filmId) ?? null : null;
  const contentRoute =
    route.view === 'signin' ? route : route.view === 'film' ? (film ? backgroundRoute : null) : route;

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <TopBar
        activeView={route.view === 'signin' ? null : activeView}
        isSignedIn={false}
        user={null}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigate={navigateToView}
        onSignIn={goSignIn}
        onLogout={() => undefined}
        onDeleteAccount={() => undefined}
      />

      <main id="main-content" className="flex-1">
        {contentRoute?.view === 'signin' && (
          <AuthGate
            notice={authNotice}
            next={contentRoute.next}
            onAuthenticated={onAuthenticated}
            onBack={() => navigate({ view: 'discover' })}
          />
        )}

        {contentRoute === null && (
          <FilmNotFound onBack={() => navigate({ view: 'discover' }, { replace: true })} />
        )}

        {contentRoute?.view === 'discover' && (
          <DiscoverView
            catalog={CATALOG}
            library={{}}
            tasteProfile={DEFAULT_TASTE_PROFILE}
            isSignedIn={false}
            onSelectMovie={openFilm}
            onQuickToggle={goSignIn}
            onOpenCollection={setSelectedCollection}
            onNavigate={navigateToView}
            onSearch={(q) => navigate({ view: 'browse', q })}
          />
        )}

        {contentRoute?.view === 'browse' && (
          <BrowseView
            catalog={CATALOG}
            library={{}}
            isSignedIn={false}
            initialQuery={contentRoute.q}
            onQueryChange={(q) => navigate({ view: 'browse', q }, { replace: true })}
            onSelectMovie={openFilm}
            onQuickToggle={goSignIn}
            onRequireAuth={goSignIn}
          />
        )}

        {contentRoute?.view === 'compare' && (
          <CompareView
            key={contentRoute.ids.join(',')}
            catalog={CATALOG}
            route={contentRoute}
            isSignedIn={false}
            tasteProfile={DEFAULT_TASTE_PROFILE}
            onSelectMovie={openFilm}
            onSignInFor={(next) => navigate({ view: 'signin', next: safeNextPath(next) })}
            onNavigate={navigateToView}
          />
        )}
      </main>

      <Footer isSignedIn={false} onNavigate={navigateToView} onSignIn={goSignIn} />

      {route.view === 'film' && film && (
        <MovieDetailModal
          key={film.id}
          movie={film}
          catalog={CATALOG}
          library={{}}
          customLists={[]}
          tasteProfile={DEFAULT_TASTE_PROFILE}
          reviews={[]}
          user={null}
          onRequireAuth={goSignIn}
          onClose={closeFilm}
          onSelectMovie={openFilm}
          onUpdateEntry={() => undefined}
          onRemoveEntry={() => undefined}
          onToggleInList={() => undefined}
          onSubmitReview={async () => ({ ok: false, error: 'Sign in to post a review.' })}
        />
      )}

      {route.view === 'discover' && selectedCollection && (
        <CollectionModal
          collection={selectedCollection}
          catalog={CATALOG}
          library={{}}
          onClose={() => setSelectedCollection(null)}
          onSelectMovie={(movie) => {
            setSelectedCollection(null);
            openFilm(movie);
          }}
          onQuickToggle={goSignIn}
        />
      )}
    </div>
  );
}

interface WorkspaceProps {
  user: UserAccount;
  seed: WorkspaceSeed;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  route: Route;
  navigate: (next: Route, options?: { replace?: boolean }) => void;
  onSignedOut: (notice?: string) => void;
}

function Workspace({
  user,
  seed,
  theme,
  onToggleTheme,
  route,
  navigate,
  onSignedOut,
}: WorkspaceProps) {
  const [library, setLibrary] = useState<Record<string, LibraryEntry>>(seed.library);
  const [customLists, setCustomLists] = useState<CustomList[]>(seed.customLists);
  const [tasteProfile, setTasteProfile] = useState<TasteProfile>(seed.tasteProfile);
  const [reviews, setReviews] = useState<Review[]>(seed.reviews);
  const [extraCatalog, setExtraCatalog] = useState<Movie[]>([]);

  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState<CuratedCollection | null>(null);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [posterMap, setPosterMap] = useState<
    Record<number, { posterImage?: string; backdropImage?: string }>
  >({});
  const toastTimer = useRef<number | null>(null);
  const syncErrorShownRef = useRef(false);
  const syncConflictShownRef = useRef(false);
  const workspaceVersionRef = useRef(seed.version);
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());
  const latestWorkspaceRef = useRef({ library, customLists, tasteProfile });
  const syncTimerRef = useRef<number | null>(null);
  const skipInitialSyncRef = useRef(true);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (toastTimer.current) {
        window.clearTimeout(toastTimer.current);
        toastTimer.current = null;
      }
    };
  }, []);

  // Hydrate official posters for curated titles without embedded artwork.
  // Safe here because the workspace only mounts for an authenticated session.
  useEffect(() => {
    const tmdbIds = CATALOG.filter((a) => !a.posterImage && typeof a.tmdbId === 'number').map(
      (a) => a.tmdbId as number,
    );
    if (tmdbIds.length === 0) return;
    let cancelled = false;
    let timer: number | undefined;
    const attempt = async (triesLeft: number) => {
      const res = await fetchCatalogPosters(tmdbIds);
      if (cancelled) return;
      const posters = res.ok ? res.data.posters : undefined;
      const received = posters ? Object.keys(posters).length : 0;
      if (posters && received > 0) setPosterMap(posters);
      if (received >= tmdbIds.length || triesLeft === 0) return;
      timer = window.setTimeout(() => {
        void attempt(triesLeft - 1);
      }, 1500);
    };
    void attempt(2);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const catalog = useMemo(() => {
    const hydratedBase = CATALOG.map((item) => {
      if (item.posterImage || !item.tmdbId) return item;
      const fetched = posterMap[item.tmdbId];
      if (!fetched) return item;
      return {
        ...item,
        posterImage: fetched.posterImage ?? item.posterImage,
        backdropImage: item.backdropImage ?? fetched.backdropImage ?? fetched.posterImage,
      };
    });
    if (extraCatalog.length === 0) return hydratedBase;
    const seen = new Set(hydratedBase.map((a) => a.id));
    return [...hydratedBase, ...extraCatalog.filter((a) => !seen.has(a.id))];
  }, [extraCatalog, posterMap]);

  const tasteCatalog = useMemo(() => filterTasteReadyCatalog(catalog), [catalog]);

  const effectiveProfile = useMemo(
    () => deriveTasteProfileFromLibrary(tasteCatalog, library, tasteProfile),
    [tasteCatalog, library, tasteProfile],
  );

  const backgroundRoute = resolveBackgroundRoute(route);
  const activeView = routeNavView(backgroundRoute);

  const selectedMovie = useMemo(() => {
    if (route.view !== 'film') return null;
    return catalog.find((movie) => movie.id === route.filmId) ?? null;
  }, [route, catalog]);

  // Persist workspace data into the signed-in account's local scope.
  useEffect(() => {
    saveLibrary(library);
  }, [library]);

  useEffect(() => {
    saveCustomLists(customLists);
  }, [customLists]);

  useEffect(() => {
    saveTasteProfile(tasteProfile);
  }, [tasteProfile]);

  useEffect(() => {
    saveLocalReviews(reviews);
  }, [reviews]);

  /**
   * Serializes workspace writes through a promise chain. Each request carries
   * the latest server version and the server bumps it atomically; a 409 means
   * another tab/device wrote first, so we stop overwriting and ask for reload.
   */
  function enqueueWorkspaceSync(payload: {
    library: Record<string, LibraryEntry>;
    customLists: CustomList[];
    tasteProfile: TasteProfile;
  }): Promise<void> {
    const run = syncChainRef.current.then(async () => {
      const res = await syncLibraryToServer({
        ...payload,
        version: workspaceVersionRef.current,
      });
      if (res.ok) {
        workspaceVersionRef.current = res.data.version;
        syncErrorShownRef.current = false;
        syncConflictShownRef.current = false;
        return;
      }
      if (res.status === 409) {
        if (!syncConflictShownRef.current && isMountedRef.current) {
          syncConflictShownRef.current = true;
          notify(
            'This workspace changed on another device. Reload to get the latest version before syncing again.',
            'error',
          );
        }
        return;
      }
      if (res.status !== 401 && !syncErrorShownRef.current && isMountedRef.current) {
        syncErrorShownRef.current = true;
        notify(
          'Cloud sync failed. Changes are still saved on this device and will retry.',
          'error',
        );
      }
    });
    syncChainRef.current = run.catch(() => undefined);
    return run;
  }

  // Debounced server sync runs after the workspace has been hydrated from the
  // server, so signing in can never clobber cloud data with stale state.
  useEffect(() => {
    latestWorkspaceRef.current = { library, customLists, tasteProfile };

    if (skipInitialSyncRef.current) {
      skipInitialSyncRef.current = false;
      return;
    }

    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void enqueueWorkspaceSync(latestWorkspaceRef.current);
    }, UI_CONFIG.syncDebounceMs);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [library, customLists, tasteProfile]);

  function notify(message: string, tone: ToastItem['tone'] = 'info', action?: ToastAction) {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: `${Date.now()}`, message, tone, action });
    const duration = action
      ? Math.max(UI_CONFIG.toastDurationMs, 7000)
      : UI_CONFIG.toastDurationMs;
    toastTimer.current = window.setTimeout(() => setToast(null), duration);
  }

  // Pull community reviews for the title currently open in the detail modal
  // and merge them with the local cache without duplicating entries.
  useEffect(() => {
    if (!selectedMovie) return;
    let cancelled = false;
    fetchReviewsFromServer(selectedMovie.id).then((res) => {
      if (cancelled || !res.ok) return;
      setReviews((prev) => {
        const byId = new Map(prev.map((review) => [review.id, review]));
        let changed = false;
        for (const review of res.data.reviews) {
          if (!byId.has(review.id)) {
            byId.set(review.id, review);
            changed = true;
          }
        }
        return changed ? Array.from(byId.values()) : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedMovie]);

  function navigateToView(view: AppView) {
    navigate(viewRoute(view));
  }

  function openFilm(movie: Movie) {
    if (movie.isLiveResult && !CATALOG.some((item) => item.id === movie.id)) {
      setExtraCatalog((prev) => (prev.some((a) => a.id === movie.id) ? prev : [...prev, movie]));
    }
    navigate({ view: 'film', filmId: movie.id });
  }

  function closeFilm() {
    if (filmOriginPath()) {
      window.history.back();
      return;
    }
    navigate({ view: 'discover' }, { replace: true });
  }

  function handleSaveComparePicks(pickIds: string[]) {
    const picks = resolveCompareFavorites(tasteCatalog, pickIds);
    if (picks.length === 0) return;
    const validIds = picks.map((movie) => movie.id);
    setTasteProfile((prev) => ({
      ...prev,
      favoriteMovieIds: mergeFavoritePicks(prev.favoriteMovieIds, validIds),
    }));
    notify(
      `Saved ${validIds.length} ${validIds.length === 1 ? 'film' : 'films'} to your taste profile.`,
      'success',
    );
  }

  function handleQuickToggle(movie: Movie) {
    const wasSaved = Boolean(library[movie.id]);
    setLibrary((prev) => {
      if (prev[movie.id]) {
        const next = { ...prev };
        delete next[movie.id];
        return next;
      }
      return {
        ...prev,
        [movie.id]: {
          movieId: movie.id,
          status: 'watchlist',
          rating: null,
          favorite: false,
          notes: '',
          updatedAt: new Date().toISOString(),
        },
      };
    });
    if (wasSaved) {
      notify(`Removed "${movie.title}" from your library.`);
    } else {
      notify(`Saved "${movie.title}" to your watchlist.`, 'success');
    }
  }

  function handleUpdateEntry(movieId: string, patch: Partial<LibraryEntry>) {
    setLibrary((prev) => {
      const existing = prev[movieId] ?? {
        movieId,
        status: 'watchlist' as const,
        rating: null,
        favorite: false,
        notes: '',
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        [movieId]: {
          ...existing,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }

  function handleRemoveEntry(movieId: string) {
    setLibrary((prev) => {
      const next = { ...prev };
      delete next[movieId];
      return next;
    });
    notify('Removed from library.');
  }

  function handleCreateList(name: string, description: string) {
    const now = new Date().toISOString();
    setCustomLists((prev) => [
      {
        id: `list_${Date.now()}`,
        name,
        description,
        movieIds: [],
        createdAt: now,
        updatedAt: now,
      },
      ...prev,
    ]);
    notify(`Created list "${name}".`, 'success');
  }

  function handleDeleteList(listId: string) {
    const index = customLists.findIndex((list) => list.id === listId);
    if (index < 0) return;
    const removed = customLists[index];
    setCustomLists((prev) => prev.filter((list) => list.id !== listId));
    notify(`Deleted "${removed.name}".`, 'info', {
      label: 'Undo',
      onClick: () => {
        setCustomLists((prev) => {
          if (prev.some((list) => list.id === removed.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(index, next.length), 0, removed);
          return next;
        });
      },
    });
  }

  function handleToggleInList(listId: string, movieId: string) {
    setCustomLists((prev) =>
      prev.map((list) => {
        if (list.id !== listId) return list;
        const exists = list.movieIds.includes(movieId);
        return {
          ...list,
          movieIds: exists
            ? list.movieIds.filter((id) => id !== movieId)
            : [...list.movieIds, movieId],
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  }

  async function handleSubmitReview(payload: {
    movieId: string;
    rating: number;
    body: string;
    containsSpoilers: boolean;
  }): Promise<{ ok: true } | { ok: false; error: string }> {
    const res = await postReviewToServer(payload);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    const saved = res.data.review;
    setReviews((prev) => {
      const exists = prev.some((review) => review.id === saved.id);
      return exists
        ? prev.map((review) => (review.id === saved.id ? saved : review))
        : [saved, ...prev];
    });
    notify('Review posted.', 'success');
    return { ok: true };
  }

  function handleImportData(
    importedLib: Record<string, LibraryEntry>,
    importedLists: CustomList[],
  ) {
    setLibrary((prev) => ({ ...prev, ...importedLib }));
    if (importedLists.length > 0) {
      setCustomLists((prev) => {
        const existingIds = new Set(prev.map((l) => l.id));
        return [...prev, ...importedLists.filter((l) => !existingIds.has(l.id))];
      });
    }
  }

  async function handleLogout() {
    // Cancel the pending debounce and queue one final write behind any
    // in-flight sync, then end the server session only after it settles.
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    await enqueueWorkspaceSync({ library, customLists, tasteProfile });
    const res = await logoutAccount();
    if (!res.ok && res.status !== 401) {
      notify('Could not sign out. Check your connection and try again.', 'error');
      return;
    }
    onSignedOut('Signed out safely.');
  }

  function handleAccountDeleted() {
    // Cancel any pending sync so nothing tries to write back to a deleted
    // account, wipe this browser's scoped cache, and return to sign-in.
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    clearAllLocalData();
    setShowDeleteAccount(false);
    onSignedOut('Your account was deleted permanently.');
  }

  const contentRoute =
    route.view === 'signin'
      ? null
      : route.view === 'film'
        ? selectedMovie
          ? backgroundRoute
          : null
        : route;

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <TopBar
        activeView={route.view === 'signin' ? null : activeView}
        isSignedIn
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigate={navigateToView}
        onSignIn={() => undefined}
        onLogout={handleLogout}
        onDeleteAccount={() => setShowDeleteAccount(true)}
      />

      <main id="main-content" className="flex-1">
        {route.view === 'film' && !selectedMovie && (
          <FilmNotFound onBack={() => navigate({ view: 'discover' }, { replace: true })} />
        )}

        {contentRoute?.view === 'discover' && (
          <DiscoverView
            catalog={catalog}
            library={library}
            tasteProfile={effectiveProfile}
            isSignedIn
            onSelectMovie={openFilm}
            onQuickToggle={handleQuickToggle}
            onOpenCollection={setSelectedCollection}
            onNavigate={navigateToView}
            onSearch={(q) => navigate({ view: 'browse', q })}
          />
        )}

        {contentRoute?.view === 'browse' && (
          <BrowseView
            catalog={catalog}
            library={library}
            isSignedIn
            initialQuery={contentRoute.q}
            onQueryChange={(q) => navigate({ view: 'browse', q }, { replace: true })}
            onSelectMovie={openFilm}
            onQuickToggle={handleQuickToggle}
            onRequireAuth={() => navigate({ view: 'signin', next: null })}
          />
        )}

        {contentRoute?.view === 'compare' && (
          <CompareView
            key={contentRoute.ids.join(',')}
            catalog={tasteCatalog}
            route={contentRoute}
            isSignedIn
            tasteProfile={tasteProfile}
            onSelectMovie={openFilm}
            onSaveTasteProfile={handleSaveComparePicks}
            onReplaceRoute={(next) => navigate(next, { replace: true })}
            onNavigate={navigateToView}
          />
        )}

        {contentRoute?.view === 'forYou' && (
          <MatcherView
            catalog={catalog}
            library={library}
            tasteProfile={effectiveProfile}
            onUpdateProfile={setTasteProfile}
            onSelectMovie={openFilm}
            onQuickToggle={handleQuickToggle}
          />
        )}

        {contentRoute?.view === 'library' && (
          <LibraryView
            catalog={catalog}
            library={library}
            customLists={customLists}
            onSelectMovie={openFilm}
            onUpdateEntry={handleUpdateEntry}
            onRemoveEntry={handleRemoveEntry}
            onCreateList={handleCreateList}
            onDeleteList={handleDeleteList}
            onRemoveFromList={handleToggleInList}
            onImportData={handleImportData}
            onNavigate={navigateToView}
            onNotify={notify}
          />
        )}

        {contentRoute?.view === 'tasteDna' && (
          <TasteDnaView catalog={tasteCatalog} library={library} />
        )}
      </main>

      <Footer isSignedIn onNavigate={navigateToView} onSignIn={() => undefined} />

      {selectedMovie && (
        <MovieDetailModal
          key={selectedMovie.id}
          movie={selectedMovie}
          catalog={catalog}
          library={library}
          customLists={customLists}
          tasteProfile={effectiveProfile}
          reviews={reviews}
          user={user}
          onRequireAuth={() => undefined}
          onClose={closeFilm}
          onSelectMovie={openFilm}
          onUpdateEntry={handleUpdateEntry}
          onRemoveEntry={handleRemoveEntry}
          onToggleInList={handleToggleInList}
          onSubmitReview={handleSubmitReview}
        />
      )}

      {selectedCollection && route.view === 'discover' && (
        <CollectionModal
          collection={selectedCollection}
          catalog={catalog}
          library={library}
          onClose={() => setSelectedCollection(null)}
          onSelectMovie={(movie) => {
            setSelectedCollection(null);
            openFilm(movie);
          }}
          onQuickToggle={handleQuickToggle}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {showDeleteAccount && (
        <DeleteAccountModal
          user={user}
          onClose={() => setShowDeleteAccount(false)}
          onDeleted={handleAccountDeleted}
        />
      )}
    </div>
  );
}
