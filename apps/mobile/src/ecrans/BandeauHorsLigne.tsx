import { View } from 'react-native';

import { GlobalBanner } from '../components';
import { formaterHorodatage } from '../core/dates';

/** Bandeau des données affichées hors connexion (US-10) : peut-être périmées, avec leur heure. */
export function BandeauHorsLigne({ miseAJour }: { miseAJour: string }) {
  return (
    <View testID="bandeau-hors-ligne">
      <GlobalBanner
        tone="warning"
        icon="wifi-off"
        title="Hors connexion"
        text={`Données peut-être périmées. Dernière mise à jour le ${formaterHorodatage(miseAJour)}`}
      />
    </View>
  );
}
