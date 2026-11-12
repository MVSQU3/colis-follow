// Types de navigation repris de ui-kit-react (NavShell, Sidebar).
export interface NavItem {
  label: string;
  path: string;
  icon: string;
  badge?: number;
  description?: string;
  fragment?: string;
}
export interface NavGroup {
  id: string;
  label: string;
  icon: string;
  items: NavItem[];
  /** Section repliable (bouton avec chevron). */
  collapsible?: boolean;
  /** Ouverte au chargement (Angular : pagesOpen = true). */
  defaultOpen?: boolean;
  /** Sous-groupes repliables (section « Pages » du catalogue). */
  subgroups?: { id: string; label: string; icon: string; pages: NavItem[] }[];
}
export interface NavConfig {
  brand: { title: string; subtitle: string; logo?: string };
  toolbarTitle: string;
  top: NavItem[];
  groups: NavGroup[];
}
