import {
  erreursParChamp,
  LONGUEUR_MIN_MOT_DE_PASSE,
  schemaInscription,
} from '@colis-follow/shared';
import { TextField } from '@mui/material';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { cheminRetour } from '../session/retour';
import { useSession } from '../session/useSession';
import { CadreAuth } from './CadreAuth';
import { erreursDepuisApi, type ErreursFormulaire } from './erreursFormulaire';

const SANS_ERREUR: ErreursFormulaire = { champs: {}, alerte: null };
/** Un numéro déjà utilisé (409) s'affiche sous le champ Téléphone. */
const CHAMP_PAR_STATUT = { 409: 'telephone' };
const VIDE = { nom: '', nomEntreprise: '', telephone: '', motDePasse: '' };
type Champ = keyof typeof VIDE;

/** Création d'un compte transitaire (rôle fixé : le web est l'espace des transitaires). */
export function InscriptionPage() {
  const { etat, inscrire } = useSession();
  const { search } = useLocation();
  const [valeurs, setValeurs] = useState(VIDE);
  const [erreurs, setErreurs] = useState<ErreursFormulaire>(SANS_ERREUR);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  if (etat === 'connecte') return <Navigate to={cheminRetour(search)} replace />;

  const envoyer = async () => {
    const entree = schemaInscription.safeParse({ ...valeurs, role: 'TRANSITAIRE' });
    if (!entree.success) {
      setErreurs({ champs: erreursParChamp(entree.error), alerte: null });
      return;
    }
    if (entree.data.role !== 'TRANSITAIRE') return;
    setErreurs(SANS_ERREUR);
    setEnvoiEnCours(true);
    try {
      const { nom, nomEntreprise, telephone, motDePasse } = entree.data;
      await inscrire({ nom, nomEntreprise, telephone, motDePasse });
    } catch (erreur) {
      setErreurs(erreursDepuisApi(erreur, CHAMP_PAR_STATUT));
    } finally {
      setEnvoiEnCours(false);
    }
  };

  const champ = (nom: Champ) => ({
    value: valeurs[nom],
    onChange: (e: { target: { value: string } }) =>
      setValeurs((v) => ({ ...v, [nom]: e.target.value })),
    error: Boolean(erreurs.champs[nom]),
    helperText: erreurs.champs[nom],
  });

  return (
    <CadreAuth
      titre="Créer un compte transitaire"
      sousTitre="Suivez les colis de vos clients, de la Chine à l’Afrique de l’Ouest."
      libelleEnvoi="Créer mon compte"
      envoiEnCours={envoiEnCours}
      alerte={erreurs.alerte}
      onFermerAlerte={() => setErreurs((e) => ({ ...e, alerte: null }))}
      onEnvoyer={() => void envoyer()}
      lien={{ texte: 'Vous avez déjà un compte ?', libelle: 'Se connecter', vers: '/connexion' }}
    >
      <TextField id="inscription-nom" label="Nom" autoComplete="name" {...champ('nom')} />
      <TextField
        id="inscription-entreprise"
        label="Entreprise"
        autoComplete="organization"
        {...champ('nomEntreprise')}
      />
      <TextField
        id="inscription-telephone"
        label="Téléphone"
        type="tel"
        autoComplete="tel"
        placeholder="07 12 34 56 78"
        {...champ('telephone')}
      />
      <TextField
        id="inscription-mot-de-passe"
        label="Mot de passe"
        type="password"
        autoComplete="new-password"
        {...champ('motDePasse')}
        helperText={
          erreurs.champs.motDePasse ?? `Au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`
        }
      />
    </CadreAuth>
  );
}
