import type { NavConfig } from '../components/layout/nav';

/** Navigation de l'espace transitaire. */
export const NAV_TRANSITAIRE: NavConfig = {
  brand: { title: 'colis-follow', subtitle: 'Espace transitaire' },
  toolbarTitle: 'colis-follow',
  top: [
    { label: 'Accueil', path: '/', icon: 'home' },
    { label: 'Colis', path: '/colis', icon: 'inventory_2' },
  ],
  groups: [],
};
