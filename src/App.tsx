import { Moon, Sun } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MovieDetailModal } from './components/MovieDetailModal';
import { DeleteAccountModal } from './components/DeleteAccountModal';
import { AuthGate } from './components/AuthGate';
import { BrowseView } from './components/BrowseView';
import { CollectionModal } from './components/CollectionModal';
import { DiscoverView } from './components/DiscoverView';
import { Footer } from './components/Footer';
import { InsightsView } from './components/InsightsView';
import { LibraryView } from './components/LibraryView';
import { MatcherView } from './components/MatcherView';
import { Toast, type ToastItem } from './components/Toast';
import { TopBar } from './components/TopBar';
import { CATALOG } from './data/catalog';
import { APP_CONFIG, UI_CONFIG } from './config/app.config';
import { DEFAULT_TASTE_PROFILE } from './data/collections';
import type {
  Movie,
  AppView,
  CuratedCollection,
  CustomList,
  LibraryEntry,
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
import {
  deriveTasteProfileFromLibrary,
  filterTasteReadyCatalog,
} from './utils/recommender';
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

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSeed | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const signedInRef = useRef(false);

  // Sync Tailwind v4 `.dark` class on <html> (initial class is set pre-paint by /theme-init.js)
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    signedInRef.current = authStatus === 'signedIn';
  }, [authStatus]);

  // Always start the sign-in gate or workspace at the top of the page.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [authStatus]);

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
        setAuthStatus('signedOut');
        return;
      }
      try {
        const seed = await hydrateAccount(me.data.user);
        if (cancelled) return;
        setUser(me.data.user);
        setWorkspace(seed);
        setAuthNotice(null);
        setAuthStatus('signedIn');
      } catch (err) {
        if (cancelled) return;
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
  // to the sign-in gate immediately.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!signedInRef.current) return;
      signedInRef.current = false;
      setUser(null);
      setWorkspace(null);
      setAuthNotice('Your session expired. Sign in again to continue.');
      setAuthStatus('signedOut');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  async function handleAuthenticated(account: UserAccount): Promise<void> {
    const seed = await hydrateAccount(account);
    setAuthNotice(null);
    setUser(account);
    setWorkspace(seed);
    setAuthStatus('signedIn');
  }

  function handleSignedOut(notice?: string): void {
    signedInRef.current = false;
    setUser(null);
    setWorkspace(null);
    setAuthNotice(notice ?? null);
    setAuthStatus('signedOut');
  }

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  if (authStatus === 'checking') {
    return <SessionCheckScreen theme={theme} onToggleTheme={toggleTheme} />;
  }

  if (authStatus === 'signedIn' && user && workspace) {
    return (
      <Workspace
        key={user.id}
        user={user}
        seed={workspace}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSignedOut={handleSignedOut}
      />
    );
  }

  return (
    <AuthGate
      theme={theme}
      onToggleTheme={toggleTheme}
      notice={authNotice}
      onAuthenticated={handleAuthenticated}
    />
  );
}

