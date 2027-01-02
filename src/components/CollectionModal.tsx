import { X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import type { Movie, CuratedCollection, LibraryEntry } from '../types/movie';
import { MovieCard } from './MovieCard';

interface CollectionModalProps {
  collection: CuratedCollection;
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
  onClose: () => void;
  onSelectMovie: (movie: Movie) => void;
  onQuickToggle: (movie: Movie) => void;
}

export function CollectionModal({
  collection,
  catalog,
  library,
  onClose,
  onSelectMovie,
  onQuickToggle,
}: CollectionModalProps) {
  const dialogRef = useDialogFocus(onClose);

  const items = collection.movieIds
    .map((id) => catalog.find((a) => a.id === id))
    .filter((a): a is Movie => Boolean(a));

  return (
    <div className="modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close collection"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/75 backdrop-blur-sm"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="collection-modal-title"
        className="modal-panel-in relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-black/10 bg-bg p-6 shadow-2xl dark:border-white/12 sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close collection"
          className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full border border-black/12 text-muted transition-colors hover:text-ink dark:border-white/12"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pr-14 text-xs text-muted">
          <span>Curated by {collection.curator}</span>
          <span>
            {items.length} {items.length === 1 ? 'title' : 'titles'}
          </span>
        </p>
        <h2
          id="collection-modal-title"
          className="mt-2 pr-14 font-display text-3xl font-bold text-ink"
        >
          {collection.title}
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
          {collection.essay}
        </p>

        <div className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
          {items.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              libraryEntry={library[movie.id]}
              onSelect={(selected) => {
                onClose();
                onSelectMovie(selected);
              }}
              onQuickToggle={onQuickToggle}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
