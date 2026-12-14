/*
 * @id     staff.ui.compte
 * @do     afficher_compte_et_resumes
 * @role   interface
 * @layer  presentation
 * @human  Staff : consommation du jour, résumé des tâches, mon compte (mot de passe, 2FA), pièces, notifications navigateur.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowDown, Paperclip, X, ChevronDown, ChevronRight, Check, MoreHorizontal, Hand, HelpCircle, AlertTriangle, MessageSquareReply, Plus, RotateCcw, Send, Square, OctagonX, Pause, Play, Wrench, Mail, ScrollText, Users, BarChart3, ListChecks, Sparkles, Wallet, Archive, Trash2 } from 'lucide-react';
import { apiGet, apiPost, api, apiDelete, ApiError } from '../../api/client';
import { normaliserNom, proposerNom } from '@shared/saisie';
import { arbreEquipe, compterSessions, type Noeud } from '@shared/arbre';
import { TwoFactorSettings } from '../../components/TwoFactorSettings';
import { StaffInterdits } from '../StaffInterdits';
import { LegendeBadge, LegendeButton, LegendePanel } from '@/components/ui/legende-kit';
import { ChamferButton } from '@/components/ui/chamfer-button';
import { ResourceGauge } from '@/components/ui/resource-gauge';
import { BoutonPauseGenerale, Cloche, PiecesNotif, PastilleEtat, PointEtat, StaffCadre, dateHeure, depuis, etatDe, fmt, heure, heureCourte, type CleOnglet, type Notif, type PieceReseau } from '../../components/StaffCadre';

import { Session, Role } from './types';
import { marquerPushActif, cleVersOctets } from './outils';

export function ConsoJour() {
  const [l, setL] = useState<any[] | null>(null);
  useEffect(() => {
    const f = () => apiGet<any[]>('/api/staff/usage').then(setL).catch(() => setL([]));
    void f(); const t = setInterval(f, 60_000); return () => clearInterval(t);
  }, []);
  const jour = l?.length ? l.map((u) => String(u.jour).slice(0, 10)).sort().pop() : null;
  const rangs = (l ?? []).filter((u) => String(u.jour).slice(0, 10) === jour).sort((a, b) => Number(b.tokens_eq) - Number(a.tokens_eq)).slice(0, 8);
  const max = Math.max(1, ...rangs.map((u) => Number(u.tokens_eq) || 0));
  const total = rangs.reduce((n, u) => n + (Number(u.tokens_eq) || 0), 0);
  return (
    <LegendePanel titre="Consommation du jour" icone={<BarChart3 className="size-5" aria-hidden="true" />} serre
      action={jour ? <small className="st-total">{fmt(total)}</small> : undefined}>
      {l == null && <p className="st-vide">Chargement…</p>}
      {l && !rangs.length && <p className="st-vide">Rien de consommé.</p>}
      {rangs.map((u, i) => <ResourceGauge key={i} libelle={u.nom} valeur={Number(u.tokens_eq) || 0} max={max} teinte="magie" seuilBas={0} formater={fmt} />)}
    </LegendePanel>
  );
}

export const TON_TACHE: Record<string, 'en_cours' | 'danger' | 'terminee' | 'preparation'> = { en_cours: 'en_cours', bloquee: 'danger', faite: 'terminee' };

export function TachesResume({ onTout }: { onTout: () => void }) {
  const [l, setL] = useState<any[] | null>(null);
  useEffect(() => {
    const f = () => apiGet<any[]>('/api/staff/taches').then(setL).catch(() => setL([]));
    void f(); const t = setInterval(f, 60_000); return () => clearInterval(t);
  }, []);
  const ouvertes = (l ?? []).filter((t) => t.etat !== 'faite').slice(0, 6);
  return (
    <LegendePanel titre="Tâches" icone={<ListChecks className="size-5" aria-hidden="true" />} serre action={<LegendeButton petit onClick={onTout}>Tout voir</LegendeButton>}>
      {l && !ouvertes.length && <p className="st-vide">Aucune tâche ouverte.</p>}
      <ul className="st-taches-mini">
        {ouvertes.map((t) => (
          <li key={t.id}><strong>T{t.id}</strong><span>{t.titre}<small>{t.assigne ? ` · ${t.assigne}` : ''}</small></span><LegendeBadge ton={TON_TACHE[t.etat] ?? 'preparation'}>{String(t.etat).replace('_', ' ')}</LegendeBadge></li>
        ))}
      </ul>
    </LegendePanel>
  );
}

/* -------------------------------------------------------------------------- */
/* Écrans annexes                                                              */
/* -------------------------------------------------------------------------- */

