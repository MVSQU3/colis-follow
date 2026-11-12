import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { installerReseau, session } from '../test/reseau';

beforeEach(() => {
  installerReseau({ 'POST /auth/renouvellement': session() });
});
afterEach(() => vi.unstubAllGlobals());

describe('Page d’exemple', () => {
  it('affiche la marque, la navigation, le titre et le bouton', async () => {
    renderApp('/');
    expect((await screen.findAllByText('colis-follow')).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Accueil/ })).toHaveAttribute('href', '/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Espace transitaire' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Commencer' })).toBeInTheDocument();
  });

  it('démarre en clair puis bascule en sombre et revient en clair', async () => {
    renderApp('/');
    expect(document.body).toHaveClass('light');
    const primaryClair = document.body.style.getPropertyValue('--mat-sys-primary');
    await userEvent.click(await screen.findByRole('button', { name: 'Changer de thème' }));
    expect(document.body).toHaveClass('dark');
    expect(document.body.style.getPropertyValue('--mat-sys-primary')).not.toBe(primaryClair);
    await userEvent.click(screen.getByRole('button', { name: 'Changer de thème' }));
    expect(document.body).toHaveClass('light');
    expect(document.body.style.getPropertyValue('--mat-sys-primary')).toBe(primaryClair);
  });

  it('n’affiche aucun texte du kit d’exemple', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    const texte = document.body.textContent ?? '';
    for (const interdit of ['UI Kit', 'UI Showcase', 'SC Storage', 'Rechercher']) {
      expect(texte).not.toContain(interdit);
    }
  });
});
