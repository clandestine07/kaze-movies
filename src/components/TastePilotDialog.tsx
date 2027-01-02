import type { Movie } from '../types/movie';
import { OverlayDialog } from './OverlayDialog';
import { TastePilotPanel } from './TastePilotPanel';

interface TastePilotDialogProps {
  catalog: Movie[];
  onClose: () => void;
  onSelectMovie: (movie: Movie) => void;
}

export function TastePilotDialog({ catalog, onClose, onSelectMovie }: TastePilotDialogProps) {
  return (
    <OverlayDialog
      titleId="tastepilot-dialog-title"
      title="TastePilot AI"
      description="Tell it how much time you have and how you feel. It plans the session from your taste profile and library."
      onClose={onClose}
      widthClassName="sm:max-w-3xl"
      initialFocusSelector="#tp-mood"
    >
      <TastePilotPanel
        catalog={catalog}
        onSelectMovie={(movie) => {
          onClose();
          onSelectMovie(movie);
        }}
      />
    </OverlayDialog>
  );
}
