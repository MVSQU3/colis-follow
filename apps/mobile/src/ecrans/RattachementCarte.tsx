import type { ColisClientDto } from '@colis-follow/shared';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { ErreurApi } from '../api/erreurs';
import { rattacher } from '../colis/api';
import { KitButton, KitCard, KitTextField } from '../components';
import { useKitSnack } from '../core/snack';
import { useSession } from '../session/useSession';
import { space, useKitText } from '../theme';
import { erreursDepuisApi } from './erreursFormulaire';

/** Blocage sans `Retry-After` (proxy, ancienne API) : saisie désactivée une minute. */
export const ATTENTE_PAR_DEFAUT_S = 60;
/** Plafond d'un `Retry-After` anormal (proxy) : évite le débordement de `setTimeout`. */
const ATTENTE_MAX_S = 3600;

/** Code refusé (404, message générique de l'API) et blocage (429) : sous le champ. */
const CHAMP_PAR_STATUT = { 404: 'code', 429: 'code' };

function invitation(nombre: number): { compteur: string; consigne: string } {
  return nombre > 1
    ? {
        compteur: `${nombre} colis enregistrés avec votre numéro`,
        consigne: 'Saisissez leur code de suivi pour les ajouter.',
      }
    : {
        compteur: `${nombre} colis enregistré avec votre numéro`,
        consigne: 'Saisissez son code de suivi pour l’ajouter.',
      };
}

interface Props {
  /** Colis en attente de rattachement ; `null` tant qu'il n'est pas connu. */
  nombre: number | null;
  onAjoute: (colis: ColisClientDto) => void;
  /** Hors connexion (US-10) : aucune écriture, saisie et envoi désactivés. */
  horsLigne?: boolean;
}

/**
 * Rattachement d'un colis par son code de suivi (ADR 0003) : nombre de colis enregistrés avec
 * le numéro du client, sans détail, puis saisie du code. Un blocage (429) désactive la saisie
 * pendant le délai annoncé par l'API ; hors connexion, elle est désactivée aussi.
 */
export function RattachementCarte({ nombre, onAjoute, horsLigne = false }: Props) {
  const t = useKitText();
  const snack = useKitSnack();
  const { requeteProtegee } = useSession();
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [bloque, setBloque] = useState(false);
  const enCours = useRef(false);
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (minuterie.current) clearTimeout(minuterie.current);
    },
    [],
  );

  const bloquer = (secondes: number) => {
    setBloque(true);
    if (minuterie.current) clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => {
      minuterie.current = null;
      setBloque(false);
      setErreur(null);
    }, Math.min(secondes, ATTENTE_MAX_S) * 1000);
  };

  const inactif = bloque || horsLigne;

  const ajouter = async () => {
    if (enCours.current || horsLigne) return;
    enCours.current = true;
    setEnvoi(true);
    setErreur(null);
    try {
      const colis = await rattacher(requeteProtegee, code);
      setCode('');
      snack.show(`Colis ${colis.codeSuivi} ajouté.`, { kind: 'success' });
      onAjoute(colis);
    } catch (e) {
      const { champs, alerte } = erreursDepuisApi(e, CHAMP_PAR_STATUT);
      setErreur(champs.code ?? alerte);
      if (e instanceof ErreurApi && e.statut === 429) {
        bloquer(e.attenteSecondes ?? ATTENTE_PAR_DEFAUT_S);
      }
    } finally {
      enCours.current = false;
      setEnvoi(false);
    }
  };

  const texte = nombre ? invitation(nombre) : null;
  return (
    <KitCard title="Ajouter un colis" icon="mi:add-box">
      {texte ? (
        <>
          <Text style={[t.body, styles.compteur]}>{texte.compteur}</Text>
          <Text style={[t.bodySm, styles.texte]}>{texte.consigne}</Text>
        </>
      ) : null}
      <KitTextField
        label="Code de suivi"
        hint="Ex. 23456789AB"
        autoCapitalize="characters"
        autoCorrect={false}
        value={code}
        onChangeText={(v) => {
          setCode(v);
          if (!bloque) setErreur(null);
        }}
        enabled={!inactif}
        helper={horsLigne ? 'Connexion requise pour ajouter un colis' : undefined}
        errorText={erreur ?? undefined}
      />
      <KitButton
        label="Ajouter"
        accessibilityLabel="Ajouter"
        icon="plus"
        size="large"
        expand
        loading={envoi}
        onPress={inactif || code.trim() === '' ? undefined : () => void ajouter()}
      />
    </KitCard>
  );
}

const styles = StyleSheet.create({
  compteur: { marginBottom: space.s1 },
  texte: { marginBottom: space.s3 },
});
