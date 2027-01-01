import { Dna, LogOut, Moon, Sun, Trash2, User } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { AppView, UserAccount } from '../types/movie';
import { APP_CONFIG } from '../config/app.config';
import { routeToPath } from '../utils/routing';

interface TopBarProps {
  activeView: AppView | null;
  isSignedIn: boolean;
  user: UserAccount | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; href: string }[] = [
  { id: 'discover', label: 'Discover', href: routeToPath({ view: 'discover' }) },
  { id: 'browse', label: 'Browse', href: routeToPath({ view: 'browse', q: '' }) },
  { id: 'forYou', label: 'For You', href: routeToPath({ view: 'forYou' }) },
  { id: 'library', label: 'Library', href: routeToPath({ view: 'library' }) },
];

const GUEST_NAV_ITEMS = NAV_ITEMS.filter((item) => item.id === 'discover' || item.id === 'browse');

function isModifiedClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
}

export function TopBar({
  activeView,
  isSignedIn,
  user,
  theme,
  onToggleTheme,
  onNavigate,
  onSignIn,
  onLogout,
  onDeleteAccount,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuListRef = useRef<HTMLDivElement>(null);

  const navItems = isSignedIn ? NAV_ITEMS : GUEST_NAV_ITEMS;

  useEffect(() => {
    if (!menuOpen) return;
    const first = menuListRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus({ preventScroll: true });

    function handleOutside(e: MouseEvent | globalThis.MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  function closeMenu(returnFocus = false) {
    setMenuOpen(false);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  }

  function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuListRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(current + 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(current - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setMenuOpen(false);
    }
  }

  function handleNavClick(e: MouseEvent<HTMLAnchorElement>, view: AppView) {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    onNavigate(view);
  }

  function handleSignInClick(e: MouseEvent<HTMLAnchorElement>) {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    onSignIn();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-black/10 bg-bg/92 backdrop-blur-md dark:border-white/10">
      <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-3 px-4 sm:h-16 sm:gap-6 sm:px-6 lg:px-8">
        <a
          href={routeToPath({ view: 'discover' })}
          onClick={(e) => handleNavClick(e, 'discover')}
          className="inline-flex h-11 shrink-0 items-center font-display text-xl font-bold tracking-tight text-ink"
        >
          {APP_CONFIG.name}
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex h-16 items-center text-sm font-medium transition-colors ${
                  active ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent" aria-hidden="true" />
                )}
              </a>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to day mode' : 'Switch to cinema mode'}
            title={theme === 'dark' ? 'Switch to day mode' : 'Switch to cinema mode'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-black/12 bg-surface text-ink-soft transition-colors hover:border-black/25 hover:text-ink dark:border-white/12 dark:hover:border-white/25"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {isSignedIn && user ? (
            <div className="relative" ref={menuRef}>
              <button
                ref={triggerRef}
                type="button"
                id="account-menu-trigger"
                onClick={() => setMenuOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setMenuOpen(true);
                  }
                }}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-controls="account-menu"
                aria-label={`Account menu for ${user.name}`}
                className="inline-flex h-11 w-11 items-center justify-center gap-2 rounded-lg border border-black/15 bg-surface px-0 text-xs font-medium text-ink transition-colors hover:border-black/30 sm:w-auto sm:justify-start sm:px-3 dark:border-white/15 dark:hover:border-white/30"
              >
                <User className="h-4 w-4 text-accent-fg" aria-hidden="true" />
                <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
              </button>

              {menuOpen && (
                <div
                  id="account-menu"
                  ref={menuListRef}
                  role="menu"
                  aria-labelledby="account-menu-trigger"
                  onKeyDown={handleMenuKeyDown}
                  className="modal-panel-in absolute right-0 mt-2 max-w-[calc(100vw-2rem)] w-64 rounded-lg border border-black/10 bg-surface p-1.5 shadow-xl dark:border-white/12"
                >
                  <div className="border-b border-black/8 px-3 py-2 dark:border-white/8">
                    <p className="truncate text-xs font-semibold text-ink">{user.name}</p>
                    <p className="truncate text-[11px] text-muted">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      onNavigate('tasteDna');
                    }}
                    className="mt-1 flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-xs font-medium text-ink hover:bg-black/5 dark:hover:bg-white/6"
                  >
                    <Dna className="h-4 w-4 text-muted" aria-hidden="true" />
                    My Taste DNA
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      onLogout();
                    }}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-xs font-medium text-ink hover:bg-black/5 dark:hover:bg-white/6"
                  >
                    <LogOut className="h-4 w-4 text-muted" aria-hidden="true" />
                    Sign Out
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      onDeleteAccount();
                    }}
                    className="mt-0.5 flex min-h-11 w-full items-center gap-2.5 rounded-md border-t border-black/8 px-3 text-left text-xs font-medium text-accent-fg hover:bg-accent/10 dark:border-white/8"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete account
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a
              href={routeToPath({ view: 'signin', next: null })}
              onClick={handleSignInClick}
              className="inline-flex h-11 items-center rounded-lg bg-accent-strong px-3.5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover sm:px-4"
            >
              Sign in
            </a>
          )}
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-around border-t border-black/8 px-2 md:hidden dark:border-white/8"
      >
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <a
              key={item.id}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative inline-flex h-11 items-center px-3 text-xs font-medium transition-colors ${
                active ? 'text-accent-fg' : 'text-muted'
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute inset-x-2 bottom-0 h-[2px] bg-accent" aria-hidden="true" />
              )}
            </a>
          );
        })}
      </nav>
    </header>
  );
}
