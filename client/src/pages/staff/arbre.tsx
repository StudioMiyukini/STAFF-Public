/*
 * @id     staff.ui.arbre
 * @do     afficher_arbre_sessions
 * @role   interface
 * @layer  presentation
 * @human  Staff : arbre des sessions par équipe et rôle, sélecteur d'équipe, ligne de session, bouton retour.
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

import { Session, Ancienne, DonneesArbre } from './types';
import { Decision } from './decisions';

export function Retour({ onClick, libelle = 'Sessions' }: { onClick: () => void; libelle?: string }) {
  return <button type="button" className="st-retour" onClick={onClick}><ArrowLeft className="size-5" aria-hidden="true" />{libelle}</button>;
}

/* -------------------------------------------------------------------------- */
/* Sessions groupées par équipe                                                */
/* -------------------------------------------------------------------------- */

export interface GroupeEquipe { cle: string; equipe: string | null; sessions: Session[]; aToi: number; actives: number; tokens: number }
export const estActive = (s: Session) => s.etat === 'au_travail' || s.etat === 'permission' || s.occupe;

/** Une section par équipe (« Sans équipe » en dernier) ; d'abord celles qui ont quelque chose « À toi » ou une session au travail. */
export function groupesEquipes(sessions: Session[], aToi: Decision[]): GroupeEquipe[] {
  const m = new Map<string, GroupeEquipe>();
  for (const s of sessions) {
    const cle = s.equipe || '';
    const g = m.get(cle) ?? { cle, equipe: s.equipe, sessions: [], aToi: 0, actives: 0, tokens: 0 };
    g.sessions.push(s); g.tokens += Number(s.tokens_eq) || 0; if (estActive(s)) g.actives++;
    m.set(cle, g);
  }
  for (const d of aToi) { const g = d.s ? m.get(d.s.equipe || '') : undefined; if (g) g.aToi++; }
  const urgent = (g: GroupeEquipe) => (g.aToi > 0 || g.actives > 0 ? 0 : 1);
  return [...m.values()].sort((a, b) => (a.cle === '' ? 1 : 0) - (b.cle === '' ? 1 : 0) || urgent(a) - urgent(b) || a.cle.localeCompare(b.cle));
}

