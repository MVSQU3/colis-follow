import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ThemeModeProvider } from '../theme/ThemeModeProvider';
import { DataTable } from './data/DataTable';
import { DescriptionList } from './data/DescriptionList';
import { Banner } from './feedback/Banner';
import { EmptyState } from './feedback/EmptyState';
import { Skeleton } from './feedback/Skeleton';
import { SnackbarProvider } from './feedback/SnackbarProvider';
import { useSnackbar } from './feedback/useSnackbar';
import { ConfirmDialog } from './feedback/dialogs/ConfirmDialog';
import { DialogProvider } from './feedback/dialogs/DialogProvider';
import { useDialog } from './feedback/dialogs/useDialog';
import { PasswordField } from './fields/PasswordField';
import { FieldBoxDate, OutlineDate } from './forms/DateFields';
import { MaskedInput } from './forms/MaskedInput';
import { MatSelect } from './forms/MatSelect';
import type { NavConfig } from './layout/nav';
import { NavShell } from './layout/NavShell';
import { Paginator } from './navigation/Paginator';
import { StatusBadge } from './content/StatusBadge';

function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeModeProvider>
      <SnackbarProvider>
        <DialogProvider>{children}</DialogProvider>
      </SnackbarProvider>
    </ThemeModeProvider>
  );
}

const renderKit = (ui: ReactNode) => render(<Providers>{ui}</Providers>);

describe('PasswordField', () => {
  it('affiche puis masque le mot de passe à la demande', async () => {
    function Harness() {
      const [v, setV] = useState('secret123');
      return <PasswordField value={v} onChange={setV} />;
    }
    renderKit(<Harness />);
    const champ = screen.getByLabelText('Mot de passe');
    expect(champ).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Afficher' }));
    expect(champ).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Masquer' }));
    expect(champ).toHaveAttribute('type', 'password');
  });
});

describe('DataTable', () => {
  it('affiche les colonnes et les lignes fournies', () => {
    renderKit(
      <DataTable
        columns={[
          { key: 'nom', label: 'Nom' },
          { key: 'ville', label: 'Ville' },
        ]}
        rows={[
          { id: 1, nom: 'Awa', ville: 'Abidjan' },
          { id: 2, nom: 'Moussa', ville: 'Dakar' },
        ]}
      />,
    );
    expect(screen.getByText('Nom')).toBeInTheDocument();
    expect(screen.getByText('Ville')).toBeInTheDocument();
    expect(screen.getByText('Awa')).toBeInTheDocument();
    expect(screen.getByText('Dakar')).toBeInTheDocument();
  });
});

describe('EmptyState', () => {
  it('affiche son titre', () => {
    renderKit(<EmptyState title="Aucun colis" />);
    expect(screen.getByRole('heading', { name: 'Aucun colis' })).toBeInTheDocument();
  });
});

