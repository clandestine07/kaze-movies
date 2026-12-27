import { LogOut, Moon, Sun, Trash2, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppView, UserAccount } from '../types/movie';
import { APP_CONFIG } from '../config/app.config';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: UserAccount;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'discover', label: 'Discover' },
  { id: 'browse', label: 'Browse' },
  { id: 'matcher', label: 'Matcher' },
  { id: 'library', label: 'Library' },
  { id: 'insights', label: 'Insights' },
];

export function TopBar({
  activeView,
  onNavigate,
  user,
  theme,
  onToggleTheme,
  onLogout,
  onDeleteAccount,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-black/10 bg-[#faf9f6]/92 backdrop-blur-md dark:border-white/10 dark:bg-[#0b0c0e]/92">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('discover')}
          className="font-display text-xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee] whitespace-nowrap shrink-0"
        >
          {APP_CONFIG.name}
        </button>

        {/* Zone 2: 5 clean single-line navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#141518] dark:text-[#f5f3ee]'
                    : 'text-[#5d626b] hover:text-[#141518] dark:text-[#9ba1a6] dark:hover:text-[#f5f3ee]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#e5484d]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Open account menu"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-black/15 bg-white px-3.5 text-xs font-medium text-[#141518] transition-colors hover:border-black/30 dark:border-white/15 dark:bg-[#15181e] dark:text-[#f5f3ee] dark:hover:border-white/30 whitespace-nowrap shrink-0"
          >
            <User className="h-3.5 w-3.5 text-[#e5484d]" aria-hidden="true" />
            <span className="max-w-[110px] truncate">{user.name}</span>
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="modal-panel-in absolute right-0 mt-2 w-56 rounded-lg border border-black/10 bg-white p-1.5 shadow-xl dark:border-white/12 dark:bg-[#15181e]"
            >
              <div className="border-b border-black/8 px-3 py-2 dark:border-white/8">
                <p className="text-xs font-semibold text-[#141518] dark:text-[#f5f3ee] truncate">
                  {user.name}
                </p>
                <p className="text-[11px] text-[#5d626b] dark:text-[#9ba1a6] truncate">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleTheme();
                  setMenuOpen(false);
                }}
                className="mt-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[#141518] hover:bg-black/5 dark:text-[#f5f3ee] dark:hover:bg-white/6"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {theme === 'dark' ? 'Switch to Daylight mode' : 'Switch to Cinema mode'}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[#e5484d] hover:bg-[#e5484d]/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDeleteAccount();
                }}
                className="mt-1 flex w-full items-center gap-2.5 rounded-md border-t border-black/8 px-3 py-2 text-left text-xs font-medium text-[#e5484d] hover:bg-[#e5484d]/10 dark:border-white/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete account
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile horizontal tab bar (compact, keeps aggregate sticky <= 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t border-black/8 px-2 py-1 dark:border-white/8"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[36px] rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'text-[#e5484d]'
                  : 'text-[#5d626b] dark:text-[#9ba1a6]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