/** Menu ⋯ → Mon compte : changement de mot de passe et double authentification (seules routes de compte ouvertes). */
export function MonCompte() {
  return (
    <div className="st-interdits">
      <FormMdp titre="Changer mon mot de passe" />
      <LegendePanel titre="Double authentification (TOTP)"><TwoFactorSettings /></LegendePanel>
    </div>
  );
}

export function ChoisirMdp() {
  return <StaffCadre actif="sessions" ecran="detail"><div className="st-seul"><FormMdp titre="Choisis ton mot de passe" premiere /></div></StaffCadre>;
}

export function FormMdp({ titre, premiere }: { titre: string; premiere?: boolean }) {
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const valider = async () => {
    setErr(null); setOk(false);
    if (f.next !== f.confirm) { setErr('Les deux mots de passe diffèrent.'); return; }
    try {
      await apiPost('/api/admin/account/password', { current: f.current, next: f.next });
      if (premiere) location.reload(); else { setOk(true); setF({ current: '', next: '', confirm: '' }); }
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <LegendePanel titre={titre}>
      <p>{premiere ? 'Première connexion : remplace le mot de passe initial par le tien' : 'Nouveau mot de passe'} (10 caractères au moins, lettres et chiffres).</p>
      <label className="lg-champ"><span className="lg-champ-libelle">Mot de passe actuel{premiere ? ' (initial)' : ''}</span><input type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></label>
      <label className="lg-champ"><span className="lg-champ-libelle">Nouveau mot de passe</span><input type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></label>
      <label className="lg-champ"><span className="lg-champ-libelle">Confirmation</span><input type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></label>
      {err && <p className="st-alerte" role="alert">{err}</p>}
      {ok && <p className="st-note" role="status">Mot de passe changé.</p>}
      <div><ChamferButton disabled={!f.current || !f.next} onClick={valider}>Enregistrer</ChamferButton></div>
    </LegendePanel>
  );
}

/** Fichiers montrés par un agent : lien d'aperçu (Tailscale) en premier, bouton « Aperçu » pour les pages HTML. */
export function Pieces({ pieces }: { pieces: PieceReseau[] }) {
  return <PiecesNotif pieces={pieces} boutonApercu />;
}

export function NotifNavigateur() {
  const pushPossible = typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window;
  const [etat, setEtat] = useState<'inconnu' | 'actif' | 'inactif' | 'indisponible' | 'refuse'>(pushPossible ? 'inconnu' : 'indisponible');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!pushPossible) return;
    navigator.serviceWorker.getRegistration('/').then(async (r) => {
      const sub = await r?.pushManager.getSubscription();
      marquerPushActif(!!sub); setEtat(sub ? 'actif' : Notification.permission === 'denied' ? 'refuse' : 'inactif');
    }).catch(() => setEtat('inactif'));
  }, [pushPossible]);
  const activer = async () => {
    setMsg(null);
    try {
      if ((await Notification.requestPermission()) !== 'granted') { setEtat('refuse'); return; }
      const reg = await navigator.serviceWorker.register('/sw-staff.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const { cle } = await apiGet<{ cle: string }>('/api/staff/push/cle');
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleVersOctets(cle) as BufferSource });
      await apiPost('/api/staff/push/abonner', { abonnement: sub.toJSON() });
      marquerPushActif(true); setEtat('actif');
    } catch (e) { setMsg((e as Error).message); }
  };
  const tester = async () => { const r = await apiPost<{ envoyes: number }>('/api/staff/push/test'); setMsg(`${r.envoyes} appareil(s) notifié(s)`); };
  if (etat === 'indisponible') {
    // iPhone : le push n'existe que pour l'appli installée (Partager → Sur l'écran d'accueil).
    return <small className="st-vide">Notifications : installe Staff sur l’écran d’accueil pour les recevoir.</small>;
  }
  return (
    <div className="st-push">
      {etat === 'actif'
        ? <LegendeButton petit variante="discret" onClick={tester}>Notifications actives · tester</LegendeButton>
        : <LegendeButton petit variante="discret" onClick={activer}>Activer les notifications sur cet appareil</LegendeButton>}
      {etat === 'refuse' && <small>Notifications bloquées dans les réglages du navigateur.</small>}
      {msg && <small>{msg}</small>}
    </div>
  );
}