describe('Paginator', () => {
  it('signale la page demandée', async () => {
    const onPageChange = vi.fn();
    renderKit(<Paginator total={100} page={1} itemPerPage={10} onPageChange={onPageChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe('ConfirmDialog', () => {
  function Harness({ onResult }: { onResult: (r: boolean | undefined) => void }) {
    const open = useDialog();
    return (
      <button
        onClick={async () =>
          onResult(
            await open<boolean>((dialog) => (
              <ConfirmDialog
                data={{ title: 'Supprimer ?', message: 'Action définitive.' }}
                dialog={dialog}
              />
            )),
          )
        }
      >
        ouvrir
      </button>
    );
  }

  it('résout true quand on confirme', async () => {
    const onResult = vi.fn();
    renderKit(<Harness onResult={onResult} />);
    await userEvent.click(screen.getByText('ouvrir'));
    expect(await screen.findByText('Supprimer ?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
  });

  it('résout false quand on annule', async () => {
    const onResult = vi.fn();
    renderKit(<Harness onResult={onResult} />);
    await userEvent.click(screen.getByText('ouvrir'));
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
  });
});

describe('useSnackbar', () => {
  it('affiche le message demandé', async () => {
    function Harness() {
      const snack = useSnackbar();
      return <button onClick={() => snack('Enregistré')}>go</button>;
    }
    renderKit(<Harness />);
    await userEvent.click(screen.getByText('go'));
    expect(await screen.findByText('Enregistré')).toBeInTheDocument();
  });
});

describe('composants d’affichage', () => {
  it('StatusBadge affiche son libellé', () => {
    renderKit(<StatusBadge label="Livré" color="success" />);
    expect(screen.getByText('Livré')).toBeInTheDocument();
  });

  it('DescriptionList affiche libellés et valeurs, « — » si vide', () => {
    renderKit(
      <DescriptionList
        items={[
          { label: 'Destinataire', value: 'Awa Traoré' },
          { label: 'Poids', value: null },
        ]}
      />,
    );
    expect(screen.getByText('Destinataire')).toBeInTheDocument();
    expect(screen.getByText('Awa Traoré')).toBeInTheDocument();
    expect(screen.getByText('Poids')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('Banner affiche son titre et son message', () => {
    renderKit(
      <Banner tone="warning" title="Attention">
        Retard probable
      </Banner>,
    );
    expect(screen.getByText('Attention')).toBeInTheDocument();
    expect(screen.getByText('Retard probable')).toBeInTheDocument();
  });

  it('Skeleton affiche le nombre de lignes demandé', () => {
    const { container } = renderKit(<Skeleton count={4} />);
    expect(container.querySelectorAll('.skeleton-line')).toHaveLength(4);
  });
});

describe('champs de formulaire', () => {
  it('MatSelect affiche l’option choisie et propose les options à l’ouverture', async () => {
    const onChange = vi.fn();
    renderKit(
      <MatSelect
        aria-label="Mode"
        value="air"
        onChange={onChange}
        options={[
          { value: 'air', label: 'Aérien' },
          { value: 'sea', label: 'Maritime' },
        ]}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Mode' })).toHaveTextContent('Aérien');
    await userEvent.click(screen.getByRole('combobox', { name: 'Mode' }));
    await userEvent.click(await screen.findByText('Maritime'));
    expect(onChange).toHaveBeenCalledWith('sea');
  });

  it('FieldBoxDate affiche son champ et le bouton du calendrier', () => {
    renderKit(<FieldBoxDate value={null} onChange={() => {}} />);
    expect(screen.getByPlaceholderText('JJ/MM/AAAA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir le calendrier' })).toBeInTheDocument();
  });

  it('OutlineDate affiche son libellé', () => {
    renderKit(<OutlineDate label="Date prévue" />);
    expect(screen.getAllByText('Date prévue').length).toBeGreaterThan(0);
  });

  it('MaskedInput applique le masque à la saisie', async () => {
    function Harness() {
      const [v, setV] = useState('');
      return <MaskedInput mask="00/00" value={v} onValueChange={setV} aria-label="Code" />;
    }
    renderKit(<Harness />);
    await userEvent.type(screen.getByLabelText('Code'), '1234');
    expect(screen.getByLabelText('Code')).toHaveValue('12/34');
  });
});

describe('NavShell', () => {
  it('affiche la marque et les entrées de navigation', () => {
    const config: NavConfig = {
      brand: { title: 'Marque test', subtitle: 'Sous-titre test', logo: '/logo.png' },
      toolbarTitle: 'Barre test',
      top: [{ label: 'Entrée un', path: '/', icon: 'home' }],
      groups: [],
    };
    const router = createMemoryRouter(
      [{ path: '/', element: <NavShell config={config}>contenu</NavShell> }],
      { initialEntries: ['/'] },
    );
    render(
      <ThemeModeProvider>
        <RouterProvider router={router} />
      </ThemeModeProvider>,
    );
    expect(screen.getByText('Marque test')).toBeInTheDocument();
    expect(screen.getByText('Sous-titre test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Entrée un/ })).toHaveAttribute('href', '/');
    expect(screen.getByText('contenu')).toBeInTheDocument();
  });
});
