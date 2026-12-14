/*
 * @id     staff.ui.decisions
 * @do     afficher_decisions_a_toi
 * @role   interface
 * @layer  presentation
 * @human  Staff : « À toi » — cartes permission, question et erreur à traiter par l'humain.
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

import { Session, Permission, Vue } from './types';
import { court, phrasePermission, reponsesRapides } from './outils';
import { Pieces } from './compte';

export type Decision =
  | { type: 'permission'; cle: string; p: Permission; s?: Session }
  | { type: 'question'; cle: string; n: Notif; s?: Session }
  | { type: 'erreur'; cle: string; s: Session };

export function AToi({ decisions, roles, onFait, onOuvrir, onRepondre, className }: {
  decisions: Decision[]; roles: Record<string, string>; onFait: () => void; onOuvrir: (id: number, saisie?: boolean) => void;
  onRepondre: (sid: number, nid: number, texte: string) => Promise<void>; className?: string;
}) {
  return (
    <LegendePanel className={'st-atoi ' + (className ?? '')} titre={<>À toi <span className="st-compteur">{decisions.length}</span></>} icone={<Sparkles className="size-5" aria-hidden="true" />} serre>
      {decisions.length === 0 && <p className="st-vide">Rien ne t’attend. L’équipe avance seule.</p>}
      <ul className="st-decisions">
        {decisions.map((d) => (
          <li key={d.cle}>
            {d.type === 'permission' && <CartePermission p={d.p} equipe={d.s?.equipe} role={d.s?.profil_id ? roles[d.s.profil_id] ?? d.s.profil_id : null} onFait={onFait} onOuvrir={() => onOuvrir(d.p.session_id)} />}
            {d.type === 'question' && d.n.session_id != null && <CarteQuestion n={d.n} nom={d.s?.nom ?? '?'} equipe={d.s?.equipe} onOuvrir={() => onOuvrir(d.n.session_id!, true)} onRepondre={(t) => onRepondre(d.n.session_id!, d.n.id, t)} />}
            {d.type === 'erreur' && <CarteErreur s={d.s} onFait={onFait} onOuvrir={() => onOuvrir(d.s.id)} />}
          </li>
        ))}
      </ul>
    </LegendePanel>
  );
}

export function TeteCarte({ nom, role, badge, quand, onOuvrir, equipe }: { nom: string; role?: string | null; badge: React.ReactNode; quand?: string; onOuvrir?: () => void; equipe?: string | null }) {
  return (
    <div className="st-carte-tete">
      <div className="st-carte-qui">
        <span className="st-carte-nom">
          {onOuvrir ? <button type="button" className="st-lien-nom" onClick={onOuvrir}>{nom}</button> : <strong>{nom}</strong>}
          <span className="st-etiquette-equipe" title="Équipe">{equipe ? `@${equipe}` : 'sans équipe'}</span>
        </span>
        {(role || quand) && <small>{[role, quand].filter(Boolean).join(' · ')}</small>}
      </div>
      {badge}
    </div>
  );
}

export function CartePermission({ p, role, onFait, onOuvrir, fixe, equipe }: { p: Permission; role?: string | null; onFait: () => void; onOuvrir?: () => void; fixe?: boolean; equipe?: string | null }) {
  const [occupe, setOccupe] = useState(false);
  const decider = async (decision: 'allow' | 'deny', toujours?: string) => {
    setOccupe(true);
    try { await apiPost(`/api/staff/permissions/${p.id}`, { decision, toujours }); } finally { setOccupe(false); onFait(); }
  };
  const f = phrasePermission(p.outil, p.entree);
  return (
    <article className={'st-carte st-carte-perm' + (fixe ? ' fixe' : '')} aria-label={`Demande d’accord de ${p.nom}`}>
      {fixe
        ? <div className="st-carte-tete"><strong className="st-fixe-titre"><Hand className="size-4" aria-hidden="true" /> Demande d’accord · {heureCourte(p.cree_le)}</strong></div>
        : <TeteCarte nom={p.nom} role={role} equipe={equipe} quand={heureCourte(p.cree_le)} onOuvrir={onOuvrir} badge={<LegendeBadge ton="or" icone={<Hand className="size-3.5" aria-hidden="true" />}>Attend ton accord</LegendeBadge>} />}
      <p className="st-phrase">{f.phrase}{f.precision ? <> : <em>{f.precision}</em></> : null}</p>
      {f.detail && <pre className="st-detail">{f.detail}</pre>}
      <div className="st-actions">
        <ChamferButton taille="petit" disabled={occupe} onClick={() => decider('allow')}>Autoriser</ChamferButton>
        {p.regle && <LegendeButton disabled={occupe} onClick={() => decider('allow', p.regle)} title={`Ajoute la règle ${p.regle} à cette session`}>Toujours</LegendeButton>}
        <LegendeButton variante="danger" disabled={occupe} onClick={() => decider('deny')}>Refuser</LegendeButton>
      </div>
      {p.regle && <small className="st-note">« Toujours » ajoute la règle <code>{p.regle}</code> à cette session.</small>}
    </article>
  );
}

export function CarteQuestion({ n, nom, onOuvrir, onRepondre, equipe }: { n: Notif; nom: string; onOuvrir: () => void; onRepondre: (t: string) => Promise<void>; equipe?: string | null }) {
  const [occupe, setOccupe] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reps = reponsesRapides(n.corps || n.titre);
  const envoyer = async (t: string) => { setOccupe(true); setErr(null); try { await onRepondre(t); } catch (e) { setErr((e as Error).message); } finally { setOccupe(false); } };
  return (
    <article className="st-carte st-carte-question" aria-label={`Question de ${nom}`}>
      <TeteCarte nom={nom} equipe={equipe} quand={heureCourte(n.cree_le)} onOuvrir={onOuvrir}
        badge={<LegendeBadge ton="preparation" icone={<HelpCircle className="size-3.5" aria-hidden="true" />}>{n.type === 'question' ? 'Question' : 'Message'}</LegendeBadge>} />
      <p className="st-phrase">{court((n.corps || n.titre).replace(/\n📎 .*/gs, ''), 400)}</p>
      {!!n.pieces?.length && <Pieces pieces={n.pieces} />}
      <div className="st-actions">
        {reps.map((r) => <LegendeButton key={r} disabled={occupe} onClick={() => envoyer(r)} title={`Répond « ${r} » à ${nom}`}>{r}</LegendeButton>)}
        <ChamferButton taille="petit" onClick={onOuvrir} icone={<MessageSquareReply className="size-4" aria-hidden="true" />}>Répondre</ChamferButton>
      </div>
      {err && <p className="st-alerte" role="alert">{err}</p>}
    </article>
  );
}

