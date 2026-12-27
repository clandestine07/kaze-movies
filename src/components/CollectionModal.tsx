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
    <div
      className="modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collection-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-panel-in relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-black/10 bg-[#faf9f6] p-6 shadow-2xl outline-none dark:border-white/12 dark:bg-[#111318] sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close collection"
          className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full border border-black/12 text-[#5d626b] hover:text-[#141518] dark:border-white/12 dark:text-[#9ba1a6] dark:hover:text-[#f5f3ee]"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="font-mono text-xs text-[#5d626b] dark:text-[#9ba1a6]">
          Curated by {collection.curator} · {items.length} titles
        </p>
        <h2
          id="collection-modal-title"
          className="mt-2 font-display text-3xl font-bold text-[#141518] dark:text-[#f5f3ee] pr-10"
        >
          {collection.title}
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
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
