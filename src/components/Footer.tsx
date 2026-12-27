import { Moon, Sun } from 'lucide-react';
import { APP_CONFIG } from '../config/app.config';
import type { AppView } from '../types/movie';

interface FooterProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigate: (view: AppView) => void;
}

export function Footer({ theme, onToggleTheme, onNavigate }: FooterProps) {
  return (
    <footer className="mt-20 border-t border-black/10 dark:border-white/10">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-display text-lg font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]">
            {APP_CONFIG.name}
          </p>
          <p className="mt-1 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
            {APP_CONFIG.tagline} · Ad-free editorial discovery · {APP_CONFIG.copyrightYear}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
          <button type="button" onClick={() => onNavigate('discover')} className="hover:text-[#141518] dark:hover:text-[#f5f3ee] whitespace-nowrap">
            Discover
          </button>
          <button type="button" onClick={() => onNavigate('matcher')} className="hover:text-[#141518] dark:hover:text-[#f5f3ee] whitespace-nowrap">
            Taste Matcher
          </button>
          <button type="button" onClick={() => onNavigate('library')} className="hover:text-[#141518] dark:hover:text-[#f5f3ee] whitespace-nowrap">
            Library
          </button>
          <button type="button" onClick={() => onNavigate('insights')} className="hover:text-[#141518] dark:hover:text-[#f5f3ee] whitespace-nowrap">
            Pitch & Security
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 rounded-md border border-black/12 px-2.5 py-1.5 text-[#141518] transition-colors hover:bg-black/5 dark:border-white/12 dark:text-[#f5f3ee] dark:hover:bg-white/6 whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {theme === 'dark' ? 'Daylight' : 'Cinema'}
          </button>
        </div>
      </div>
    </footer>
  );
}
