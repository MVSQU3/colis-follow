import { erreursParChamp, schemaConnexion } from '@colis-follow/shared';
import { router } from 'expo-router';
import { useState } from 'react';

import { KitTextField } from '../components';
import { useSession } from '../session/useSession';
import { CadreAuth } from './CadreAuth';
import { erreursDepuisApi, SANS_ERREUR, type ErreursFormulaire } from './erreursFormulaire';

/** Identifiants refusés (401) et blocage après 5 échecs (429) : sous le mot de passe. */
const CHAMP_PAR_STATUT = { 401: 'motDePasse', 429: 'motDePasse' };
const VIDE = { telephone: '', motDePasse: '' };

/** Connexion du client. La redirection vers l'accueil est faite par le layout `(auth)`. */
export default function ConnexionEcran() {
  const { connecter } = useSession();
  const [valeurs, setValeurs] = useState(VIDE);
  const [erreurs, setErreurs] = useState<ErreursFormulaire>(SANS_ERREUR);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  const envoyer = async () => {
    const entree = schemaConnexion.safeParse(valeurs);
    if (!entree.success) {
      setErreurs({ champs: erreursParChamp(entree.error), alerte: null });
      return;
    }
    setErreurs(SANS_ERREUR);
    setEnvoiEnCours(true);
    try {
      await connecter(entree.data);
    } catch (erreur) {
      setErreurs(erreursDepuisApi(erreur, CHAMP_PAR_STATUT));
    } finally {
      setEnvoiEnCours(false);
    }
  };

  const champ = (nom: keyof typeof VIDE) => ({
    value: valeurs[nom],
    onChangeText: (texte: string) => setValeurs((v) => ({ ...v, [nom]: texte })),
    errorText: erreurs.champs[nom],
  });

  return (
    <CadreAuth
      titre="Connexion"
      sousTitre="Suivez vos colis de la Chine à l’Afrique de l’Ouest."
      libelleEnvoi="Se connecter"
      envoiEnCours={envoiEnCours}
      alerte={erreurs.alerte}
      onFermerAlerte={() => setErreurs((e) => ({ ...e, alerte: null }))}
      onEnvoyer={() => void envoyer()}
      lien={{ libelle: 'Créer un compte', onPress: () => router.replace('/inscription') }}
    >
      <KitTextField
        label="Téléphone"
        hint="07 12 34 56 78"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        {...champ('telephone')}
      />
      <KitTextField
        label="Mot de passe"
        obscure
        autoComplete="current-password"
        textContentType="password"
        {...champ('motDePasse')}
      />
    </CadreAuth>
  );
}
