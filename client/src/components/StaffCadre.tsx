/*
 * @id     staff.ui.cadre
 * @do     habiller_staff
 * @role   interface
 * @layer  presentation
 * @human  Staff : cadre commun à la tour de contrôle et aux rôles — thème chaud clair / sombre (jetons dans staff.css), barre latérale repliable (tiroir sur mobile) avec les sessions et la navigation, barre haute minimale (cloche, « Tout en pause »), états des sessions.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { useMe, useLogout } from '@/api/hooks';
import { useThemeStaff, LIBELLE_THEME, SUIVANT_THEME, type ChoixTheme } from '@/lib/staff-theme';
import {
  AlertTriangle, Bell, Check, LogOut, Moon, Sun, SunMoon, CircleSlash, Coffee, Gauge, Hand, ListChecks, Loader, Menu, MessagesSquare, Pause, PanelLeftClose, PanelLeftOpen, Play, Square, Users, Wallet, BarChart3, OctagonX, Home, UserRound, X,
} from 'lucide-react';
import { LegendeBadge, LegendeButton, LegendeScene, type TonPastille } from '@/components/ui/legende-kit';
import { apiPost } from '@/api/client';
import '../staff.css';

/* -------------------------------------------------------------------------- */
/* Mise en forme                                                               */
/* -------------------------------------------------------------------------- */

export const fmt = (n: number) => Intl.NumberFormat('fr-FR', { notation: n > 99_999 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(Number(n) || 0);
export const depuis = (ts: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
/** Heures et dates toujours à l'heure de Paris, quel que soit le fuseau de l'appareil. */
export const TZ = 'Europe/Paris';
export const heure = (ts: string) => new Date(ts).toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const heureCourte = (ts: string) => new Date(ts).toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const dateHeure = (ts: string) => new Date(ts).toLocaleString('fr-FR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' });
/** « 14:05 » aujourd'hui, « 28/11 14:05 » sinon (heure de Paris). */
export const quand = (ts: string) => {
  const jour = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: TZ });
  const d = new Date(ts);
  return jour(d) === jour(new Date()) ? heureCourte(ts) : `${d.toLocaleDateString('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit' })} ${heureCourte(ts)}`;
};

/* -------------------------------------------------------------------------- */
/* États d'une session : icône + libellé + couleur (la couleur n'est jamais seule) */
/* -------------------------------------------------------------------------- */

export interface EtatAffiche { libelle: string; ton: TonPastille; icone: ReactNode }
const I = 'size-3.5';
export const ETATS: Record<string, EtatAffiche> = {
  creee: { libelle: 'créée', ton: 'preparation', icone: <Square className={I} aria-hidden="true" /> },
  demarrage: { libelle: 'démarrage', ton: 'preparation', icone: <Loader className={I} aria-hidden="true" /> },
  au_travail: { libelle: 'au travail', ton: 'en_cours', icone: <Play className={I} aria-hidden="true" /> },
  attente: { libelle: 'au repos', ton: 'terminee', icone: <Coffee className={I} aria-hidden="true" /> },
  permission: { libelle: 'attend ton accord', ton: 'or', icone: <Hand className={I} aria-hidden="true" /> },
  pause: { libelle: 'en pause', ton: 'en_pause', icone: <Pause className={I} aria-hidden="true" /> },
  arretee: { libelle: 'arrêtée', ton: 'terminee', icone: <CircleSlash className={I} aria-hidden="true" /> },
  erreur: { libelle: 'erreur', ton: 'danger', icone: <AlertTriangle className={I} aria-hidden="true" /> },
  budget: { libelle: 'budget atteint', ton: 'danger', icone: <Wallet className={I} aria-hidden="true" /> },
  limite_usage: { libelle: 'limite d’usage', ton: 'danger', icone: <Gauge className={I} aria-hidden="true" /> },
};
export const etatDe = (e: string): EtatAffiche => ETATS[e] ?? { libelle: e, ton: 'nuit', icone: null };

export function PastilleEtat({ etat, suffixe }: { etat: string; suffixe?: string }) {
  const e = etatDe(etat);
  return <LegendeBadge ton={e.ton} icone={e.icone}>{e.libelle}{suffixe}</LegendeBadge>;
}

