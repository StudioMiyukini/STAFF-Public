/*
 * @id     staff.ui.roles
 * @do     atelier_roles
 * @role   interface
 * @layer  presentation
 * @human  Staff : atelier de rôles — lister, créer, dupliquer, modifier (CLI, modèle, effort, consigne, skills, outils, budget), essayer, versionner, importer/exporter. Habillage kit « Légende ».
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut, ApiError } from '@/api/client';
import { useToast } from '@/lib/toast';
import { Plus, ScrollText, Users } from 'lucide-react';
import { LegendeBadge, LegendeButton, LegendePanel, LegendeTabs, LegendeTitle } from '@/components/ui/legende-kit';
import { ChamferButton } from '@/components/ui/chamfer-button';
import { StaffCadre } from '@/components/StaffCadre';
import {
  estimerTokens, texteConsigne, EFFORTS_CODEX, EFFORTS_GROK, modelesPour, effortsPour,
  PERMISSIONS, APPROBATIONS_CODEX, BACS_A_SABLE, type Profil,
} from '@shared/roles/profil';

interface ResumeRole {
  id: string; nom: string; description: string; cli: string; modele: string; effort: string;
  version: number; etiquettes: string[]; tokens_consigne: number; budget_session: number; archive: boolean;
}
interface Catalogue {
  machine: string; disponible: boolean; raison?: string; clis: { claude: boolean; codex: boolean; grok?: boolean };
  plugins: { id: string; actifGlobal: boolean; skills: string[] }[];
  outilsClaude: string[]; outilsMaison: { nom: string; chemin: string; present: boolean }[];
}
interface EntreeHistorique { version: number; note: string; cree_le: string; champs: string[] }
interface Apercu { ok: boolean; erreurs?: string[]; tokens_consigne?: number; lancement?: Record<string, unknown> }

const ONGLETS = ['Général', 'Consigne', 'Skills', 'Outils', 'Budget', 'Essai', 'Historique'] as const;
type Onglet = typeof ONGLETS[number];

const NOUVEAU: Profil = {
  $schema: 'staff.profil/1', id: 'nouveau-role', nom: 'Nouveau rôle', description: '', version: 1, etiquettes: [],
  cli: 'claude', modele: 'sonnet', effort: 'medium',
  consigne: ['Tu es … de l\'équipe.', 'Mission : …', 'Tu produis : …', 'Tu ne fais pas : …', 'Passe à l\'humain : …'],
  skills: [], plugins: [], outils: { autorises: ['Read', 'Glob', 'Grep'], interdits: ['Bash(git push*)', 'Bash(git commit*)'] },
  codex: null, permission: 'acceptEdits', outils_maison: [], memoire: { portee: ['{projet}'], prechargement: 'index' },
  budget: { tokens_session: 300000, tokens_tache: 80000 }, rotation: { seuil_contexte: 0.5 }, machine: 'srv',
  env: { CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' }, secrets_env: {}, ecriture_seule: [], outils_cli: ['Bash', 'Read', 'Write', 'Edit', 'Glob', 'Grep'],
};

const lignes = (t: string) => t.split('\n').map(l => l.trim()).filter(Boolean);
const msg = (e: unknown) => {
  if (e instanceof ApiError) {
    const d = e.detail as { erreurs?: string[]; fields?: { erreurs?: string[] } } | null;
    const errs = d?.erreurs ?? d?.fields?.erreurs;
    return errs?.length ? `${e.message} : ${errs.join(' ; ')}` : e.message;
  }
  return (e as Error)?.message || 'Échec';
};
const fmt = (n: number) => n.toLocaleString('fr-FR');

function telecharger(nom: string, contenu: unknown) {
  const blob = new Blob([`${JSON.stringify(contenu, null, 2)}\n`], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function RolesPage() {
  const qc = useQueryClient();
  const { push } = useToast();
  const [archives, setArchives] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState<Profil | null>(null);
  const [versionChargee, setVersionChargee] = useState<number | null>(null); // null = création
  const [onglet, setOnglet] = useState<Onglet>('Général');
  const [modifie, setModifie] = useState(false);
  const fichierRef = useRef<HTMLInputElement>(null);

  const liste = useQuery({ queryKey: ['roles', archives], queryFn: () => apiGet<ResumeRole[]>(`/api/roles${archives ? '?archives=1' : ''}`) });

  const ouvrir = async (id: string) => {
    if (modifie && !confirm('Abandonner les modifications non enregistrées ?')) return;
    try {
      const r = await apiGet<{ profil: Profil }>(`/api/roles/${id}`);
      setSelId(id); setBrouillon(r.profil); setVersionChargee(r.profil.version); setModifie(false);
    } catch (e) { push(msg(e), 'error'); }
  };
  const nouveau = (modele: Profil = NOUVEAU) => {
    if (modifie && !confirm('Abandonner les modifications non enregistrées ?')) return;
    setSelId(null); setBrouillon(structuredClone(modele)); setVersionChargee(null); setModifie(true); setOnglet('Général');
  };
  const maj = (f: (p: Profil) => void) => setBrouillon(b => { if (!b) return b; const c = structuredClone(b); f(c); setModifie(true); return c; });

  const enregistrer = async () => {
    if (!brouillon) return;
    try {
      let p: Profil;
      if (versionChargee == null) p = await apiPost<Profil>('/api/roles', brouillon);
      else {
        const note = prompt('Note de version (facultative) :', '') ?? '';
        p = await apiPut<Profil>(`/api/roles/${selId}`, { profil: brouillon, version: versionChargee, note });
      }
      setSelId(p.id); setBrouillon(p); setVersionChargee(p.version); setModifie(false);
      qc.invalidateQueries({ queryKey: ['roles'] });
      qc.invalidateQueries({ queryKey: ['roles-historique', p.id] });
      push(`Rôle enregistré (version ${p.version}).`, 'success');
    } catch (e) { push(msg(e), 'error'); }
  };

  const dupliquer = async () => {
    if (!selId) return;
    const id = prompt('Identifiant du nouveau rôle (minuscules et tirets) :', `${selId}-copie`);
    if (!id) return;
    try {
      const p = await apiPost<Profil>(`/api/roles/${selId}/dupliquer`, { id });
      qc.invalidateQueries({ queryKey: ['roles'] });
      setModifie(false); await ouvrir(p.id);
      push('Rôle dupliqué.', 'success');
    } catch (e) { push(msg(e), 'error'); }
  };

  const archiver = async (archive: boolean) => {
    if (!selId || (archive && !confirm(`Archiver le rôle « ${selId} » ? (réversible)`))) return;
    try {
      await apiPost(`/api/roles/${selId}/archiver`, { archive });
      qc.invalidateQueries({ queryKey: ['roles'] });
      push(archive ? 'Rôle archivé.' : 'Rôle désarchivé.', 'success');
    } catch (e) { push(msg(e), 'error'); }
  };

  const exporterTout = async () => {
    try { telecharger('staff-roles.json', await apiGet('/api/roles/export')); } catch (e) { push(msg(e), 'error'); }
  };
  const importer = async (f: File) => {
    try {
      const json = JSON.parse(await f.text());
      const profils = Array.isArray(json) ? json : json.profils ?? [json];
      const b = await apiPost<{ crees: string[]; modifies: string[]; inchanges: string[]; erreurs: string[] }>('/api/roles/import', { profils });
      qc.invalidateQueries({ queryKey: ['roles'] });
      push(`Import : ${b.crees.length} créé(s), ${b.modifies.length} modifié(s), ${b.inchanges.length} inchangé(s)${b.erreurs.length ? `, erreurs : ${b.erreurs.join(' | ')}` : ''}.`, b.erreurs.length ? 'error' : 'success');
    } catch (e) { push(`Import impossible : ${msg(e)}`, 'error'); }
  };

  const actuel = liste.data?.find(r => r.id === selId);

  return (
    <StaffCadre actif="roles" ecran="detail">
      <div className="st-roles">
        <LegendeTitle
          sous="Profils de session réutilisables : CLI, modèle, effort, consigne, skills, outils et budget. Une session = rôle + mission."
          actions={<>
            <ChamferButton onClick={() => nouveau()} icone={<Plus className="size-4" aria-hidden="true" />}>Nouveau rôle</ChamferButton>
            <ChamferButton ton="marine" taille="petit" onClick={exporterTout}>Exporter tout</ChamferButton>
            <ChamferButton ton="marine" taille="petit" onClick={() => fichierRef.current?.click()}>Importer…</ChamferButton>
            <input ref={fichierRef} type="file" accept="application/json,.json" hidden
              onChange={e => { const f = e.target.files?.[0]; if (f) importer(f); e.target.value = ''; }} />
          </>}
        >
          L’atelier des <em>rôles</em>
        </LegendeTitle>

        <div className="st-roles-grille">
          <LegendePanel titre={<>Rôles <span className="st-compteur">{liste.data?.length ?? 0}</span></>} icone={<Users className="size-5" aria-hidden="true" />} serre>
            <label className="checkbox-row"><input type="checkbox" checked={archives} onChange={e => setArchives(e.target.checked)} /> Afficher les archivés</label>
            {liste.isLoading && <p className="meta">Chargement…</p>}
            {liste.error && <p className="hint">{msg(liste.error)}</p>}
            <ul className="st-roles-liste">
              {liste.data?.map(r => (
                <li key={r.id}>
                  <button type="button" onClick={() => ouvrir(r.id)} aria-current={r.id === selId ? 'true' : undefined}
                    className={'st-role' + (r.id === selId ? ' choisi' : '') + (r.archive ? ' archive' : '')}>
                    <strong>{r.nom} <span className="meta">v{r.version}</span></strong>
                    <small>{r.cli} · {r.modele} · {r.effort} · ~{fmt(r.tokens_consigne)} tok · {fmt(r.budget_session)} budget</small>
                    {r.etiquettes.length > 0 && <small>{r.etiquettes.map(e => `#${e}`).join(' ')}</small>}
                  </button>
                </li>
              ))}
            </ul>
            {liste.data?.length === 0 && <p className="empty">Aucun rôle.</p>}
          </LegendePanel>

          {!brouillon ? (
            <LegendePanel titre="Rôle" icone={<ScrollText className="size-5" aria-hidden="true" />}>
              <p className="empty">Choisis un rôle à gauche, ou crée-en un.</p>
            </LegendePanel>
          ) : (
            <div className="flex min-w-0 flex-col gap-3">
              <LegendePanel titre={<>{brouillon.nom} {versionChargee != null && <span className="st-compteur">v{versionChargee}</span>}</>} icone={<ScrollText className="size-5" aria-hidden="true" />}
                action={modifie ? <LegendeBadge ton="or">modifié</LegendeBadge> : undefined}>
                <div className="st-roles-tete">
                  <p className="meta">{versionChargee == null ? 'Nouveau rôle (non enregistré)' : brouillon.id}</p>
                  <div className="actions">
                    <ChamferButton taille="petit" onClick={enregistrer} disabled={!modifie}>Enregistrer</ChamferButton>
                    {selId && <LegendeButton onClick={dupliquer}>Dupliquer</LegendeButton>}
                    {selId && <LegendeButton onClick={() => telecharger(`${brouillon.id}.json`, brouillon)}>Exporter</LegendeButton>}
                    {selId && (actuel?.archive
                      ? <LegendeButton variante="discret" onClick={() => archiver(false)}>Désarchiver</LegendeButton>
                      : <LegendeButton variante="danger" onClick={() => archiver(true)}>Archiver</LegendeButton>)}
                  </div>
                </div>
              </LegendePanel>
              <LegendeTabs libelle="Fiche du rôle" valeur={onglet} onChange={c => setOnglet(c as Onglet)}
                onglets={ONGLETS.filter(o => o !== 'Historique' || selId).map(o => ({ cle: o, libelle: o }))}>
                <LegendePanel>
                  {onglet === 'Général' && <OngletGeneral p={brouillon} maj={maj} creation={versionChargee == null} />}
                  {onglet === 'Consigne' && <OngletConsigne p={brouillon} maj={maj} />}
                  {onglet === 'Skills' && <OngletSkills p={brouillon} maj={maj} />}
                  {onglet === 'Outils' && <OngletOutils p={brouillon} maj={maj} />}
                  {onglet === 'Budget' && <OngletBudget p={brouillon} maj={maj} />}
                  {onglet === 'Essai' && <OngletEssai p={brouillon} enregistre={versionChargee != null && !modifie} />}
                  {onglet === 'Historique' && selId && (
                    <OngletHistorique id={selId} onRestaure={p => { setBrouillon(p); setVersionChargee(p.version); setModifie(false); qc.invalidateQueries({ queryKey: ['roles'] }); }} />
                  )}
                </LegendePanel>
              </LegendeTabs>
            </div>
          )}
        </div>
      </div>
    </StaffCadre>
  );
}

type Maj = (f: (p: Profil) => void) => void;

function OngletGeneral({ p, maj, creation }: { p: Profil; maj: Maj; creation: boolean }) {
  const modeles = modelesPour(p.cli);
  const efforts = effortsPour(p.cli);
  const changerCli = (cli: 'claude' | 'codex' | 'grok') => maj(x => {
    x.cli = cli;
    if (cli === 'grok') {
      // Grok (abonnement X Premium) : full auto par défaut (bypassPermissions), interdits de l'onglet Outils en --deny.
      x.modele = 'grok-4.7'; if (!(EFFORTS_GROK as readonly string[]).includes(x.effort)) x.effort = 'medium';
      x.codex = null; x.permission = null;
    } else if (cli === 'codex') {
      x.modele = 'gpt-6.2-sol'; if (!(EFFORTS_CODEX as readonly string[]).includes(x.effort)) x.effort = 'medium';
      x.codex = x.codex ?? { approbation: 'on-request', bac_a_sable: 'workspace-write', reseau: false, ecriture_en_plus: [] }; x.permission = null;
    } else {
      x.modele = 'sonnet'; x.permission = x.permission ?? 'acceptEdits'; x.codex = null;
    }
  });
  return (
    <>
      <div className="form-row">
        <label>Identifiant</label>
        <input type="text" value={p.id} disabled={!creation} onChange={e => maj(x => { x.id = e.target.value.toLowerCase(); })} />
        <p className="hint">Minuscules, chiffres et tirets. Non modifiable après création (duplique pour renommer).</p>
      </div>
      <div className="form-row"><label>Nom</label><input type="text" value={p.nom} onChange={e => maj(x => { x.nom = e.target.value; })} /></div>
      <div className="form-row"><label>Description</label><input type="text" value={p.description} onChange={e => maj(x => { x.description = e.target.value; })} /></div>
      <div className="form-row">
        <label>Étiquettes (séparées par des virgules)</label>
        <input type="text" value={p.etiquettes.join(', ')} onChange={e => maj(x => { x.etiquettes = e.target.value.split(',').map(s => s.trim()).filter(Boolean); })} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
        <div className="form-row">
          <label>CLI</label>
          <select value={p.cli} onChange={e => changerCli(e.target.value as 'claude' | 'codex' | 'grok')}>
            <option value="claude">Claude Code</option><option value="codex">Codex</option><option value="grok">Grok (abonnement)</option>
          </select>
        </div>
        <div className="form-row">
          <label>Modèle</label>
          <select value={p.modele} onChange={e => maj(x => { x.modele = e.target.value; })}>
            {!modeles.includes(p.modele) && <option value={p.modele}>{p.modele}</option>}
            {modeles.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <p className="hint">Le moins cher qui fait le travail : haiku &lt; sonnet &lt; opus.</p>
        </div>
        <div className="form-row">
          <label>Effort</label>
          <select value={p.effort} onChange={e => maj(x => { x.effort = e.target.value; })}>
            {efforts.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className="form-row"><label>Machine préférée</label><input type="text" value={p.machine} onChange={e => maj(x => { x.machine = e.target.value; })} /></div>
      </div>
      {p.cli === 'claude' ? (
        <div className="form-row">
          <label>Mode de permission</label>
          <select value={p.permission ?? 'default'} onChange={e => maj(x => { x.permission = e.target.value as Profil['permission']; })}>
            {PERMISSIONS.map(m => <option key={m} value={m} disabled={m === 'plan'}>{m === 'plan' ? 'plan (bloque le full auto)' : m}</option>)}
          </select>
          <p className="hint">plan = lecture seule ; acceptEdits = modifications de fichiers acceptées ; manual/default = chaque outil sensible passe par toi.</p>
        </div>
      ) : p.cli === 'grok' ? (
        <p className="hint">Grok (CLI xAI, abonnement X Premium) : full auto (bypassPermissions) ; les interdits de l'onglet Outils sont passés en <code>--deny</code>. Pas de demande de permission au hub.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <div className="form-row">
            <label>Approbation</label>
            <select value={p.codex?.approbation} onChange={e => maj(x => { if (x.codex) x.codex.approbation = e.target.value as never; })}>
              {APPROBATIONS_CODEX.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Bac à sable</label>
            <select value={p.codex?.bac_a_sable} onChange={e => maj(x => { if (x.codex) x.codex.bac_a_sable = e.target.value as never; })}>
              {BACS_A_SABLE.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <label className="checkbox-row"><input type="checkbox" checked={Boolean(p.codex?.reseau)} onChange={e => maj(x => { if (x.codex) x.codex.reseau = e.target.checked; })} /> Réseau autorisé dans le bac à sable</label>
        </div>
      )}
    </>
  );
}

function OngletConsigne({ p, maj }: { p: Profil; maj: Maj }) {
  const texte = p.consigne.join('\n');
  const [apercu, setApercu] = useState<Apercu | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { apiPost<Apercu>('/api/roles/apercu', { profil: p, mission: '' }).then(setApercu).catch(() => setApercu(null)); }, 400);
    return () => clearTimeout(t);
  }, [p]);
  return (
    <>
      <div className="form-row">
        <label>Consigne système du rôle (un paragraphe par ligne)</label>
        <textarea rows={16} value={texte} onChange={e => maj(x => { x.consigne = e.target.value.split('\n'); })} style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.85rem' }} />
        <p className="hint">
          Consigne du rôle : ~{fmt(estimerTokens(texteConsigne(p.consigne)))} tokens.
          {apercu?.ok && <> Consigne complète (règles communes + rôle + outils + mémoire, sans mission ni protocole eq) : ~{fmt(apercu.tokens_consigne ?? 0)} tokens.</>}
          {' '}Stable pendant toute la session (cache de prompt) : garde-la courte, mets le variable dans la mission.
        </p>
      </div>
      {apercu && !apercu.ok && <div className="hint st-erreur-texte">À corriger : {apercu.erreurs?.join(' ; ')}</div>}
    </>
  );
}

function useCatalogue(machine: string) {
  return useQuery({ queryKey: ['roles-catalogue', machine], queryFn: () => apiGet<Catalogue>(`/api/roles/catalogue?machine=${encodeURIComponent(machine)}`), staleTime: 60_000 });
}

function OngletSkills({ p, maj }: { p: Profil; maj: Maj }) {
  const cat = useCatalogue(p.machine);
  const [filtre, setFiltre] = useState('');
  const [tous, setTous] = useState(false);
  const plugins = useMemo(() => {
    const f = filtre.trim().toLowerCase();
    return (cat.data?.plugins ?? []).filter(pl =>
      (tous || p.plugins.includes(pl.id) || f) && (!f || pl.id.toLowerCase().includes(f) || pl.skills.some(s => s.toLowerCase().includes(f))));
  }, [cat.data, filtre, tous, p.plugins]);
  if (p.cli === 'grok') return <p className="hint">Grok : pas de plugins Claude (ni serveurs MCP de Claude, coupés par défaut).</p>;
  if (p.cli === 'codex') return <p className="hint">Codex : pas de plugins Claude. Décris les outils utiles dans la consigne ou l'onglet Outils (outils maison).</p>;
  if (cat.isLoading) return <p className="meta">Inventaire de {p.machine}…</p>;
  if (!cat.data?.disponible) return <p className="hint">{cat.data?.raison ?? 'Inventaire indisponible.'}</p>;
  const basculerPlugin = (id: string, on: boolean) => maj(x => {
    x.plugins = on ? [...new Set([...x.plugins, id])] : x.plugins.filter(v => v !== id);
    if (!on) { const nom = id.split('@')[0]; x.skills = x.skills.filter(s => !s.startsWith(`${nom}:`)); }
  });
  const basculerSkill = (pl: string, s: string, on: boolean) => maj(x => {
    x.skills = on ? [...new Set([...x.skills, s])] : x.skills.filter(v => v !== s);
    if (on && !x.plugins.includes(pl)) x.plugins.push(pl);
  });
  const inconnus = p.skills.filter(s => !cat.data!.plugins.some(pl => pl.skills.includes(s)));
  return (
    <>
      <p className="hint">
        Plugins chargés dans la session : {p.plugins.length} (liste blanche ; tous les autres sont coupés — chaque plugin ajoute ses skills au prompt).
        Skills cochés = signalés dans la consigne. Inventaire réel de <strong>{cat.data.machine}</strong>.
      </p>
      {inconnus.length > 0 && <p className="hint st-erreur-texte">Absents de la machine : {inconnus.join(', ')}</p>}
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '0.5rem' }}>
        <input type="search" placeholder="Chercher un plugin ou un skill…" value={filtre} onChange={e => setFiltre(e.target.value)} />
        <label className="checkbox-row"><input type="checkbox" checked={tous} onChange={e => setTous(e.target.checked)} /> Tout afficher ({cat.data.plugins.length})</label>
      </div>
      <div style={{ maxHeight: 520, overflow: 'auto' }}>
        {plugins.map(pl => (
          <details key={pl.id} open={p.plugins.includes(pl.id)} style={{ marginBottom: '0.25rem' }}>
            <summary>
              <label onClick={e => e.stopPropagation()}>
                <input type="checkbox" checked={p.plugins.includes(pl.id)} onChange={e => basculerPlugin(pl.id, e.target.checked)} /> {pl.id}
              </label>
              <span className="meta"> · {pl.skills.length} skill(s){pl.actifGlobal ? '' : ' · inactif globalement'}</span>
            </summary>
            <div style={{ paddingLeft: '1.5rem', columns: '2 220px' }}>
              {pl.skills.map(s => (
                <label key={s} className="checkbox-row" style={{ display: 'block' }}>
                  <input type="checkbox" checked={p.skills.includes(s)} onChange={e => basculerSkill(pl.id, s, e.target.checked)} /> {s.split(':')[1]}
                </label>
              ))}
            </div>
          </details>
        ))}
        {plugins.length === 0 && <p className="meta">Aucun plugin choisi. Cherche ou coche « Tout afficher ».</p>}
      </div>
    </>
  );
}

function OngletOutils({ p, maj }: { p: Profil; maj: Maj }) {
  const cat = useCatalogue(p.machine);
  const basculer = (outil: string, liste: 'autorises' | 'interdits', on: boolean) => maj(x => {
    const autre = liste === 'autorises' ? 'interdits' : 'autorises';
    x.outils[liste] = on ? [...new Set([...x.outils[liste], outil])] : x.outils[liste].filter(v => v !== outil);
    if (on) x.outils[autre] = x.outils[autre].filter(v => v !== outil);
  });
  return (
    <>
      {p.cli === 'claude' || p.cli === 'grok' ? (
        <>
          <p className="hint">Règles de permission Claude Code (ex. <code>Bash(npm test*)</code>, <code>Read(**/.env)</code>). Les interdits l'emportent. <code>Bash(eq *)</code> est toujours autorisé par Staff.</p>
          <table className="table">
            <thead><tr><th>Outil natif</th><th>Autorisé</th><th>Interdit</th></tr></thead>
            <tbody>
              {(cat.data?.outilsClaude ?? []).map(o => (
                <tr key={o}><td>{o}</td>
                  <td><input type="checkbox" checked={p.outils.autorises.includes(o)} onChange={e => basculer(o, 'autorises', e.target.checked)} /></td>
                  <td><input type="checkbox" checked={p.outils.interdits.includes(o)} onChange={e => basculer(o, 'interdits', e.target.checked)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-row">
              <label>Autorisés (une règle par ligne)</label>
              <textarea rows={10} value={p.outils.autorises.join('\n')} onChange={e => maj(x => { x.outils.autorises = lignes(e.target.value); })} />
            </div>
            <div className="form-row">
              <label>Interdits (une règle par ligne)</label>
              <textarea rows={10} value={p.outils.interdits.join('\n')} onChange={e => maj(x => { x.outils.interdits = lignes(e.target.value); })} />
            </div>
          </div>
        </>
      ) : <p className="hint">Codex : les droits passent par le bac à sable et l'approbation (onglet Général).</p>}
      <h3>Outils maison</h3>
      {cat.data?.outilsMaison && (
        <p className="meta">Sur {cat.data.machine} : {cat.data.outilsMaison.map(o => `${o.nom} ${o.present ? '✓' : '✗'}`).join(' · ')}</p>
      )}
      {p.outils_maison.map((o, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: '140px 1fr 1fr auto', gap: '0.5rem', marginBottom: '0.4rem' }}>
          <input type="text" value={o.nom} placeholder="nom" onChange={e => maj(x => { x.outils_maison[i].nom = e.target.value; })} />
          <input type="text" value={o.commande} placeholder="commande" onChange={e => maj(x => { x.outils_maison[i].commande = e.target.value; })} />
          <input type="text" value={o.usage} placeholder="usage" onChange={e => maj(x => { x.outils_maison[i].usage = e.target.value; })} />
          <button type="button" className="btn btn-ghost" onClick={() => maj(x => { x.outils_maison.splice(i, 1); })}>✕</button>
        </div>
      ))}
      <button type="button" className="btn btn-ghost" onClick={() => maj(x => { x.outils_maison.push({ nom: '', commande: '', usage: '' }); })}>+ Outil maison</button>
    </>
  );
}

