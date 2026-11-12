import { erreursParChamp, schemaConnexion } from '@colis-follow/shared';
import { TextField } from '@mui/material';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { cheminRetour } from '../session/retour';
import { useSession } from '../session/useSession';
import { CadreAuth } from './CadreAuth';
import { erreursDepuisApi, type ErreursFormulaire } from './erreursFormulaire';

const SANS_ERREUR: ErreursFormulaire = { champs: {}, alerte: null };

/** Connexion du transitaire par téléphone et mot de passe. */
export function ConnexionPage() {
  const { etat, connecter } = useSession();
  const { search } = useLocation();
  const [telephone, setTelephone] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreurs, setErreurs] = useState<ErreursFormulaire>(SANS_ERREUR);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  // Une fois connecté (ici ou session restaurée), on rejoint la page demandée.
  if (etat === 'connecte') return <Navigate to={cheminRetour(search)} replace />;

  const envoyer = async () => {
    const entree = schemaConnexion.safeParse({ telephone, motDePasse });
    if (!entree.success) {
      setErreurs({ champs: erreursParChamp(entree.error), alerte: null });
      return;
    }
    setErreurs(SANS_ERREUR);
    setEnvoiEnCours(true);
    try {
      await connecter(entree.data);
    } catch (erreur) {
      setErreurs(erreursDepuisApi(erreur));
    } finally {
      setEnvoiEnCours(false);
    }
  };

  return (
    <CadreAuth
      titre="Connexion"
      sousTitre="Accédez à votre espace transitaire."
      libelleEnvoi="Se connecter"
      envoiEnCours={envoiEnCours}
      alerte={erreurs.alerte}
      onFermerAlerte={() => setErreurs((e) => ({ ...e, alerte: null }))}
      onEnvoyer={() => void envoyer()}
      lien={{ texte: 'Pas encore de compte ?', libelle: 'Créer un compte', vers: '/inscription' }}
    >
      <TextField
        id="connexion-telephone"
        label="Téléphone"
        type="tel"
        autoComplete="tel"
        placeholder="07 12 34 56 78"
        value={telephone}
        onChange={(e) => setTelephone(e.target.value)}
        error={Boolean(erreurs.champs.telephone)}
        helperText={erreurs.champs.telephone}
      />
      <TextField
        id="connexion-mot-de-passe"
        label="Mot de passe"
        type="password"
        autoComplete="current-password"
        value={motDePasse}
        onChange={(e) => setMotDePasse(e.target.value)}
        error={Boolean(erreurs.champs.motDePasse)}
        helperText={erreurs.champs.motDePasse}
      />
    </CadreAuth>
  );
}