function SessionCheckScreen({
  theme,
  onToggleTheme,
}: {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#faf9f6] px-4 text-[#141518] dark:bg-[#0b0c0e] dark:text-[#f5f3ee]">
      <span className="font-display text-2xl font-bold tracking-tight">{APP_CONFIG.name}</span>
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 text-sm text-[#5d626b] dark:text-[#9ba1a6]"
      >
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-[#e5484d]/30 border-t-[#e5484d]"
          aria-hidden="true"
        />
        Checking your session…
      </div>
      <button
        type="button"
        onClick={onToggleTheme}
        className="inline-flex items-center gap-2 rounded-lg border border-black/12 px-3 py-1.5 text-xs font-medium text-[#5d626b] transition-colors hover:border-black/25 dark:border-white/12 dark:text-[#9ba1a6] dark:hover:border-white/25"
      >
        {theme === 'dark' ? (
          <Sun className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {theme === 'dark' ? 'Daylight' : 'Cinema'}
      </button>
    </div>
  );
}

interface WorkspaceProps {
  user: UserAccount;
  seed: WorkspaceSeed;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSignedOut: (notice?: string) => void;
}

function Workspace({ user, seed, theme, onToggleTheme, onSignedOut }: WorkspaceProps) {
  const [activeView, setActiveView] = useState<AppView>('discover');
  const [library, setLibrary] = useState<Record<string, LibraryEntry>>(seed.library);
  const [customLists, setCustomLists] = useState<CustomList[]>(seed.customLists);
  const [tasteProfile, setTasteProfile] = useState<TasteProfile>(seed.tasteProfile);
  const [reviews, setReviews] = useState<Review[]>(seed.reviews);
  const [extraCatalog, setExtraCatalog] = useState<Movie[]>([]);

  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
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
    };
  }, []);

  // Hydrate official posters for curated titles without generated local artwork.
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

  function notify(message: string, tone: ToastItem['tone'] = 'info') {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: `${Date.now()}`, message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), UI_CONFIG.toastDurationMs);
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

  function handleSelectMovie(movie: Movie) {
    if (movie.isLiveResult && !CATALOG.some((item) => item.id === movie.id)) {
      setExtraCatalog((prev) => (prev.some((a) => a.id === movie.id) ? prev : [...prev, movie]));
    }
    setSelectedMovie(movie);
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
    setCustomLists((prev) => prev.filter((l) => l.id !== listId));
    notify('Deleted custom list.');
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
    // account, wipe this browser's scoped cache, and return to the gate.
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    clearAllLocalData();
    setShowDeleteAccount(false);
    onSignedOut('Your account was deleted permanently.');
  }

  function navigateTo(view: AppView) {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#faf9f6] text-[#141518] dark:bg-[#0b0c0e] dark:text-[#f5f3ee]">
      <TopBar
        activeView={activeView}
        onNavigate={navigateTo}
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogout={handleLogout}
        onDeleteAccount={() => setShowDeleteAccount(true)}
      />

      <main className="flex-1">
        {activeView === 'discover' && (
          <DiscoverView
            catalog={catalog}
            library={library}
            tasteProfile={effectiveProfile}
            onSelectMovie={handleSelectMovie}
            onQuickToggle={handleQuickToggle}
            onOpenCollection={setSelectedCollection}
            onNavigate={navigateTo}
          />
        )}

        {activeView === 'browse' && (
          <BrowseView
            catalog={catalog}
            library={library}
            onSelectMovie={handleSelectMovie}
            onQuickToggle={handleQuickToggle}
          />
        )}

        {activeView === 'matcher' && (
          <MatcherView
            catalog={catalog}
            library={library}
            tasteProfile={effectiveProfile}
            onUpdateProfile={setTasteProfile}
            onSelectMovie={handleSelectMovie}
            onQuickToggle={handleQuickToggle}
          />
        )}

        {activeView === 'library' && (
          <LibraryView
            catalog={catalog}
            library={library}
            customLists={customLists}
            onSelectMovie={handleSelectMovie}
            onUpdateEntry={handleUpdateEntry}
            onRemoveEntry={handleRemoveEntry}
            onCreateList={handleCreateList}
            onDeleteList={handleDeleteList}
            onRemoveFromList={handleToggleInList}
            onImportData={handleImportData}
            onNavigate={navigateTo}
            onNotify={notify}
          />
        )}

        {activeView === 'insights' && (
          <InsightsView catalog={tasteCatalog} library={library} />
        )}
      </main>

      <Footer theme={theme} onToggleTheme={onToggleTheme} onNavigate={navigateTo} />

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
          onClose={() => setSelectedMovie(null)}
          onSelectMovie={handleSelectMovie}
          onUpdateEntry={handleUpdateEntry}
          onRemoveEntry={handleRemoveEntry}
          onToggleInList={handleToggleInList}
          onSubmitReview={handleSubmitReview}
        />
      )}

      {selectedCollection && (
        <CollectionModal
          collection={selectedCollection}
          catalog={catalog}
          library={library}
          onClose={() => setSelectedCollection(null)}
          onSelectMovie={handleSelectMovie}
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