function OngletBudget({ p, maj }: { p: Profil; maj: Maj }) {
  const nombre = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
        <div className="form-row">
          <label>Budget par session (tokens équivalents)</label>
          <input type="number" min={0} step={10000} value={p.budget.tokens_session} onChange={e => maj(x => { x.budget.tokens_session = nombre(e.target.value); })} />
          <p className="hint">Lecture du cache comptée à 10 %. Dépassement → pause + notification. 0 = illimité.</p>
        </div>
        <div className="form-row">
          <label>Budget par tâche</label>
          <input type="number" min={0} step={10000} value={p.budget.tokens_tache} onChange={e => maj(x => { x.budget.tokens_tache = nombre(e.target.value); })} />
        </div>
        <div className="form-row">
          <label>Rotation de contexte à {Math.round(p.rotation.seuil_contexte * 100)} %</label>
          <input type="range" min={0.1} max={0.95} step={0.05} value={p.rotation.seuil_contexte} onChange={e => maj(x => { x.rotation.seuil_contexte = Number(e.target.value); })} />
          <p className="hint">Au-delà, la session est remplacée par une neuve amorcée d'un résumé.</p>
        </div>
      </div>
      <div className="form-row">
        <label>Portée mémoire préchargée (@id MSCM, une par ligne ; {'{projet}'} = projet de la session)</label>
        <textarea rows={4} value={p.memoire.portee.join('\n')} onChange={e => maj(x => { x.memoire.portee = lignes(e.target.value); })} />
      </div>
      <div className="form-row">
        <label>Préchargement</label>
        <select value={p.memoire.prechargement} onChange={e => maj(x => { x.memoire.prechargement = e.target.value as 'index' | 'aucun'; })}>
          <option value="index">Index (@id + @human) de la portée</option>
          <option value="aucun">Aucun (lecture à la demande)</option>
        </select>
      </div>
      <div className="form-row">
        <label>Secrets injectés par le hub (NOM=/opt/staff/.secrets/fichier, une par ligne)</label>
        <textarea rows={2} value={Object.entries(p.secrets_env).map(([k, v]) => `${k}=${v}`).join('\n')}
          onChange={e => maj(x => { x.secrets_env = Object.fromEntries(lignes(e.target.value).map(l => { const i = l.indexOf('='); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, '']; })); })} />
        <p className="hint">Le hub lit le fichier et place sa valeur dans l'environnement de la session ; le profil ne contient que le chemin.</p>
      </div>
      <div className="form-row">
        <label>Variables d'environnement (NOM=valeur, une par ligne — jamais de secret)</label>
        <textarea rows={3} value={Object.entries(p.env).map(([k, v]) => `${k}=${v}`).join('\n')}
          onChange={e => maj(x => { x.env = Object.fromEntries(lignes(e.target.value).map(l => { const i = l.indexOf('='); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1)] : [l, '']; })); })} />
      </div>
    </>
  );
}

