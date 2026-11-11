import { STATUTS } from '@colis-follow/shared';

export function App() {
  return (
    <main>
      <h1>colis-follow — espace transitaire</h1>
      <p>{STATUTS.length} statuts de suivi disponibles.</p>
    </main>
  );
}