export function Champ({ libelle, children, large }: { libelle: string; children: React.ReactNode; large?: boolean }) {
  return <label className={'lg-champ' + (large ? ' st-large' : '')}><span className="lg-champ-libelle">{libelle}</span>{children}</label>;
}

export function NouvelleSession({ onCree, equipe, noms }: { onCree: (id: number) => void; equipe: string; noms: string[] }) {
  const [roles, setRoles] = useState<Role[]>([]);
  const [f, setF] = useState({ nom: '', profil_id: '', dossier: '', mission: '', budget_tokens: '', projet: '', equipe, modele: 'sonnet', effort: 'medium', permission: 'default' });
  const [err, setErr] = useState<string | null>(null);
  const [champs, setChamps] = useState<Record<string, string>>({});
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    apiGet<Role[]>('/api/roles').then((l) => {
      setRoles(l);
      // Rôle par défaut : développeur s'il existe, sinon le premier.
      setF((x) => (x.profil_id ? x : { ...x, profil_id: (l.find((r) => r.id === 'developpeur') ?? l[0])?.id ?? '' }));
    }).catch(() => setRoles([]));
  }, []);
  const role = useMemo(() => roles.find((r) => r.id === f.profil_id), [roles, f.profil_id]);
  const equipeNorm = normaliserNom(f.equipe, 40);
  // Nom final : saisi et normalisé, sinon proposé d'après le rôle et l'équipe (suffixe si déjà pris).
  const nomFinal = f.nom.trim() ? normaliserNom(f.nom) : proposerNom(role?.id ?? 'session', equipeNorm, noms);
  const nomPris = !!f.nom.trim() && noms.includes(nomFinal);
  const dossierDefaut = `/opt/staff/espace/${equipeNorm || nomFinal}`;
  const budgetDefaut = role?.budget_session || 1_000_000;
  const maj = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setChamps((c) => ({ ...c, [k === 'budget_tokens' ? 'budget_tokens' : k]: '' })); };
  const creer = async () => {
    setErr(null); setChamps({}); setOccupe(true);
    try {
      const budget = Number(String(f.budget_tokens).replace(/\s/g, '')) || 0;
      const corps: any = { nom: nomFinal, dossier: f.dossier.trim() || dossierDefaut, mission: f.mission, projet: f.projet || undefined, equipe: equipeNorm || undefined, demarrer: true, budget_tokens: budget > 0 ? budget : budgetDefaut };
      if (f.profil_id) corps.profil_id = f.profil_id;
      else corps.profil = { modele: f.modele, effort: f.effort, permission: f.permission };
      const s = await apiPost<Session>('/api/staff/sessions', corps);
      onCree(s.id);
    } catch (e) {
      const c = e instanceof ApiError ? e.champs : {};
      setChamps(c);
      // Le message général ne répète pas ce qui est déjà affiché sous un champ.
      setErr(Object.keys(c).some((k) => ['nom', 'dossier', 'budget_tokens', 'equipe', 'profil_id', 'mission'].includes(k)) ? 'Corrige les champs signalés.' : (e as Error).message);
    } finally { setOccupe(false); }
  };
  const Erreur = ({ k }: { k: string }) => (champs[k] ? <small className="st-champ-erreur" role="alert">{champs[k]}</small> : null);
  return (
    <LegendePanel titre="Nouvelle session" icone={<Plus className="size-5" aria-hidden="true" />}>
      <Champ libelle="Nom">
        <input value={f.nom} onChange={maj('nom')} placeholder={nomFinal} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!champs.nom || nomPris} />
      </Champ>
      <small className={'lg-champ-aide' + (nomPris ? ' st-champ-erreur' : '')}>{nomPris ? `« ${nomFinal} » existe déjà : choisis un autre nom.` : <>Nom de la session : <code>{nomFinal || '—'}</code>{f.nom.trim() ? '' : ' (proposé d’après le rôle)'}</>}</small>
      <Erreur k="nom" />
      <Champ libelle="Rôle">
        <select value={f.profil_id} onChange={maj('profil_id')}>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.nom} ({r.cli} · {r.modele} · {r.effort})</option>)}
          <option value="">— profil libre —</option>
        </select>
      </Champ>
      <Erreur k="profil_id" />
      {role && <small className="lg-champ-aide">{role.description}</small>}
      {!f.profil_id && (
        <div className="st-grille">
          <Champ libelle="Modèle"><select value={f.modele} onChange={maj('modele')}><option>haiku</option><option>sonnet</option><option>opus</option></select></Champ>
          <Champ libelle="Effort"><select value={f.effort} onChange={maj('effort')}><option>low</option><option>medium</option><option>high</option><option>xhigh</option></select></Champ>
          <Champ libelle="Permissions"><select value={f.permission} onChange={maj('permission')}><option value="default">tout demander</option><option value="acceptEdits">éditions du dossier libres</option></select></Champ>
        </div>
      )}
      <div className="st-grille">
        <Champ libelle="Équipe"><input value={f.equipe} onChange={maj('equipe')} placeholder="studio-demo" autoCapitalize="none" /></Champ>
        <Champ libelle="Budget (tokens)"><input value={f.budget_tokens} onChange={maj('budget_tokens')} placeholder={`${fmt(budgetDefaut)} (défaut)`} title="Vide ou 0 : budget par défaut du rôle" inputMode="numeric" /></Champ>
      </div>
      {f.equipe.trim() && equipeNorm !== f.equipe.trim() && <small className="lg-champ-aide">Équipe : <code>{equipeNorm}</code></small>}
      <Erreur k="equipe" /><Erreur k="budget_tokens" />
      <Champ libelle="Dossier de travail"><input value={f.dossier} onChange={maj('dossier')} placeholder={dossierDefaut} autoCapitalize="none" spellCheck={false} /></Champ>
      <small className="lg-champ-aide">Vide : <code>{dossierDefaut}</code> (créé s’il n’existe pas).</small>
      <Erreur k="dossier" />
      <Champ libelle="Mission (brief)"><textarea rows={8} value={f.mission} onChange={maj('mission')} placeholder="Ce que la session doit faire, en texte libre." /></Champ>
      <Erreur k="mission" />
      {err && <p className="st-alerte" role="alert">{err}</p>}
      <div><ChamferButton disabled={occupe || nomPris} onClick={creer} icone={<Play className="size-4" aria-hidden="true" />}>{occupe ? 'Création…' : 'Créer et démarrer'}</ChamferButton></div>
    </LegendePanel>
  );
}