function OngletEssai({ p, enregistre }: { p: Profil; enregistre: boolean }) {
  const { push } = useToast();
  const [mission, setMission] = useState('Essai rapide du rôle : présente-toi en une ligne, liste les outils que tu peux utiliser, puis termine.');
  const [projet, setProjet] = useState('');
  const [dossier, setDossier] = useState('/opt/staff');
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [resultat, setResultat] = useState<string>('');
  const voir = async () => {
    try { setApercu(await apiPost<Apercu>('/api/roles/apercu', { profil: p, mission, projet: projet || null })); } catch (e) { push(msg(e), 'error'); }
  };
  const lancer = async () => {
    try {
      const nom = `essai-${p.id}-${new Date().toISOString().slice(5, 16).replace(/[-:T]/g, '')}`.slice(0, 60);
      const r = await apiPost<{ id: number; nom: string; etat: string }>('/api/staff/sessions',
        { profil_id: p.id, nom, dossier, machine: p.machine, projet: projet || undefined, mission, demarrer: true });
      setResultat(`Session « ${r.nom} » créée (n° ${r.id}, état ${r.etat}). Suis-la dans Sessions.`);
    } catch (e) {
      setResultat(e instanceof ApiError && e.status === 404 ? 'API des sessions pas encore disponible sur ce hub.' : msg(e));
    }
  };
  return (
    <>
      <div className="form-row"><label>Mission de test</label><textarea rows={4} value={mission} onChange={e => setMission(e.target.value)} /></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
        <div className="form-row"><label>Projet (facultatif)</label><input type="text" value={projet} onChange={e => setProjet(e.target.value)} placeholder="ex. sns" /></div>
        <div className="form-row"><label>Dossier de travail</label><input type="text" value={dossier} onChange={e => setDossier(e.target.value)} /></div>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-ghost" onClick={voir}>Aperçu du lancement</button>
        <button type="button" className="btn" onClick={lancer} disabled={!enregistre} title={enregistre ? '' : 'Enregistre le rôle avant de l\'essayer'}>Lancer une session de test</button>
      </div>
      {!enregistre && <p className="hint">Enregistre le rôle d'abord : l'essai utilise la version en base.</p>}
      {resultat && <p className="hint">{resultat}</p>}
      {apercu && (apercu.ok
        ? <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem', maxHeight: 420, overflow: 'auto' }}>{`~${fmt(apercu.tokens_consigne ?? 0)} tokens de consigne (hors protocole eq)\n\n${JSON.stringify(apercu.lancement, null, 2)}`}</pre>
        : <p className="hint">À corriger : {apercu.erreurs?.join(' ; ')}</p>)}
    </>
  );
}