/** Pastille ronde de la barre latérale : la couleur, plus un libellé pour les lecteurs d'écran et au survol. */
export function PointEtat({ etat, actif }: { etat: string; actif?: boolean }) {
  const e = etatDe(etat);
  return <span className={'st-point ' + e.ton + (actif ? ' actif' : '')} title={e.libelle} role="img" aria-label={`État : ${e.libelle}`} />;
}

/* -------------------------------------------------------------------------- */
/* Navigation                                                                  */
/* -------------------------------------------------------------------------- */

export type CleOnglet = 'sessions' | 'taches' | 'messages' | 'conso' | 'interdits' | 'roles';
const ONGLETS: { cle: CleOnglet; libelle: string; icone: ReactNode }[] = [
  { cle: 'sessions', libelle: 'Tour de contrôle', icone: <Home className="size-4" aria-hidden="true" /> },
  { cle: 'taches', libelle: 'Tâches', icone: <ListChecks className="size-4" aria-hidden="true" /> },
  { cle: 'messages', libelle: 'Messages', icone: <MessagesSquare className="size-4" aria-hidden="true" /> },
  { cle: 'conso', libelle: 'Consommation', icone: <BarChart3 className="size-4" aria-hidden="true" /> },
  { cle: 'roles', libelle: 'Rôles', icone: <Users className="size-4" aria-hidden="true" /> },
  { cle: 'interdits', libelle: 'Interdits', icone: <OctagonX className="size-4" aria-hidden="true" /> },
];

/** Navigation entre vues. `onChoisir` (page Staff) change de vue sans recharger ; sinon on navigue. */
function Navigation({ actif, onChoisir, onAller }: { actif: CleOnglet; onChoisir?: (c: CleOnglet) => void; onAller: () => void }) {
  const navigate = useNavigate();
  const aller = (c: CleOnglet) => {
    onAller();
    if (c !== 'roles' && onChoisir) { onChoisir(c); return; }
    if (c === 'roles') navigate({ to: '/admin/roles' });
    else navigate({ to: '/admin/staff', hash: c === 'sessions' ? '' : c });
  };
  return (
    <nav aria-label="Vues de Staff" className="st-nav">
      {ONGLETS.map((o) => (
        <a key={o.cle} href={o.cle === 'roles' ? '/admin/roles' : `/admin/staff${o.cle === 'sessions' ? '' : '#' + o.cle}`}
          aria-current={o.cle === actif ? 'page' : undefined}
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); aller(o.cle); }}>
          {o.icone}<span>{o.libelle}</span>
        </a>
      ))}
      <button type="button" className="st-nav-bouton" onClick={() => { onAller(); if (onChoisir) window.dispatchEvent(new Event('staff-notifs')); else navigate({ to: '/admin/staff', hash: 'notifs' }); }}>
        <Bell className="size-4" aria-hidden="true" /><span>Notifications</span>
      </button>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* Cadre                                                                       */
/* -------------------------------------------------------------------------- */

const CLE_REPLIEE = 'staff-laterale-repliee';

/**
 * Plein écran : barre latérale (sessions, navigation, compte) — repliable sur PC, tiroir sur mobile —
 * et zone principale (barre haute minimale, bandeau de quota, contenu). `ecran` sert au mobile :
 * la liste, le détail d'une vue ou une session occupe tout l'écran.
 */
