import { Box } from '@mui/material';
import { Banner } from '../../components/feedback/Banner';
import { Skeleton, type SkeletonVariant } from '../../components/feedback/Skeleton';

/** Placeholder du kit, signalé comme « occupé » aux technologies d'assistance. */
export function Chargement({ variant = 'line' }: { variant?: SkeletonVariant }) {
  return (
    <Box aria-busy="true" aria-label="Chargement">
      <Skeleton variant={variant} count={5} />
    </Box>
  );
}

/** Erreur de chargement avec relance. */
export function ErreurChargement({
  message,
  onReessayer,
}: {
  message: string;
  onReessayer: () => void;
}) {
  return (
    <Banner tone="error" dismissible={false} actionLabel="Réessayer" onAction={onReessayer}>
      {message}
    </Banner>
  );
}
