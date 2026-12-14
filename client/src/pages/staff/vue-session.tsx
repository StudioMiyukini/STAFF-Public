/*
 * @id     staff.ui.vue_session
 * @do     afficher_vue_session
 * @role   interface
 * @layer  presentation
 * @human  Staff : vue d'une session — fil, saisie, pièces jointes, actions (pause, arrêt, reprise).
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

import { Session, Permission, Ev } from './types';
import { Retour, estActive, teinteJauge } from './arbre';
import { CartePermission } from './decisions';
import { LigneEv, grouperFil, BlocOutils, enJpeg } from './fil';

export function VueSession({ s, role, evs, permissions, onMaj, onRetour, focus }: { s: Session; role: string | null; evs: Ev[]; permissions: Permission[]; onMaj: () => void; onRetour: () => void; focus: number }) {
  const [texte, setTexte] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fil = useRef<HTMLDivElement>(null);
  const saisie = useRef<HTMLTextAreaElement>(null);
  const [collant, setCollant] = useState(true);
  const [jointes, setJointes] = useState<Array<{ cle: string; fichier: File; url: string }>>([]);
  const [glisse, setGlisse] = useState(false);
  const choixFichiers = useRef<HTMLInputElement>(null);
  useEffect(() => () => jointes.forEach((j) => URL.revokeObjectURL(j.url)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const ajouter = async (liste: FileList | File[] | null) => {
    if (!liste) return;
    setMsg(null);
    const ajouts: Array<{ cle: string; fichier: File; url: string }> = [];
    for (const brut of Array.from(liste)) {
      const heic = /\.(heic|heif)$/i.test(brut.name) || /hei[cf]/i.test(brut.type);
      if (!brut.type.startsWith('image/') && !heic) { setMsg(`${brut.name} : seules les images sont acceptées (png, jpg, webp, gif, heic).`); continue; }
      let f = brut;
      if (heic) { try { f = await enJpeg(brut); } catch { /* le serveur tentera la conversion */ } }
      if (f.size > 20 * 1024 * 1024) { setMsg(`${brut.name} : 20 Mo au plus par image.`); continue; }
      ajouts.push({ cle: `${Date.now()}-${Math.random()}`, fichier: f, url: URL.createObjectURL(f) });
    }
    setJointes((l) => [...l, ...ajouts].slice(0, 10));
  };
  const retirer = (cle: string) => setJointes((l) => { const j = l.find((x) => x.cle === cle); if (j) URL.revokeObjectURL(j.url); return l.filter((x) => x.cle !== cle); });
  const enBas = () => { if (fil.current) { fil.current.scrollTop = fil.current.scrollHeight; setCollant(true); } };
  useEffect(() => { if (collant && fil.current) fil.current.scrollTop = fil.current.scrollHeight; }, [evs, collant, permissions.length]);
  useEffect(() => { if (focus) saisie.current?.focus(); }, [focus]);
  const action = async (a: string) => {
    setMsg(null);
    try {
      if (a === 'supprimer') { if (!confirm(`Supprimer définitivement ${s.nom} et son historique ?`)) return; await apiDelete(`/api/staff/sessions/${s.id}`); }
      else if (a === 'archiver') { if (!confirm(`Archiver ${s.nom} ?`)) return; await apiPost(`/api/staff/sessions/${s.id}/archiver`); }
      else if (a === 'arreter') { if (!confirm(`Arrêter ${s.nom} ? (le processus s’arrête ; « Reprendre » le relance)`)) return; await apiPost(`/api/staff/sessions/${s.id}/arreter`); }
      else await apiPost(`/api/staff/sessions/${s.id}/${a}`);
    } catch (e) { setMsg((e as Error).message); }
    onMaj();
  };
  const envoyer = async () => {
    if (!texte.trim() && !jointes.length) return;
    setEnvoi(true); setMsg(null);
    try {
      const images: string[] = [];
      for (const j of jointes) {
        const r = await api<{ nom: string }>(`/api/staff/sessions/${s.id}/recus`, { method: 'POST', body: j.fichier, headers: { 'X-Nom': encodeURIComponent(j.fichier.name || 'image'), 'Content-Type': j.fichier.type || 'application/octet-stream' } });
        images.push(r.nom);
      }
      await apiPost(`/api/staff/sessions/${s.id}/parler`, { texte, images });
      setTexte(''); jointes.forEach((j) => URL.revokeObjectURL(j.url)); setJointes([]); enBas();
    } catch (e) { setMsg((e as Error).message); } finally { setEnvoi(false); }
  };
  const budget = async () => {
    const v = prompt('Budget de la session (tokens équivalents, 0 = illimité)', String(s.budget_tokens));
    if (v == null) return;
    await api(`/api/staff/sessions/${s.id}`, { method: 'PATCH', body: JSON.stringify({ budget_tokens: Number(v) || 0 }) });
    onMaj();
  };
  const pct = s.budget_tokens ? (s.tokens_eq / s.budget_tokens) * 100 : 0;
  const profil = s.profil_id ?? (s.profil_json?.modele || 'profil libre');
  const modele = s.profil_json?.modele ? String(s.profil_json.modele) : s.cli;
  const [deplie, setDeplie] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!deplie) return;
    const clic = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node)) setDeplie(false); };
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') setDeplie(false); };
    window.addEventListener('pointerdown', clic); window.addEventListener('keydown', touche);
    return () => { window.removeEventListener('pointerdown', clic); window.removeEventListener('keydown', touche); };
  }, [deplie]);
  const faire = (a: string) => { setDeplie(false); void action(a); };
  const renouveler = async () => {
    setDeplie(false);
    if (!confirm(`Renouveler ${s.nom} ? L’actuelle est archivée (${s.nom}-avant-<date>) et une nouvelle repart du rôle courant avec un contexte neuf (même dossier, mission et ligne de reprise).`)) return;
    setMsg(null);
    try { await apiPost(`/api/staff/sessions/${s.id}/renouveler`, {}); onMaj(); onRetour(); } catch (e) { setMsg((e as Error).message); }
  };
  const blocs = useMemo(() => grouperFil(evs), [evs]);
  return (
    <div className={'st-session' + (glisse ? ' st-glisse' : '')}
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setGlisse(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setGlisse(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setGlisse(false); void ajouter(e.dataTransfer.files); } }}>
      <header className="st-session-tete" aria-labelledby={`st-s-${s.id}`}>
        <button type="button" className="st-icone-bouton st-retour-icone" onClick={onRetour} aria-label="Retour aux sessions"><ArrowLeft className="size-5" aria-hidden="true" /></button>
        <div className="st-session-id">
          <h2 id={`st-s-${s.id}`}><span className="st-point-mobile"><PointEtat etat={s.etat} actif={estActive(s)} /></span>{s.nom}</h2>
          <small>{[role ?? profil, modele, s.equipe ? '@' + s.equipe : null].filter(Boolean).join(' · ')}</small>
        </div>
        <PastilleEtat etat={s.etat} suffixe={s.occupe ? ' …' : ''} />
        <div className="st-session-menu-zone" ref={menu}>
          <button type="button" className="st-icone-bouton" aria-expanded={deplie} aria-haspopup="true" aria-controls={`st-o-${s.id}`} aria-label="Détails et commandes (pause, renouveler, arrêter, budget)" onClick={() => setDeplie(!deplie)}>
            <MoreHorizontal className="size-5" aria-hidden="true" />
          </button>
          {deplie && (
            <div className="st-session-menu" id={`st-o-${s.id}`}>
              <div className="st-session-details">
                {s.tache_courante && <p className="st-session-tache"><ListChecks className="size-4" aria-hidden="true" /> {s.tache_courante}</p>}
                {s.budget_tokens
                  ? <ResourceGauge libelle="Tokens" valeur={s.tokens_eq} max={s.budget_tokens} teinte={teinteJauge(pct)} seuilBas={0} formater={fmt} />
                  : <p className="st-ligne-tokens">{fmt(s.tokens_eq)} tokens · sans budget</p>}
                <p className="st-note">Contexte {fmt(s.contexte_tokens)} tokens</p>
                <p className="st-note">{[s.cli, s.machine + ':' + s.dossier, s.projet].filter(Boolean).join(' · ')}</p>
                {s.rc_url && <p className="st-note">Remote Control : <a className="st-lien" href={s.rc_url} target="_blank" rel="noreferrer">ouvrir la session distante</a> (« staff-{s.nom} »)</p>}
              </div>
              <div className="st-session-actions" role="group" aria-label="Commandes de la session">
                {!s.vivante && <button type="button" className="st-menu-item fort" onClick={() => faire('demarrer')}><Play className="size-4" aria-hidden="true" />{s.etat === 'creee' ? 'Démarrer' : 'Reprendre'}</button>}
                {s.vivante && <button type="button" className="st-menu-item" onClick={() => faire('pause')}><Pause className="size-4" aria-hidden="true" />Pause</button>}
                {s.vivante && s.occupe && <button type="button" className="st-menu-item" onClick={() => faire('interrompre')}><OctagonX className="size-4" aria-hidden="true" />Interrompre le tour</button>}
                <button type="button" className="st-menu-item" onClick={renouveler}><RotateCcw className="size-4" aria-hidden="true" />Renouveler (contexte neuf)</button>
                <button type="button" className="st-menu-item" onClick={() => { setDeplie(false); void budget(); }}><Wallet className="size-4" aria-hidden="true" />Budget…</button>
                {s.vivante && <button type="button" className="st-menu-item danger" onClick={() => faire('arreter')}><Square className="size-4" aria-hidden="true" />Arrêter</button>}
                {!s.vivante && <button type="button" className="st-menu-item" onClick={() => faire('archiver')}><Archive className="size-4" aria-hidden="true" />Archiver</button>}
                {!s.vivante && <button type="button" className="st-menu-item danger" onClick={() => faire('supprimer')}><Trash2 className="size-4" aria-hidden="true" />Supprimer</button>}
              </div>
            </div>
          )}
        </div>
      </header>
      {(s.derniere_erreur || msg) && (
        <div className="st-session-alertes">
          {s.derniere_erreur && <p className="st-alerte" role="alert">{s.derniere_erreur}</p>}
          {msg && <p className="st-alerte" role="alert">{msg}</p>}
        </div>
      )}
      <div className="st-fil" ref={fil} aria-label={`Fil de ${s.nom}`} role="log"
        onScroll={(e) => { const el = e.currentTarget; setCollant(el.scrollHeight - el.scrollTop - el.clientHeight < 60); }}>
        <div className="st-colonne">
          {evs.length === 0 && <p className="st-vide">Pas encore d’événement.</p>}
          <ol className="st-evs">{blocs.map((b) => ('outils' in b ? <BlocOutils key={b.cle} evs={b.outils} sid={s.id} /> : <LigneEv key={b.cle} ev={b.ev} sid={s.id} />))}</ol>
        </div>
      </div>
      <div className="st-pied">
        <div className="st-colonne">
          {!collant && <button type="button" className="st-dernier" onClick={enBas} aria-label="Aller au dernier message"><ArrowDown className="size-4" aria-hidden="true" /> dernier message</button>}
          {permissions.map((p) => <CartePermission key={p.id} p={p} fixe onFait={onMaj} />)}
          <div className="st-compositeur">
            {jointes.length > 0 && (
              <ul className="st-jointes" aria-label="Images à envoyer">
                {jointes.map((j) => (
                  <li key={j.cle}><img src={j.url} alt={j.fichier.name} /><button type="button" onClick={() => retirer(j.cle)} aria-label={`Retirer ${j.fichier.name}`}><X className="size-4" aria-hidden="true" /></button></li>
                ))}
              </ul>
            )}
            <label className="sr-only" htmlFor={`st-parler-${s.id}`}>Parler à {s.nom}</label>
            <textarea id={`st-parler-${s.id}`} ref={saisie} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={`Parler à ${s.nom}…`} rows={1}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void envoyer(); } }}
              onPaste={(e) => { const f = Array.from(e.clipboardData.files).filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); void ajouter(f); } }} />
            <div className="st-compositeur-barre">
              <button type="button" className="st-icone-bouton st-retour-liste" onClick={onRetour} aria-label="Retour à la liste des sessions" title="Retour à la liste"><ArrowLeft className="size-5" aria-hidden="true" /></button>
              <input ref={choixFichiers} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { void ajouter(e.target.files); e.target.value = ''; }} />
              <button type="button" className="st-icone-bouton" onClick={() => choixFichiers.current?.click()} aria-label="Joindre des images (photos, appareil photo)" title="Joindre des images"><Paperclip className="size-5" aria-hidden="true" /></button>
              <span className="st-aide-envoi">Ctrl + Entrée pour envoyer</span>
              <button type="button" className="st-envoi" disabled={envoi || (!texte.trim() && !jointes.length)} onClick={envoyer} aria-label={`Envoyer à ${s.nom}`} title="Envoyer (Ctrl + Entrée)">
                <Send className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Colonne de droite (PC) : consommation du jour, tâches                       */
/* -------------------------------------------------------------------------- */