export function StaffCadre({
  actif, onChoisir, droite, milieu, bandeau, laterale, titre, ecran = 'liste', children,
}: {
  actif: CleOnglet;
  onChoisir?: (c: CleOnglet) => void;
  /** À droite de la barre haute : relais, « Tout en pause », cloche. */
  droite?: ReactNode;
  /** En tête de la barre latérale : sélecteur d'équipe. */
  milieu?: ReactNode;
  /** Sous la barre haute : jauges de quota, bandeau rouge du mode manuel. */
  bandeau?: ReactNode;
  /** Corps de la barre latérale : « Nouvelle session » et sessions groupées par équipe. */
  laterale?: ReactNode;
  /** Titre court de la barre haute (vue courante). */
  titre?: ReactNode;
  ecran?: 'liste' | 'detail' | 'session';
  children: ReactNode;
}) {
  const theme = useThemeStaff();
  const [repliee, setRepliee] = useState(() => { try { return localStorage.getItem(CLE_REPLIEE) === '1'; } catch { return false; } });
  const [tiroir, setTiroir] = useState(false);
  useEffect(() => { try { localStorage.setItem(CLE_REPLIEE, repliee ? '1' : '0'); } catch { /* privé */ } }, [repliee]);
  // Le cadre Staff est la seule barre : celle de l'admin (et sa barre latérale) est masquée sur ces pages.
  useEffect(() => {
    document.body.classList.add('staff-plein');
    return () => document.body.classList.remove('staff-plein');
  }, []);
  useEffect(() => {
    if (!tiroir) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setTiroir(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [tiroir]);
  const mobile = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 759px)').matches;
  const basculer = () => { if (mobile()) setTiroir(!tiroir); else setRepliee(!repliee); };
  const fermerTiroir = () => setTiroir(false);
  return (
    <LegendeScene className={`staff-legende th-${theme.effectif}`}>
      <div className="st-cadre" data-ecran={ecran} data-repliee={repliee ? 'oui' : 'non'} data-tiroir={tiroir ? 'ouvert' : 'ferme'}>
        <aside className="st-laterale" id="st-laterale" aria-label="Sessions et navigation">
          <div className="st-lat-tete">
            <a href="/admin/staff" className="st-marque" aria-label="Staff — tour de contrôle">Staff</a>
            <button type="button" className="st-icone-bouton" onClick={basculer} aria-label={tiroir ? 'Fermer le panneau' : 'Replier la barre latérale'} title="Replier">
              {tiroir ? <X className="size-5" aria-hidden="true" /> : <PanelLeftClose className="size-5" aria-hidden="true" />}
            </button>
          </div>
          {milieu && <div className="st-lat-equipe">{milieu}</div>}
          {/* Choisir une session ferme le tiroir (mobile). */}
          <div className="st-lat-corps" onClick={(e) => { if ((e.target as HTMLElement).closest('.st-ligne, .st-lat-fermer')) fermerTiroir(); }}>{laterale}</div>
          <div className="st-lat-pied">
            <Navigation actif={actif} onChoisir={onChoisir} onAller={fermerTiroir} />
            <div className="st-lat-compte">
              <MenuCompte theme={theme.choix} onTheme={theme.changer} />
              <button type="button" className="st-icone-bouton" onClick={() => theme.changer(SUIVANT_THEME[theme.choix])}
                aria-label={`Thème : ${LIBELLE_THEME[theme.choix]} (changer)`} title={`Thème : ${LIBELLE_THEME[theme.choix]}`}>
                {theme.choix === 'auto' ? <SunMoon className="size-5" aria-hidden="true" /> : theme.choix === 'clair' ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </aside>
        <div className="st-voile" aria-hidden="true" onClick={fermerTiroir} />
        <div className="st-principal">
          <header className="st-barre">
            <button type="button" className="st-icone-bouton st-ouvrir-lat" onClick={basculer} aria-controls="st-laterale"
              aria-expanded={tiroir || !repliee} aria-label="Ouvrir la barre latérale (sessions, navigation)">
              <span className="st-ouvrir-pc"><PanelLeftOpen className="size-5" aria-hidden="true" /></span>
              <span className="st-ouvrir-mobile"><Menu className="size-5" aria-hidden="true" /></span>
            </button>
            {titre && <span className="st-barre-titre">{titre}</span>}
            <div className="st-barre-droite">{droite}</div>
          </header>
          {bandeau}
          <div className="st-contenu">{children}</div>
        </div>
      </div>
    </LegendeScene>
  );
}

/* -------------------------------------------------------------------------- */
/* Toujours accessibles : « Tout en pause » et la cloche                       */
/* -------------------------------------------------------------------------- */

export function BoutonPauseGenerale({ equipe, apres }: { equipe?: string; apres?: () => void }) {
  return (
    <LegendeButton petit className="st-pause-gen" title={`Met en pause toutes les sessions vivantes${equipe ? ` de ${equipe}` : ''} (reprise une par une)`}
      onClick={async () => {
        if (!confirm(equipe ? `Mettre en pause toutes les sessions de ${equipe} ?` : 'Mettre TOUTES les sessions en pause ?')) return;
        await apiPost('/api/staff/pause-generale', equipe ? { equipe } : {}); apres?.();
      }}>
      <Pause className="size-4" aria-hidden="true" /><span className="st-pause-texte">Tout en pause</span>
    </LegendeButton>
  );
}

export interface PieceReseau { id?: number; nom: string; type: string; legende?: string; source?: string; reseau?: { apercu?: string | null; apercu_ip?: string | null; smb: string; windows: string; smb_ip: string; windows_ip: string } | null }
export interface Notif { id: number; type: string; titre: string; corps: string; session_id: number | null; session_nom?: string | null; session_equipe?: string | null; lue: boolean; cree_le: string; pieces?: PieceReseau[] }

/** Type de notification en français courant. */
const TYPES_NOTIF: Record<string, string> = {
  permission: 'accord demandé', humain: 'message', question: 'question', erreur: 'erreur', budget: 'budget atteint', budget_alerte: 'budget à 80 %',
  budget_tache: 'budget de tâche', limite_usage: 'limite d’usage', limite_alerte: 'abonnement', quota_alerte: 'quota', mode_manuel: 'mode manuel',
  quota_full_auto: 'full auto', destinataire_inconnu: 'destinataire inconnu', emballement: 'emballement', tache: 'tâche', contexte: 'contexte',
  rotation: 'rotation', message_en_attente: 'en attente', securite: 'sécurité', pause_generale: 'pause générale', test: 'test',
};
/** Destinataire affiché : une notification s'adresse toujours à l’opérateur ; pour un message d'agent, le titre dit « x → y ». */
function deA(n: Notif): { de: string; a: string } {
  const m = /^([\w.-]+) → ([\w@*.-]+)$/.exec(n.titre);
  if (m) return { de: m[1]!, a: m[2] === 'humain' ? 'toi' : m[2]! };
  return { de: n.session_nom ?? 'Staff', a: 'toi' };
}

/** Lien d'aperçu (Tailscale) : fourni par le hub, sinon déduit du chemin pour les pièces anciennes. */
export function lienApercu(p: PieceReseau): string | null {
  if (p.reseau?.apercu) return p.reseau.apercu;
  const src = p.source ?? '';
  return src.startsWith('/opt/staff/espace/') ? `http://serveur:3532/${src.slice('/opt/staff/espace/'.length).split('/').map(encodeURIComponent).join('/')}` : null;
}
const estHtml = (p: PieceReseau) => /\.html?$/i.test(p.nom || p.source || '');

/**
 * Pièces montrées par un agent : une puce par fichier. En PREMIER le lien d'aperçu (s'ouvre dans le navigateur par Tailscale ;
 * une page HTML s'ouvre jouable), puis « Copier le chemin » (\\serveur\app\…), puis Samba en secondaire.
 * `boutonApercu` : bouton « Aperçu » en plus pour les pages HTML (fil d'une session).
 */
export function PiecesNotif({ pieces, boutonApercu }: { pieces: PieceReseau[]; boutonApercu?: boolean }) {
  const [copie, setCopie] = useState('');
  const copier = async (t: string) => { try { await navigator.clipboard.writeText(t); setCopie(t); setTimeout(() => setCopie(''), 1500); } catch { /* presse-papiers refusé */ } };
  return (
    <ul className="st-notif-pieces">
      {pieces.map((p, i) => {
        const chemin = p.reseau?.windows ?? p.source ?? p.nom;
        const lien = lienApercu(p);
        return (
          <li key={`${p.source ?? p.nom}-${i}`}>
            <span className="st-notif-piece-nom">{p.type === 'image' ? '🖼' : p.type === 'dossier' ? '📁' : '📄'} {p.legende ? `${p.legende} — ` : ''}<code>{p.nom}</code></span>
            <span className="st-notif-piece-actions">
              {lien && <a href={lien} target="_blank" rel="noreferrer" className="st-lien st-lien-fort" title={lien}>{estHtml(p) ? 'Ouvrir la page' : 'Ouvrir'}</a>}
              {lien && boutonApercu && estHtml(p) && <a href={lien} target="_blank" rel="noreferrer" className="st-bouton-apercu">Aperçu</a>}
              <button type="button" className="st-lien" onClick={() => copier(chemin)} title={chemin}>{copie === chemin ? 'Copié ✓' : 'Copier le chemin'}</button>
              {p.reseau && <a href={p.reseau.smb} className="st-lien st-lien-second" title={`${p.reseau.smb} (Samba)`}>smb://</a>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function CarteNotif({ n, onOuvrir }: { n: Notif; onOuvrir: (n: Notif) => void }) {
  const [plus, setPlus] = useState(false);
  const { de, a } = deA(n);
  // Les pièces sont listées à part : on retire leurs mentions « 📎 nom » du texte.
  const corps = (n.corps || '').replace(/\n📎 .*/gs, '').replace(n.pieces?.length ? /\s*📎 \S+/g : /$^/, '').trim();
  const titreUtile = !/^[\w.-]+ → [\w@*.-]+$/.test(n.titre);
  const long = corps.length > 160 || corps.split('\n').length > 3;
  return (
    <article className={'st-notif-carte' + (n.lue ? '' : ' nonlue')}>
      <button type="button" className="st-notif-zone" onClick={() => onOuvrir(n)}
        aria-label={`${n.titre}${n.session_id ? ' — ouvrir la session' : ''}${n.lue ? '' : ' (non lue)'}`}>
        <span className="st-notif-meta">
          <span className="st-notif-qui">{de} → {a}</span>
          <time dateTime={n.cree_le}>{quand(n.cree_le)}</time>
          <span className="st-notif-type">{TYPES_NOTIF[n.type] ?? n.type}</span>
        </span>
        {titreUtile && <strong className="st-notif-titre">{n.titre}</strong>}
        {corps && <span className={'st-notif-corps' + (plus ? '' : ' trois')}>{corps}</span>}
      </button>
      {long && <button type="button" className="st-lien st-notif-plus" aria-expanded={plus} onClick={() => setPlus(!plus)}>{plus ? 'voir moins' : 'voir plus'}</button>}
      {!!n.pieces?.length && <PiecesNotif pieces={n.pieces} />}
    </article>
  );
}

/**
 * Cloche et panneau des notifications : plein écran sur mobile (en-tête fixe), ancré sous la cloche sur PC (420 px).
 * Cartes groupées par session ; toucher une carte ouvre la session et marque la notification traitée.
 */
export function Cloche({ notifs, nonLues, onLu, onOuvrir }: { notifs: Notif[]; nonLues: number; onLu: () => void; onOuvrir: (n: Notif) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [filtre, setFiltre] = useState<'nonlues' | 'toutes'>('nonlues');
  // Le lien « Notifications » de la barre latérale ouvre ce panneau.
  useEffect(() => {
    const f = () => setOuvert(true);
    // Depuis une autre page (Rôles) : /admin/staff#notifs ouvre le panneau.
    if (location.hash === '#notifs') { setOuvert(true); try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* sans historique */ } }
    window.addEventListener('staff-notifs', f);
    return () => window.removeEventListener('staff-notifs', f);
  }, []);
  useEffect(() => {
    if (!ouvert) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [ouvert]);
  const liste = filtre === 'nonlues' ? notifs.filter((n) => !n.lue) : notifs;
  const groupes: Array<{ cle: string; titre: string; equipe?: string | null; items: Notif[] }> = [];
  for (const n of liste) {
    const cle = n.session_id ? `s${n.session_id}` : 'staff';
    let g = groupes.find((x) => x.cle === cle);
    if (!g) { g = { cle, titre: n.session_nom ?? (n.session_id ? `session #${n.session_id}` : 'Staff'), equipe: n.session_equipe, items: [] }; groupes.push(g); }
    g.items.push(n);
  }
  return (
    <div className="st-cloche">
      <button type="button" className="st-cloche-bouton" aria-expanded={ouvert} aria-label={`Notifications${nonLues ? ` (${nonLues} non lues)` : ''}`} onClick={() => setOuvert(!ouvert)}>
        <Bell className="size-5" aria-hidden="true" />
        {nonLues > 0 && <span className="st-compte" aria-hidden="true">{nonLues > 99 ? '99+' : nonLues}</span>}
      </button>
      {ouvert && auPortail(
        <div className="st-notifs" role="dialog" aria-modal="true" aria-label="Notifications">
          <div className="st-notifs-tete">
            <div className="st-notifs-titre">
              <Bell className="size-5" aria-hidden="true" />
              <h2>Notifications</h2>
              <button type="button" className="st-notifs-fermer" onClick={() => setOuvert(false)} aria-label="Fermer les notifications">✕</button>
            </div>
            <div className="st-notifs-outils">
              <div className="st-filtre" role="group" aria-label="Filtre">
                <button type="button" aria-pressed={filtre === 'nonlues'} onClick={() => setFiltre('nonlues')}>Non lues{nonLues ? ` (${nonLues})` : ''}</button>
                <button type="button" aria-pressed={filtre === 'toutes'} onClick={() => setFiltre('toutes')}>Toutes</button>
              </div>
              <LegendeButton petit onClick={onLu} disabled={!nonLues}>Tout marquer lu</LegendeButton>
            </div>
          </div>
          <div className="st-notifs-liste">
            {liste.length === 0 && <p className="st-vide st-notifs-vide">{filtre === 'nonlues' ? 'Tout est lu.' : 'Rien pour l’instant.'}</p>}
            {groupes.map((g) => (
              <section key={g.cle} className="st-notifs-groupe" aria-label={`Notifications de ${g.titre}`}>
                <h3>{g.titre}{g.equipe ? <small> · {g.equipe}</small> : null}<span className="st-compteur">{g.items.length}</span></h3>
                {g.items.map((n) => <CarteNotif key={n.id} n={n} onOuvrir={(x) => { onOuvrir(x); setOuvert(false); }} />)}
              </section>
            ))}
          </div>
        </div>,
      )}
    </div>
  );
}

/**
 * Sur mobile, le panneau plein écran est rendu directement dans la scène (la barre crée un bloc conteneur pour
 * `position: fixed`, qui le réduirait à sa hauteur). Sur PC, il reste ancré sous la cloche.
 */
function auPortail(el: ReactNode): ReactNode {
  if (typeof window === 'undefined' || !window.matchMedia('(max-width: 759px)').matches) return el;
  const scene = document.querySelector('.staff-legende');
  return scene ? createPortal(el, scene) : el;
}

/** Menu du compte (pied de la barre latérale) : thème, compte, déconnexion. */
function MenuCompte({ theme, onTheme }: { theme: ChoixTheme; onTheme: (c: ChoixTheme) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const nom = me.data?.username ?? '';
  useEffect(() => {
    if (!ouvert) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [ouvert]);
  return (
    <div className="st-compte-zone">
      <button type="button" className="st-compte-bouton" aria-expanded={ouvert} aria-haspopup="menu" aria-label="Menu du compte" onClick={() => setOuvert(!ouvert)}>
        <span className="st-avatar" aria-hidden="true">{(nom || '?').slice(0, 1).toUpperCase()}</span>
        <span className="st-compte-nom">{nom || 'Compte'}</span>
      </button>
      {ouvert && (
        <div className="st-menu" role="menu" aria-label="Compte">
          <p className="st-menu-titre">Thème</p>
          {(['auto', 'clair', 'sombre'] as const).map((c) => (
            <button key={c} type="button" role="menuitemradio" aria-checked={theme === c} className="st-menu-item" onClick={() => onTheme(c)}>
              {c === 'auto' ? <SunMoon className="size-4" aria-hidden="true" /> : c === 'clair' ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
              <span>{LIBELLE_THEME[c]}</span>{theme === c && <Check className="size-4 st-menu-coche" aria-hidden="true" />}
            </button>
          ))}
          <hr />
          <button type="button" role="menuitem" className="st-menu-item" onClick={() => { setOuvert(false); navigate({ to: '/admin/staff', hash: 'compte' }); }}><UserRound className="size-4" aria-hidden="true" /><span>Mon compte (mot de passe, 2FA)</span></button>
          <button type="button" role="menuitem" className="st-menu-item" onClick={() => logout.mutate(undefined, { onSuccess: () => navigate({ to: '/admin/login' }) })}><LogOut className="size-4" aria-hidden="true" /><span>Se déconnecter</span></button>
        </div>
      )}
    </div>
  );
}
