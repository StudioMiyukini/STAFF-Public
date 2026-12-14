/*
 * @id     cmscore.components_feature_guard
 * @do     feature_guard
 * @role   donnee
 * @layer  ui
 * @human  client — module « FeatureGuard ».
 */
import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { usePublicFeatures } from '@/api/public';
import { FEATURE_BY_KEY, type FeatureKey } from '@shared/types';

/**
 * Affiche le contenu seulement si le module est activé.
 *
 * Le libellé vient du registre partagé : ajouter un module ne demande aucune
 * retouche ici. Ce garde-fou est de confort — la vraie fermeture est côté serveur
 * (`requireFeature`), qui répond 404 même si l'on appelle l'API directement.
 */
export function FeatureGuard({ feature, children }: { feature: FeatureKey; children: ReactNode }) {
  const f = usePublicFeatures();
  if (f.isLoading) return <div className="loading">Chargement…</div>;
  if (!f.data?.[feature]) {
    const label = FEATURE_BY_KEY[feature]?.label ?? 'Ce module';
    return (
      <div className="empty">
        « {label} » n'est pas disponible actuellement. <Link to="/">Retour à l'accueil</Link>
      </div>
    );
  }
  return <>{children}</>;
}
