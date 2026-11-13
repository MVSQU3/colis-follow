import {
  erreursParChamp,
  LONGUEUR_MIN_MOT_DE_PASSE,
  schemaInscription,
} from '@colis-follow/shared';
import { router } from 'expo-router';
import { useState } from 'react';

import { KitTextField } from '../components';
import { useSession } from '../session/useSession';
import { CadreAuth } from './CadreAuth';
import { erreursDepuisApi, SANS_ERREUR, type ErreursFormulaire } from './erreursFormulaire';

/** Un numéro déjà utilisé (409) s'affiche sous le champ Téléphone. */
const CHAMP_PAR_STATUT = { 409: 'telephone' };
const VIDE = { nom: '', telephone: '', motDePasse: '' };

/** Création d'un compte client (rôle fixé : l'app mobile est réservée aux clients). */
export default function InscriptionEcran() {
  const { inscrire } = useSession();
  const [valeurs, setValeurs] = useState(VIDE);
  const [erreurs, setErreurs] = useState<ErreursFormulaire>(SANS_ERREUR);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  const envoyer = async () => {
    const entree = schemaInscription.safeParse({ ...valeurs, role: 'CLIENT' });
    if (!entree.success) {
      setErreurs({ champs: erreursParChamp(entree.error), alerte: null });
      return;
    }
    setErreurs(SANS_ERREUR);
    setEnvoiEnCours(true);
    try {
      const { nom, telephone, motDePasse } = entree.data;
      await inscrire({ nom, telephone, motDePasse });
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
      titre="Créer un compte"
      sousTitre="Retrouvez vos colis et leur date d’arrivée prévue."
      libelleEnvoi="Créer mon compte"
      envoiEnCours={envoiEnCours}
      alerte={erreurs.alerte}
      onFermerAlerte={() => setErreurs((e) => ({ ...e, alerte: null }))}
      onEnvoyer={() => void envoyer()}
      lien={{ libelle: "J'ai déjà un compte", onPress: () => router.replace('/connexion') }}
    >
      <KitTextField label="Nom" autoComplete="name" textContentType="name" {...champ('nom')} />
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
        autoComplete="new-password"
        textContentType="newPassword"
        helper={`Au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`}
        {...champ('motDePasse')}
      />
    </CadreAuth>
  );
}
