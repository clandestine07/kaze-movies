import type { MouseEvent } from 'react';
import { APP_CONFIG } from '../config/app.config';
import type { AppView } from '../types/movie';
import { routeToPath } from '../utils/routing';

interface FooterProps {
  isSignedIn: boolean;
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
}

export function Footer({ isSignedIn, onNavigate, onSignIn }: FooterProps) {
  const year = new Date().getFullYear();

  const links: { label: string; href: string; view?: AppView; signIn?: boolean }[] = isSignedIn
    ? [
        { label: 'Discover', href: routeToPath({ view: 'discover' }), view: 'discover' },
        { label: 'Browse', href: routeToPath({ view: 'browse', q: '' }), view: 'browse' },
        {
          label: 'Compare',
          href: routeToPath({ view: 'compare', ids: [], you: [], save: false }),
          view: 'compare',
        },
        { label: 'For You', href: routeToPath({ view: 'forYou' }), view: 'forYou' },
        { label: 'Library', href: routeToPath({ view: 'library' }), view: 'library' },
        { label: 'Taste DNA', href: routeToPath({ view: 'tasteDna' }), view: 'tasteDna' },
      ]
    : [
        { label: 'Discover', href: routeToPath({ view: 'discover' }), view: 'discover' },
        { label: 'Browse', href: routeToPath({ view: 'browse', q: '' }), view: 'browse' },
        {
          label: 'Compare',
          href: routeToPath({ view: 'compare', ids: [], you: [], save: false }),
          view: 'compare',
        },
        { label: 'Sign in', href: routeToPath({ view: 'signin', next: null }), signIn: true },
      ];

  function handleClick(e: MouseEvent<HTMLAnchorElement>, link: (typeof links)[number]) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (link.signIn) onSignIn();
    else if (link.view) onNavigate(link.view);
  }

  return (
    <footer className="mt-20 border-t border-black/10 dark:border-white/10">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-display text-lg font-bold tracking-tight text-ink">
            {APP_CONFIG.name}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {APP_CONFIG.tagline}. Ad-free. {year}
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-muted">
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              onClick={(e) => handleClick(e, link)}
              className="inline-flex min-h-11 items-center transition-colors hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
