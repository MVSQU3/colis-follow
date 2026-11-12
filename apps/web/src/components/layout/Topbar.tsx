import { IconButton } from '@mui/material';
import type { ReactNode } from 'react';
import { MaterialIcon } from '../ui/MaterialIcon';

interface TopbarProps {
  title: ReactNode;
  navOpen: boolean;
  onToggleNav: () => void;
  /** Boutons à droite de la barre (propres à chaque shell). */
  actions?: ReactNode;
  /** Libellés du bouton de menu : [ouvert, fermé]. */
  toggleLabels?: [open: string, closed: string];
}

/** Barre d'outils commune (kit-toolbar). */
export function Topbar({
  title,
  navOpen,
  onToggleNav,
  actions,
  toggleLabels = ['Fermer le menu', 'Ouvrir le menu'],
}: TopbarProps) {
  return (
    <header className="kit-toolbar">
      <IconButton
        onClick={onToggleNav}
        aria-label={navOpen ? toggleLabels[0] : toggleLabels[1]}
        aria-expanded={navOpen}
      >
        <MaterialIcon name={navOpen ? 'menu_open' : 'menu'} />
      </IconButton>
      <span className="toolbar-title">{title}</span>
      <span className="spacer" />
      {actions}
    </header>
  );
}
