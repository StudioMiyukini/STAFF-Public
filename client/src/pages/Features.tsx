/*
 * @id     cmscore.pages_features
 * @do     features_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Features ».
 */
import { useEffect, useState } from 'react';
import { useCapabilities, useUpdateFeatures, useApplyProfile, usePermission } from '@/api/hooks';
import { useToast } from '@/lib/toast';
import { FEATURE_BY_KEY, type FeatureKey, type ProfileKey } from '@shared/types';

/**
 * Écran central du socle : ce que le projet sait faire, et ce qu'il active.
 *
 * Tout vient du registre partagé (`shared/capabilities.ts`) servi par l'API —
 * ajouter un module ne demande aucune retouche de cette page.
 */
export function FeaturesPage() {
  const catalog = useCapabilities();
  const update = useUpdateFeatures();
  const applyProfile = useApplyProfile();
  const canManage = usePermission('settings.manage');
  const { push } = useToast();
  const [flags, setFlags] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (catalog.data) setFlags(Object.fromEntries(catalog.data.modules.map(f => [f.key, f.enabled])));
  }, [catalog.data]);

  const modules = catalog.data?.modules ?? [];
  const dirty = modules.some(f => !!flags[f.key] !== f.enabled);

  /** Bascule un module et propage l'extinction à ceux qui en dépendent. */
  const toggle = (key: FeatureKey) => {
    setFlags(prev => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next[key]) {
        for (const m of modules) {
          if (FEATURE_BY_KEY[m.key]?.requires?.includes(key)) next[m.key] = false;
        }
      }
      return next;
    });
  };

  const onSave = () => update.mutate(flags as Partial<Record<FeatureKey, boolean>>, {
    onSuccess: () => push('Modules mis à jour.', 'success'),
    onError: (e: any) => push(e?.message || 'Échec de l’enregistrement.', 'error'),
  });

  const onProfile = (profile: ProfileKey, label: string) => {
    if (!confirm(`Appliquer le profil « ${label} » ? Tous les modules seront réglés selon ce profil.`)) return;
    applyProfile.mutate(profile, {
      onSuccess: () => push(`Profil « ${label} » appliqué.`, 'success'),
      onError: (e: any) => push(e?.message || 'Échec.', 'error'),
    });
  };

  if (catalog.isLoading) return <div className="loading">Chargement…</div>;

  const groups = catalog.data?.groups ?? [];

  return (
    <>
      <div className="topbar-row">
        <div>
          <h1>Fonctionnalités</h1>
          <p>Le noyau est toujours actif. Les modules s’allument selon les besoins du projet.</p>
        </div>
        {canManage && (
          <button className="btn" onClick={onSave} disabled={!dirty || update.isPending}>
            {update.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        )}
      </div>

      {canManage && (
        <div className="card">
          <h2>Profils</h2>
          <p className="meta">
            Un profil règle tous les modules d’un coup, comme point de départ. Vous pouvez ensuite
            ajuster module par module.
          </p>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}>
            {(catalog.data?.profiles ?? []).map(p => (
              <div key={p.key} className="card" style={{ margin: 0 }}>
                <div className="feature-name">{p.label}</div>
                <p className="meta" style={{ minHeight: 48 }}>{p.description}</p>
                <button className="btn btn-ghost" disabled={applyProfile.isPending}
                  onClick={() => onProfile(p.key, p.label)}>
                  Appliquer
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {groups.map(group => {
        const groupModules = modules.filter(m => m.group === group.key);
        const groupCore = (catalog.data?.core ?? []).filter(c => c.group === group.key);
        if (!groupModules.length && !groupCore.length) return null;
        return (
          <div className="card" key={group.key}>
            <h2>{group.label}</h2>
            <p className="meta">{group.description}</p>

            {groupCore.length > 0 && (
              <ul className="feature-list">
                {groupCore.map(c => (
                  <li key={c.key} className="feature-row">
                    <span className="feature-icon" aria-hidden>{c.icon}</span>
                    <div className="feature-text">
                      <div className="feature-name">
                        {c.label}
                        <span className="status-badge active">Noyau</span>
                      </div>
                      <p className="meta">{c.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {groupModules.length > 0 && (
              <ul className="feature-list">
                {groupModules.map(f => {
                  const on = !!flags[f.key];
                  const missing = (f.requires ?? []).filter(dep => !flags[dep]);
                  return (
                    <li key={f.key} className="feature-row">
                      <span className="feature-icon" aria-hidden>{f.icon}</span>
                      <div className="feature-text">
                        <div className="feature-name">
                          {f.label}
                          <span className={`status-badge ${on ? 'active' : 'inactif'}`}>{on ? 'Activé' : 'Désactivé'}</span>
                          {!!missing.length && (
                            <span className="status-badge inactif">
                              nécessite {missing.map(m => FEATURE_BY_KEY[m]?.label ?? m).join(', ')}
                            </span>
                          )}
                        </div>
                        <p className="meta">{f.description}</p>
                        {!!f.publicRoutes.length && (
                          <p className="meta" style={{ opacity: 0.75 }}>
                            Ouvre : {f.publicRoutes.join(' · ')}
                          </p>
                        )}
                      </div>
                      <label className="switch" title={on ? 'Désactiver' : 'Activer'}>
                        <input type="checkbox" checked={on} disabled={!canManage || !!missing.length}
                          onChange={() => toggle(f.key)} />
                        <span className="switch-slider" aria-hidden />
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}

      <p className="hint" style={{ marginTop: 4 }}>
        Éteindre un module ferme ses pages publiques et son API (réponse 404), et le retire de cette
        navigation. <strong>Aucune donnée n’est supprimée</strong> : le rallumer restitue tout.
      </p>
    </>
  );
}