export function Taches({ sessions }: { sessions: Session[] }) {
  const [l, setL] = useState<any[]>([]);
  const [f, setF] = useState({ assigne: '', titre: '', budget: '' });
  const [err, setErr] = useState<string | null>(null);
  const charger = () => apiGet<any[]>('/api/staff/taches').then(setL).catch(() => undefined);
  useEffect(() => { void charger(); }, []);
  const creer = async () => {
    setErr(null);
    try { await apiPost('/api/staff/taches', { assigne: f.assigne, titre: f.titre, budget: f.budget ? Number(f.budget) : undefined }); setF({ ...f, titre: '' }); void charger(); }
    catch (e) { setErr((e as Error).message); }
  };
  const maj = async (id: number, etat: string) => {
    const texte = prompt(etat === 'fait' ? 'Résultat (facultatif)' : 'Note');
    if (texte === null) return;
    await apiPost(`/api/staff/taches/${id}`, { etat, texte }); void charger();
  };
  return (
    <LegendePanel titre="Tâches" icone={<ListChecks className="size-5" aria-hidden="true" />}>
      <div className="st-grille">
        <Champ libelle="Assigner à"><select value={f.assigne} onChange={(e) => setF({ ...f, assigne: e.target.value })}><option value="">—</option>{sessions.map((s) => <option key={s.id}>{s.nom}</option>)}</select></Champ>
        <Champ libelle="Titre" large><input value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} /></Champ>
        <Champ libelle="Budget (tokens)"><input value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} inputMode="numeric" /></Champ>
      </div>
      <div><ChamferButton taille="petit" disabled={!f.assigne || !f.titre} onClick={creer}>Assigner</ChamferButton></div>
      {err && <p className="st-alerte" role="alert">{err}</p>}
      <div className="st-table-cadre">
        <table className="st-table"><thead><tr><th>#</th><th>état</th><th>titre</th><th>assigné</th><th>créateur</th><th>tokens</th><th><span className="sr-only">actions</span></th></tr></thead>
          <tbody>{l.map((t) => (
            <tr key={t.id} title={t.resultat ?? ''}><td>T{t.id}</td><td><LegendeBadge ton={TON_TACHE[t.etat] ?? 'preparation'}>{String(t.etat).replace('_', ' ')}</LegendeBadge></td><td>{t.titre}</td><td>{t.assigne}</td><td>{t.createur}</td>
              <td className="st-num">{fmt(t.tokens_eq)}{t.budget_tokens ? ` / ${fmt(t.budget_tokens)}` : ''}</td>
              <td>{t.etat !== 'faite' && <span className="st-actions"><LegendeButton petit variante="discret" onClick={() => maj(t.id, 'fait')}>fait</LegendeButton><LegendeButton petit variante="discret" onClick={() => maj(t.id, 'note')}>note</LegendeButton></span>}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </LegendePanel>
  );
}

export function Messages() {
  const [l, setL] = useState<any[]>([]);
  useEffect(() => { apiGet<any[]>('/api/staff/messages?limite=200').then(setL).catch(() => undefined); }, []);
  return (
    <LegendePanel titre="Messages" icone={<ScrollText className="size-5" aria-hidden="true" />}>
      {l.length === 0 && <p className="st-vide">Aucun message.</p>}
      <ol className="st-messages">
        {l.map((m) => (
          <li key={m.id}>
            <time className="st-ev-heure" dateTime={m.cree_le}>{heure(m.cree_le)}</time>
            <div>
              <p className="st-message-tete"><strong>{m.de}</strong> <code>&gt;&gt;</code> <strong>{m.a}</strong> <small>#{m.id}</small></p>
              <p className="st-message-objet">{m.objet}</p>
              {m.corps && <details><summary>Lire</summary><p className="st-message-corps">{m.corps}</p></details>}
              {(m.accuses || []).length > 0 && <small className="st-note">Accusés : {(m.accuses || []).map((a: any) => `${a.a} ${a.etat}`).join(' · ')}</small>}
            </div>
          </li>
        ))}
      </ol>
    </LegendePanel>
  );
}

export function Usage() {
  const [l, setL] = useState<any[]>([]);
  const [r, setR] = useState<any[]>([]);
  useEffect(() => {
    apiGet<any[]>('/api/staff/usage').then(setL).catch(() => undefined);
    apiGet<any[]>('/api/staff/usage/resume').then(setR).catch(() => undefined);
  }, []);
  const somme = (k: string) => r.reduce((a, x) => a + Number(x[k] || 0), 0);
  return (
    <LegendePanel titre="Consommation" icone={<BarChart3 className="size-5" aria-hidden="true" />}>
      <p className="st-note">Tokens équivalents = entrée + sortie + écriture cache + 10 % lecture cache.</p>
      <div className="st-table-cadre">
        <table className="st-table"><thead><tr><th>session</th><th>équipe</th><th>depuis le début de l’expérience</th><th>budget</th><th>total (préparation comprise)</th><th>période depuis</th></tr></thead>
          <tbody>{r.map((x) => (
            <tr key={x.nom}><td>{x.nom}</td><td>{x.equipe ?? '—'}</td><td className="st-num"><strong>{fmt(x.tokens_periode)}</strong></td><td className="st-num">{x.budget_tokens ? fmt(x.budget_tokens) : '—'}</td><td className="st-num">{fmt(x.tokens_total)}</td><td>{dateHeure(x.periode_debut)}</td></tr>
          ))}
          {r.length > 1 && <tr><td colSpan={2}><strong>Total</strong></td><td className="st-num"><strong>{fmt(somme('tokens_periode'))}</strong></td><td /><td className="st-num"><strong>{fmt(somme('tokens_total'))}</strong></td><td /></tr>}</tbody>
        </table>
      </div>
      <h3 className="st-sous-titre">Par jour</h3>
      <div className="st-table-cadre">
        <table className="st-table"><thead><tr><th>jour</th><th>session</th><th>équivalents</th><th>entrée</th><th>sortie</th><th>cache écrit</th><th>cache lu</th><th>≈ $ API</th></tr></thead>
          <tbody>{l.map((u, i) => (
            <tr key={i}><td>{String(u.jour).slice(0, 10).split('-').reverse().join('/')}</td><td>{u.nom}</td><td className="st-num"><strong>{fmt(u.tokens_eq)}</strong></td><td className="st-num">{fmt(u.entree)}</td><td className="st-num">{fmt(u.sortie)}</td><td className="st-num">{fmt(u.cache_ecrit)}</td><td className="st-num">{fmt(u.cache_lu)}</td><td className="st-num">{Number(u.cout_usd).toFixed(2)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <small className="st-note">Le coût « $ API » est l’équivalent tarif API annoncé par Claude Code ; l’abonnement Max n’est pas facturé ainsi.</small>
    </LegendePanel>
  );
}