function OngletHistorique({ id, onRestaure }: { id: string; onRestaure: (p: Profil) => void }) {
  const { push } = useToast();
  const h = useQuery({ queryKey: ['roles-historique', id], queryFn: () => apiGet<EntreeHistorique[]>(`/api/roles/${id}/historique`) });
  const [vue, setVue] = useState<{ v: number; p: Profil } | null>(null);
  const voir = async (v: number) => { try { setVue({ v, p: await apiGet<Profil>(`/api/roles/${id}/versions/${v}`) }); } catch (e) { push(msg(e), 'error'); } };
  const restaurer = async (v: number) => {
    if (!confirm(`Revenir au contenu de la version ${v} ? (une nouvelle version est créée, rien n'est perdu)`)) return;
    try { const p = await apiPost<Profil>(`/api/roles/${id}/restaurer`, { version: v }); onRestaure(p); h.refetch(); push(`Version ${v} restaurée (nouvelle version ${p.version}).`, 'success'); }
    catch (e) { push(msg(e), 'error'); }
  };
  if (h.isLoading) return <p className="meta">Chargement…</p>;
  return (
    <>
      <table className="table">
        <thead><tr><th>Version</th><th>Date</th><th>Champs modifiés</th><th>Note</th><th /></tr></thead>
        <tbody>
          {h.data?.map((e, i) => (
            <tr key={e.version}>
              <td>v{e.version}{i === 0 ? ' (actuelle)' : ''}</td>
              <td className="meta">{new Date(e.cree_le).toLocaleString('fr-FR')}</td>
              <td className="meta">{e.champs.join(', ') || '—'}</td>
              <td>{e.note}</td>
              <td className="actions">
                <button type="button" className="btn btn-ghost" onClick={() => voir(e.version)}>Voir</button>
                {i > 0 && <button type="button" className="btn btn-ghost" onClick={() => restaurer(e.version)}>Restaurer</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {vue && <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem', maxHeight: 420, overflow: 'auto' }}>{`Version ${vue.v}\n${JSON.stringify(vue.p, null, 2)}`}</pre>}
    </>
  );
}
