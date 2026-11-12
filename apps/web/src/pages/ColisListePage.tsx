import {
  LIBELLES_MODE,
  LIBELLES_STATUT,
  MODES,
  PAR_PAGE_DEFAUT,
  PAR_PAGE_MAX,
  STATUTS,
  type ColisDto,
  type Mode,
  type PageColis,
  type Statut,
} from '@colis-follow/shared';
import {
  Box,
  Button,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { Link as LienRouteur, useSearchParams } from 'react-router';
import { ErreurApi } from '../api/client';
import { listerColis, type FiltresColis } from '../api/colis';
import { StatusBadge } from '../components/content/StatusBadge';
import { EmptyState } from '../components/feedback/EmptyState';
import { Paginator } from '../components/navigation/Paginator';
import { MaterialIcon } from '../components/ui/MaterialIcon';
import { useSession } from '../session/useSession';
import { Chargement, ErreurChargement } from './colis/EtatChargement';
import { formaterJour, libelleRetard } from './colis/format';

/** Délai d'anti-rebond de la recherche (ms). */
const DELAI_RECHERCHE = 300;

type Etat =
  { type: 'chargement' } | { type: 'erreur'; message: string } | { type: 'pret'; page: PageColis };

const entier = (valeur: string | null, defaut: number, max: number) => {
  const n = Number(valeur);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : defaut;
};

/** Filtres lus dans l'URL : le retour depuis le détail les conserve. */
function filtresDepuisUrl(params: URLSearchParams): FiltresColis {
  const statut = params.get('statut');
  const mode = params.get('mode');
  return {
    statut: STATUTS.includes(statut as Statut) ? (statut as Statut) : undefined,
    mode: MODES.includes(mode as Mode) ? (mode as Mode) : undefined,
    q: params.get('q')?.trim() || undefined,
    page: entier(params.get('page'), 1, Number.MAX_SAFE_INTEGER),
    parPage: entier(params.get('parPage'), PAR_PAGE_DEFAUT, PAR_PAGE_MAX),
  };
}

export function ColisListePage() {
  const { requeteProtegee } = useSession();
  const [params, setParams] = useSearchParams();
  const filtres = filtresDepuisUrl(params);
  const { statut, mode, q, page, parPage } = filtres;
  const [etat, setEtat] = useState<Etat>({ type: 'chargement' });
  const [recherche, setRecherche] = useState(q ?? '');
  const [qAffiche, setQAffiche] = useState(q);
  const [essai, setEssai] = useState(0);

  // L'URL a changé hors saisie (Précédent, lien) : le champ reprend la valeur de l'URL,
  // sinon l'anti-rebond réécrirait aussitôt l'ancienne recherche.
  if (q !== qAffiche) {
    setQAffiche(q);
    if (recherche.trim() !== (q ?? '')) setRecherche(q ?? '');
  }

  /** Modifie un filtre et revient à la page 1 ; la recherche remplace l'entrée d'historique. */
  const modifier = useCallback(
    (cle: 'statut' | 'mode' | 'q', valeur: string) =>
      setParams(
        (courants) => {
          const suivants = new URLSearchParams(courants);
          if (valeur) suivants.set(cle, valeur);
          else suivants.delete(cle);
          suivants.delete('page');
          return suivants;
        },
        { replace: cle === 'q' },
      ),
    [setParams],
  );

  // Anti-rebond : une seule requête quand la saisie s'arrête.
  useEffect(() => {
    if (recherche.trim() === (q ?? '')) return;
    const minuteur = setTimeout(() => modifier('q', recherche.trim()), DELAI_RECHERCHE);
    return () => clearTimeout(minuteur);
  }, [recherche, q, modifier]);

  useEffect(() => {
    let actif = true;
    setEtat({ type: 'chargement' });
    listerColis(requeteProtegee, { statut, mode, q, page, parPage }).then(
      (resultat) => actif && setEtat({ type: 'pret', page: resultat }),
      (erreur: unknown) =>
        actif &&
        setEtat({
          type: 'erreur',
          message:
            erreur instanceof ErreurApi ? erreur.message : 'Une erreur est survenue. Réessayez.',
        }),
    );
    return () => {
      actif = false;
    };
  }, [requeteProtegee, statut, mode, q, page, parPage, essai]);

  const changerPage = (nouvelle: number, taille = parPage) =>
    setParams((courants) => {
      const suivants = new URLSearchParams(courants);
      suivants.set('page', String(nouvelle));
      if (taille === PAR_PAGE_DEFAUT) suivants.delete('parPage');
      else suivants.set('parPage', String(taille));
      return suivants;
    });

  const filtre = Boolean(statut || mode || q);

  return (
    <Box
      component="section"
      sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 } }}
    >
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 2,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Typography variant="h4" component="h1">
          Colis
        </Typography>
        <Button
          variant="contained"
          component={LienRouteur}
          to="/colis/nouveau"
          startIcon={<MaterialIcon name="add" size={18} />}
        >
          Nouveau colis
        </Button>
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        <TextField
          id="recherche-colis"
          label="Rechercher"
          placeholder="Nom, téléphone ou code"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          sx={{ flex: '1 1 260px' }}
        />
        <TextField
          id="filtre-statut"
          select
          label="Statut"
          value={statut ?? ''}
          onChange={(e) => modifier('statut', e.target.value)}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          sx={{ minWidth: 200 }}
        >
          <option value="">Tous</option>
          {STATUTS.map((s) => (
            <option key={s} value={s}>
              {LIBELLES_STATUT[s]}
            </option>
          ))}
        </TextField>
        <TextField
          id="filtre-mode"
          select
          label="Mode"
          value={mode ?? ''}
          onChange={(e) => modifier('mode', e.target.value)}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          sx={{ minWidth: 160 }}
        >
          <option value="">Tous</option>
          {MODES.map((m) => (
            <option key={m} value={m}>
              {LIBELLES_MODE[m]}
            </option>
          ))}
        </TextField>
      </Box>

      {etat.type === 'chargement' && <Chargement variant="table-row" />}
      {etat.type === 'erreur' && (
        <ErreurChargement message={etat.message} onReessayer={() => setEssai((n) => n + 1)} />
      )}
      {etat.type === 'pret' &&
        (etat.page.elements.length === 0 ? (
          filtre ? (
            <EmptyState
              icon="search_off"
              title="Aucun colis ne correspond à votre recherche"
              subtitle="Modifiez les filtres ou la recherche."
            />
          ) : (
            <EmptyState
              icon="inventory_2"
              title="Aucun colis pour le moment"
              subtitle="Les colis que vous créez apparaîtront ici."
            />
          )
        ) : (
          <>
            <TableContainer>
              <Table aria-label="Liste des colis">
                <TableHead>
                  <TableRow>
                    <TableCell>Code</TableCell>
                    <TableCell>Client</TableCell>
                    <TableCell>Mode</TableCell>
                    <TableCell>Statut</TableCell>
                    <TableCell>Date prévue</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {etat.page.elements.map((colis) => (
                    <LigneColis key={colis.id} colis={colis} />
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            {etat.page.total > parPage && (
              <Paginator
                total={etat.page.total}
                page={page}
                itemPerPage={parPage}
                onPageChange={(p) => changerPage(p)}
                onPageSizeChange={(taille) => changerPage(1, taille)}
              />
            )}
          </>
        ))}
    </Box>
  );
}

function LigneColis({ colis }: { colis: ColisDto }) {
  const { enRetard, joursRetard } = colis.retard;
  return (
    <TableRow
      data-retard={enRetard ? 'true' : undefined}
      sx={enRetard ? { bgcolor: 'var(--warning-color-light)' } : undefined}
    >
      <TableCell>
        <Link component={LienRouteur} to={`/colis/${colis.id}`} sx={{ fontFamily: 'monospace' }}>
          {colis.codeSuivi}
        </Link>
      </TableCell>
      <TableCell>{colis.nomClient}</TableCell>
      <TableCell>{LIBELLES_MODE[colis.mode]}</TableCell>
      <TableCell>
        <StatusBadge
          label={LIBELLES_STATUT[colis.statut]}
          color={colis.statut === 'LIVRE' ? 'success' : 'info'}
        />
      </TableCell>
      <TableCell>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
          <span>{formaterJour(colis.datePrevueCourante)}</span>
          {enRetard && <StatusBadge label={libelleRetard(joursRetard)} color="warning" />}
        </Box>
      </TableCell>
    </TableRow>
  );
}