export function SectionEquipe({ g, repliee, auto, onBasculer, onPause, onNouvelle, children }: { g: GroupeEquipe; repliee: boolean; auto?: boolean; onBasculer: () => void; onPause: () => void; onNouvelle: () => void; children: React.ReactNode }) {
  const nom = g.equipe ?? 'Sans équipe';
  const id = `st-eq-${g.cle || 'sans'}`;
  const pause = async () => {
    if (!g.equipe || !confirm(`Mettre en pause toutes les sessions de ${g.equipe} ?`)) return;
    await apiPost('/api/staff/pause-generale', { equipe: g.equipe }); onPause();
  };
  return (
    <section className="st-groupe" aria-label={`Équipe ${nom}`}>
      <div className="st-groupe-tete">
        <button type="button" className="st-groupe-bascule" aria-expanded={!repliee} aria-controls={id} onClick={onBasculer}>
          {repliee ? <ChevronRight className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
          <span className={'st-activite' + (g.actives ? ' active' : '')} aria-hidden="true" />
          <strong className="st-groupe-nom">{nom}</strong>
          {g.aToi > 0 && <span className="st-groupe-atoi" title="Décisions qui t’attendent">{g.aToi} à toi</span>}
        </button>
        <span className="st-groupe-info">{g.sessions.length} session{g.sessions.length > 1 ? 's' : ''} · {fmt(g.tokens)} tokens{g.actives ? ` · ${g.actives} au travail` : ''}{auto ? <span title="Renouvellement automatique actif tant que les objectifs ne sont pas atteints"> · ↻ auto</span> : null}</span>
        <span className="st-groupe-actions">
          {g.equipe && <button type="button" className="st-mini" onClick={pause} title={`Mettre en pause l’équipe ${g.equipe}`} aria-label={`Mettre en pause l’équipe ${g.equipe}`}><Pause className="size-4" aria-hidden="true" /><span>équipe</span></button>}
          <button type="button" className="st-mini" onClick={onNouvelle} aria-label={`Nouvelle session dans ${nom}`}><Plus className="size-4" aria-hidden="true" /><span>Nouvelle</span></button>
        </span>
      </div>
      {!repliee && <div id={id}>{children}</div>}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Arbre des sessions : chef, rôles groupés, rattachements, anciennes          */
/* -------------------------------------------------------------------------- */

export interface CtxArbre {
  parId: Map<number, Session>; anciennes: Map<number, Ancienne>; taches: Record<string, number[]>; renouv: Record<string, number>;
  roles: Record<string, string>; choix: number | null;
  plis: Record<string, boolean>; basculer: (cle: string, defaut: boolean) => void; ouvrir: (id: number) => void;
}
/** Sessions d'un nœud (récursif) : pour les totaux d'un groupe. */
export function sessionsSous(n: Noeud, parId: Map<number, Session>): Session[] {
  const s = n.type === 'session' ? parId.get(n.id) : undefined;
  return [...(s ? [s] : []), ...n.enfants.flatMap((e) => sessionsSous(e, parId))];
}

export function ArbreSessions({ equipe, sessions, cfg, ctx }: { equipe: string | null; sessions: Session[]; cfg: DonneesArbre['equipes'][number] | null; ctx: CtxArbre }) {
  const anciennes = useMemo(() => [...ctx.anciennes.values()].map((a) => ({ id: a.id, nom: a.nom })), [ctx.anciennes]);
  const a = useMemo(() => arbreEquipe(equipe, sessions.map((s) => ({ id: s.id, nom: s.nom, profil_id: s.profil_id, equipe: s.equipe, parent: s.parent, rang: s.rang })), cfg?.superviseur, anciennes),
    [equipe, sessions, cfg?.superviseur, anciennes]);
  const objectifs = cfg?.auto_renouvellement?.objectifs ?? [];
  const restants = objectifs.filter((o) => !o.fait).length;
  return (
    <>
      {cfg?.auto_renouvellement?.actif && objectifs.length > 0 && (
        <p className="st-arbre-objectifs" title={objectifs.map((o) => `${o.fait ? '☑' : '☐'} ${o.texte}`).join('\n')}>
          ↻ Objectifs : {objectifs.length - restants}/{objectifs.length} atteints
        </p>
      )}
      <ul className="st-arbre" role="tree" aria-label={`Sessions de ${equipe ?? 'sans équipe'}`}>
        {a.noeuds.map((n) => <NoeudArbre key={n.cle} n={n} niveau={1} ctx={ctx} />)}
      </ul>
    </>
  );
}

/** « <nom>-avant-AAAAMMJJhhmm » (heure UTC du renouvellement) → « jusqu'au 30/11 20:17 » (heure de Paris). */
export function dateAncienne(nom: string): string {
  const m = /-avant-(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/.exec(nom);
  if (!m) return nom;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  return 'jusqu’au ' + d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
}

export function Chevron({ ouvert, onClick, libelle }: { ouvert: boolean; onClick: () => void; libelle: string }) {
  return (
    <button type="button" className="st-noeud-chevron" aria-label={`${ouvert ? 'Replier' : 'Déplier'} ${libelle}`} aria-expanded={ouvert} onClick={onClick}>
      {ouvert ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
    </button>
  );
}

export function NoeudArbre({ n, niveau, ctx }: { n: Noeud; niveau: number; ctx: CtxArbre }) {
  if (n.type === 'groupe') {
    const ouvert = !(ctx.plis[n.cle] ?? false);
    const l = sessionsSous(n, ctx.parId);
    const actives = l.filter(estActive).length;
    const taches = l.reduce((t, s) => t + (ctx.taches[s.nom]?.length ?? 0), 0);
    const tokens = l.reduce((t, s) => t + (Number(s.tokens_eq) || 0), 0);
    return (
      <li className="st-noeud st-noeud-groupe" role="treeitem" aria-level={niveau} aria-expanded={ouvert} aria-label={`${n.libelle} : ${compterSessions(n)} session(s)`}>
        <button type="button" className="st-noeud-groupe-tete" aria-expanded={ouvert} onClick={() => ctx.basculer(n.cle, false)}>
          {ouvert ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
          <span className={'st-activite' + (actives ? ' active' : '')} aria-hidden="true" />
          <span className="st-noeud-groupe-nom">{n.libelle}</span>
          <small>{l.length} · {fmt(tokens)}{taches ? ` · ${taches} tâche${taches > 1 ? 's' : ''}` : ''}</small>
        </button>
        {ouvert && <ul className="st-arbre-enfants" role="group">{n.enfants.map((e) => <NoeudArbre key={e.cle} n={e} niveau={niveau + 1} ctx={ctx} />)}</ul>}
      </li>
    );
  }
  const s = ctx.parId.get(n.id);
  if (!s) return null;
  const aEnfants = n.enfants.length > 0 || n.anciennes.length > 0;
  const ouvert = !(ctx.plis[n.cle] ?? false);
  const cleAnc = `${n.cle}/anciennes`;
  const ancOuvertes = !(ctx.plis[cleAnc] ?? true); // anciennes repliées par défaut
  return (
    <li className="st-noeud" role="treeitem" aria-level={niveau} aria-expanded={aEnfants ? ouvert : undefined} aria-selected={s.id === ctx.choix}>
      <div className="st-noeud-ligne">
        {aEnfants ? <Chevron ouvert={ouvert} onClick={() => ctx.basculer(n.cle, false)} libelle={s.nom} /> : <span className="st-noeud-espace" aria-hidden="true" />}
        <LigneSession s={s} role={s.profil_id ? ctx.roles[s.profil_id] ?? s.profil_id : null} choisie={s.id === ctx.choix} onChoisir={() => ctx.ouvrir(s.id)}
          taches={ctx.taches[s.nom]} renouv={ctx.renouv[s.nom]} />
      </div>
      {aEnfants && ouvert && (
        <ul className="st-arbre-enfants" role="group">
          {n.enfants.map((e) => <NoeudArbre key={e.cle} n={e} niveau={niveau + 1} ctx={ctx} />)}
          {n.anciennes.length > 0 && (
            <li className="st-noeud st-anciennes" role="treeitem" aria-level={niveau + 1} aria-expanded={ancOuvertes}>
              <button type="button" className="st-anciennes-tete" aria-expanded={ancOuvertes} onClick={() => ctx.basculer(cleAnc, true)}>
                {ancOuvertes ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronRight className="size-3.5" aria-hidden="true" />}
                <RotateCcw className="size-3.5" aria-hidden="true" />{n.anciennes.length} session{n.anciennes.length > 1 ? 's' : ''} précédente{n.anciennes.length > 1 ? 's' : ''}
              </button>
              {ancOuvertes && (
                <ul className="st-anciennes-liste">
                  {n.anciennes.map((id) => { const a = ctx.anciennes.get(id); return a ? (
                    <li key={id} title={`${a.nom} : archivée (renouvelée), ${fmt(a.tokens_total)} tokens au total`}>
                      <span className="st-ancienne-nom">{dateAncienne(a.nom)}</span>
                      <span>{fmt(a.tokens_total)}</span>
                    </li>
                  ) : null; })}
                </ul>
              )}
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

/** Sélecteur d'équipe au style Légende (pas le menu natif) : nombre de sessions et pastille d'activité. */
export function SelecteurEquipe({ equipe, equipes, sessions, onChoisir }: { equipe: string; equipes: string[]; sessions: Session[]; onChoisir: (e: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOuvert(false); };
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('pointerdown', clic); window.addEventListener('keydown', touche);
    return () => { window.removeEventListener('pointerdown', clic); window.removeEventListener('keydown', touche); };
  }, [ouvert]);
  const options = [{ v: '', nom: 'Toutes', l: sessions }, ...equipes.map((q) => ({ v: q, nom: q, l: sessions.filter((s) => s.equipe === q) }))];
  const choisi = options.find((o) => o.v === equipe) ?? options[0]!;
  return (
    <div className="st-selecteur" ref={ref}>
      <button type="button" className="st-selecteur-bouton" aria-haspopup="listbox" aria-expanded={ouvert} aria-label={`Équipe affichée : ${choisi.nom}`} onClick={() => setOuvert(!ouvert)}>
        <span className={'st-activite' + (choisi.l.some(estActive) ? ' active' : '')} aria-hidden="true" />
        <span className="st-selecteur-nom">{choisi.nom}</span>
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
      {ouvert && (
        <ul className="lg-panneau lg-papier st-selecteur-liste" role="listbox" aria-label="Équipes">
          {options.map((o) => {
            const actives = o.l.filter(estActive).length;
            return (
              <li key={o.v || '*'} role="option" aria-selected={o.v === equipe}>
                <button type="button" onClick={() => { onChoisir(o.v); setOuvert(false); }}>
                  <span className={'st-activite' + (actives ? ' active' : '')} aria-hidden="true" />
                  <span className="st-selecteur-option">{o.nom}<small>{o.l.length} session{o.l.length > 1 ? 's' : ''}{actives ? ` · ${actives} au travail` : ''}</small></span>
                  {o.v === equipe && <Check className="size-4" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Équipe : une ligne compacte par session                                     */
/* -------------------------------------------------------------------------- */

/** Même règle que le hub (protocole.enNuit), à l'heure de Paris. */
export function dortMaintenant(n?: { de: string; a: string } | null): boolean {
  if (!n?.de || !n?.a || n.de === n.a) return false;
  const hm = new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false });
  return n.de < n.a ? hm >= n.de && hm < n.a : hm >= n.de || hm < n.a;
}

export function teinteJauge(pct: number) { return pct >= 100 ? 'vie' : pct >= 80 ? 'vigueur' : 'magie'; }

export function LigneSession({ s, role, choisie, onChoisir, taches, renouv }: { s: Session; role: string | null; choisie: boolean; onChoisir: () => void; taches?: number[]; renouv?: number }) {
  const e = etatDe(s.etat);
  const pct = s.budget_tokens ? Math.round((s.tokens_eq / s.budget_tokens) * 100) : null;
  const attend = (s.permissions_en_attente ?? 0) > 0;
  return (
    <button type="button" className={'st-ligne' + (choisie ? ' choisie' : '')} aria-current={choisie ? 'true' : undefined} onClick={onChoisir}
      title={[s.nom, e.libelle, role, s.tache_courante].filter(Boolean).join(' · ')}>
      <span className="st-ligne-tete">
        <PointEtat etat={s.etat} actif={estActive(s)} />
        <span className="st-ligne-nom">{s.nom}</span>
        <span className={'st-ligne-tokens' + (pct != null && pct >= 80 ? ' haut' : '')} title={s.budget_tokens ? `${fmt(s.tokens_eq)} / ${fmt(s.budget_tokens)} tokens (${pct} %)` : `${fmt(s.tokens_eq)} tokens, sans budget`}>
          {fmt(s.tokens_eq)}{pct != null ? <small> · {pct} %</small> : null}
        </span>
      </span>
      <span className="st-ligne-info">
        <span className="st-ligne-etat">{e.libelle}{s.occupe && s.etat !== 'au_travail' ? ' …' : ''}</span>
        {role && <span>{role}</span>}
        {s.etat === 'attente' && <span>depuis {depuis(s.maj_le)}</span>}
        {dortMaintenant(s.nuit) && <span title={`Mode nuit ${s.nuit!.de} → ${s.nuit!.a} : seul un message qui la nomme la réveille`}>🌙 nuit jusqu’à {s.nuit!.a}</span>}
        {taches && taches.length > 0 && <span className="st-ligne-taches" title={`Tâches ouvertes : ${taches.map((t) => 'T' + t).join(', ')}`}>{taches.length} tâche{taches.length > 1 ? 's' : ''}</span>}
        {renouv ? <span title="Renouvellements automatiques sur 24 h">↻ {renouv}</span> : null}
      </span>
      {attend && <span className="st-attend"><Hand className="size-3.5" aria-hidden="true" /> {s.permissions_en_attente} en attente</span>}
      {s.tache_courante && <span className="st-ligne-tache">{s.tache_courante}</span>}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* À toi                                                                       */
/* -------------------------------------------------------------------------- */