export function CarteErreur({ s, onFait, onOuvrir }: { s: Session; onFait: () => void; onOuvrir: () => void }) {
  const [occupe, setOccupe] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const relancer = async () => { setOccupe(true); setErr(null); try { await apiPost(`/api/staff/sessions/${s.id}/demarrer`); } catch (e) { setErr((e as Error).message); } finally { setOccupe(false); onFait(); } };
  const budget = async () => {
    const v = prompt('Budget de la session (tokens équivalents, 0 = illimité)', String(s.budget_tokens));
    if (v == null) return;
    await api(`/api/staff/sessions/${s.id}`, { method: 'PATCH', body: JSON.stringify({ budget_tokens: Number(v) || 0 }) });
    onFait();
  };
  const phrase = s.etat === 'budget' ? 'A atteint son budget et s’est mise en pause.'
    : s.etat === 'limite_usage' ? 'Bloquée par la limite d’usage de l’abonnement.'
    : 'S’est arrêtée sur une erreur.';
  return (
    <article className="st-carte st-carte-erreur" aria-label={`Problème sur ${s.nom}`}>
      <TeteCarte nom={s.nom} equipe={s.equipe} quand={heureCourte(s.maj_le)} onOuvrir={onOuvrir} badge={<PastilleEtat etat={s.etat} />} />
      <p className="st-phrase">{phrase}</p>
      {s.derniere_erreur && <pre className="st-detail">{court(s.derniere_erreur, 300)}</pre>}
      <div className="st-actions">
        {s.etat === 'budget'
          ? <ChamferButton taille="petit" onClick={budget}>Relever le budget</ChamferButton>
          : <ChamferButton taille="petit" disabled={occupe} onClick={relancer} icone={<RotateCcw className="size-4" aria-hidden="true" />}>Relancer</ChamferButton>}
        <LegendeButton variante="discret" onClick={onOuvrir}>Ouvrir</LegendeButton>
      </div>
      {err && <p className="st-alerte" role="alert">{err}</p>}
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Vue d'une session                                                           */
/* -------------------------------------------------------------------------- */
