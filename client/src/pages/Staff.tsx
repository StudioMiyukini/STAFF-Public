/*
 * @id     staff.ui
 * @do     piloter_sessions_ui
 * @role   interface
 * @layer  presentation
 * @human  Staff : tour de contrôle — « À toi » (permissions, questions, erreurs), arbre des sessions par rôle dans l'équipe, fil en direct, parler, tâches, messages, consommation. Habillage kit « Légende ».
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowDown, Paperclip, X, ChevronDown, ChevronRight, Check, MoreHorizontal, Hand, HelpCircle, AlertTriangle, MessageSquareReply, Plus, RotateCcw, Send, Square, OctagonX, Pause, Play, Wrench, Mail, ScrollText, Users, BarChart3, ListChecks, Sparkles, Wallet, Archive, Trash2 } from 'lucide-react';
import { apiGet, apiPost, api, apiDelete, ApiError } from '../api/client';
import { normaliserNom, proposerNom } from '@shared/saisie';
import { arbreEquipe, compterSessions, type Noeud } from '@shared/arbre';
import { TwoFactorSettings } from '../components/TwoFactorSettings';
import { StaffInterdits } from './StaffInterdits';
import { LegendeBadge, LegendeButton, LegendePanel } from '@/components/ui/legende-kit';
import { ChamferButton } from '@/components/ui/chamfer-button';
import { ResourceGauge } from '@/components/ui/resource-gauge';
import { BoutonPauseGenerale, Cloche, PiecesNotif, PastilleEtat, PointEtat, StaffCadre, dateHeure, depuis, etatDe, fmt, heure, heureCourte, type CleOnglet, type Notif, type PieceReseau } from '../components/StaffCadre';

import { Session, Ev, Quota, Etat, Role, Vue } from './staff/types';
import { VUE_DE_HASH, ONGLET_DE_VUE, notifierNavigateur } from './staff/outils';
import { BandeauQuota } from './staff/quota';
import { Retour, groupesEquipes, SectionEquipe, CtxArbre, ArbreSessions, SelecteurEquipe } from './staff/arbre';
import { Decision, AToi } from './staff/decisions';
import { VueSession } from './staff/vue-session';
import { ConsoJour, TachesResume, MonCompte, ChoisirMdp, NotifNavigateur, NouvelleSession, Taches, Messages, Usage } from './staff/compte';


export function StaffPage() {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [totpRequis, setTotpRequis] = useState(false);
  const [mdpRequis, setMdpRequis] = useState(false);
  const [choix, setChoix] = useState<number | null>(null);
  const [vue, setVueBrute] = useState<Vue>(() => (typeof location !== 'undefined' && VUE_DE_HASH[location.hash.slice(1)]) || 'session');
  const [evs, setEvs] = useState<Ev[]>([]);
  const [equipe, setEquipe] = useState<string>(() => { try { return localStorage.getItem('staff-equipe') ?? ''; } catch { return ''; } });
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [repondues, setRepondues] = useState<Set<number>>(() => new Set());
  const [focusSaisie, setFocusSaisie] = useState(0);
  const [equipeNouvelle, setEquipeNouvelle] = useState<string | null>(null);
  // Sections d'équipe repliées : mémorisées sur l'appareil.
  const [repliees, setRepliees] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('staff-equipes-repliees') || '{}'); } catch { return {}; } });
  useEffect(() => { try { localStorage.setItem('staff-equipes-repliees', JSON.stringify(repliees)); } catch { /* privé */ } }, [repliees]);
  // Nœuds de l'arbre repliés (groupes, sessions, anciennes) : mémorisés sur l'appareil ; vrai = replié.
  const [plis, setPlis] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('staff-arbre-plis') || '{}'); } catch { return {}; } });
  useEffect(() => { try { localStorage.setItem('staff-arbre-plis', JSON.stringify(plis)); } catch { /* privé */ } }, [plis]);
  const choixRef = useRef<number | null>(null);
  choixRef.current = choix;

  const setVue = useCallback((v: Vue) => {
    setVueBrute(v);
    const h = Object.entries(VUE_DE_HASH).find(([, x]) => x === v)?.[0];
    try { history.replaceState(history.state, '', location.pathname + location.search + (h ? '#' + h : '')); } catch { /* sans historique */ }
  }, []);

  const charger = useCallback(async () => {
    try { setEtat(await apiGet<Etat>('/api/staff/etat')); setErreur(null); }
    catch (e) {
      if (e instanceof ApiError && e.status === 403 && (e.detail as any)?.error === 'mdp_requis') setMdpRequis(true);
      else if (e instanceof ApiError && e.status === 403) setTotpRequis(true);
      else setErreur((e as Error).message);
    }
  }, []);

  useEffect(() => { void charger(); }, [charger]);
  useEffect(() => { apiGet<Role[]>('/api/roles').then((l) => setRoles(Object.fromEntries(l.map((r) => [r.id, r.nom])))).catch(() => undefined); }, []);
  useEffect(() => { try { localStorage.setItem('staff-equipe', equipe); } catch { /* privé */ } }, [equipe]);
  // Retour (geste Android, bouton du navigateur) : la session se referme et la liste revient.
  useEffect(() => {
    const surRetour = (e: PopStateEvent) => { if (e.state?.staffSession == null) setChoix(null); else setChoix(Number(e.state.staffSession)); };
    window.addEventListener('popstate', surRetour);
    return () => window.removeEventListener('popstate', surRetour);
  }, []);
  useEffect(() => {
    const surHash = () => { const v = VUE_DE_HASH[location.hash.slice(1)]; if (v) setVueBrute(v); };
    window.addEventListener('hashchange', surHash);
    return () => window.removeEventListener('hashchange', surHash);
  }, []);

  // Présence : une action humaine (clic, frappe, toucher) prolonge la connexion, au plus une fois par minute.
  // Sans action, le serveur ferme la connexion après 30 min sur PC (12 h sur téléphone).
  useEffect(() => {
    let dernier = 0;
    const signaler = () => { const t = Date.now(); if (t - dernier > 60_000) { dernier = t; apiPost('/api/staff/presence').catch(() => undefined); } };
    const evs = ['pointerdown', 'keydown', 'touchstart'] as const;
    evs.forEach((e) => window.addEventListener(e, signaler, { passive: true }));
    // Vérifie régulièrement : si la connexion a expiré, on retourne à l'écran de connexion.
    const t = setInterval(() => { apiGet('/api/staff/etat').catch((e) => { if (e instanceof ApiError && e.status === 401) location.href = '/admin/login?expire=1'; }); }, 60_000);
    return () => { evs.forEach((e) => window.removeEventListener(e, signaler)); clearInterval(t); };
  }, []);

  // Temps réel
  useEffect(() => {
    if (totpRequis) return;
    let es: EventSource | null = null; let fini = false; let t: any;
    const ouvrir = () => {
      es = new EventSource('/api/staff/flux');
      es.addEventListener('session', (m) => {
        const s = JSON.parse((m as MessageEvent).data) as Session | null;
        if (!s) return;
        // Session archivée (renouvelée) : retirée de la liste, sinon deux sessions du même nom coexistent dans l'arbre.
        if ((s as { archivee?: boolean }).archivee) { setEtat((e) => e && ({ ...e, sessions: e.sessions.filter((x) => x.id !== s.id) })); return; }
        setEtat((e) => e && ({ ...e, sessions: e.sessions.some((x) => x.id === s.id) ? e.sessions.map((x) => (x.id === s.id ? { ...x, ...s } : x)) : [...e.sessions, s] }));
      });
      es.addEventListener('sessions', (m) => { const l = JSON.parse((m as MessageEvent).data); setEtat((e) => e && ({ ...e, sessions: l })); });
      es.addEventListener('quota', (m) => { const q = JSON.parse((m as MessageEvent).data) as Quota; setEtat((e) => e && ({ ...e, quota: q })); });
      es.addEventListener('relais', (m) => { const r = JSON.parse((m as MessageEvent).data); setEtat((e) => e && ({ ...e, relais: r.machines })); });
      es.addEventListener('ev', (m) => { const ev = JSON.parse((m as MessageEvent).data) as Ev; if (ev.session_id === choixRef.current) setEvs((l) => [...l.slice(-800), ev]); });
      es.addEventListener('permission', () => { void charger(); });
      es.addEventListener('notifications_maj', () => { void charger(); });
      es.addEventListener('notification', (m) => {
        const n = JSON.parse((m as MessageEvent).data) as Notif;
        setEtat((e) => { if (!e) return e; const s = e.sessions.find((x) => x.id === n.session_id); return { ...e, notifications: [{ ...n, session_nom: s?.nom ?? null, session_equipe: s?.equipe ?? null }, ...e.notifications].slice(0, 100) }; });
        notifierNavigateur(n);
      });
      es.onerror = () => { es?.close(); if (!fini) t = setTimeout(() => { void charger(); ouvrir(); }, 3000); };
    };
    ouvrir();
    return () => { fini = true; clearTimeout(t); es?.close(); };
  }, [charger, totpRequis]);

  // Fil de la session choisie
  useEffect(() => {
    setEvs([]);
    if (choix == null) return;
    apiGet<Ev[]>(`/api/staff/sessions/${choix}/evenements?limite=300`).then(setEvs).catch(() => undefined);
  }, [choix]);

  // Titre de l'onglet : nombre d'attentes humaines
  const attentes = (etat?.permissions.length ?? 0) + (etat?.notifications.filter((n) => !n.lue).length ?? 0);
  useEffect(() => { document.title = attentes ? `(${attentes}) Staff` : 'Staff'; }, [attentes]);

  const equipes = useMemo(() => [...new Set((etat?.sessions ?? []).map((s) => s.equipe).filter(Boolean) as string[])].sort(), [etat?.sessions]);
  const visibles = useMemo(() => (etat?.sessions ?? []).filter((s) => !(s as { archivee?: boolean }).archivee && (!equipe || s.equipe === equipe)), [etat?.sessions, equipe]);

  if (totpRequis) {
    return (
      <StaffCadre actif="sessions" ecran="detail">
        <div className="st-seul"><LegendePanel titre="Double authentification requise">
          <p>Staff pilote des sessions qui agissent sur les machines : active le TOTP pour continuer, puis recharge la page.</p>
          <TwoFactorSettings />
          <div><LegendeButton variante="plein" onClick={() => location.reload()}>J’ai activé le TOTP</LegendeButton></div>
        </LegendePanel></div>
      </StaffCadre>
    );
  }
  if (mdpRequis) return <ChoisirMdp />;
  if (!etat) return <StaffCadre actif="sessions"><p className="st-chargement" role="status">{erreur ?? 'Chargement…'}</p></StaffCadre>;

  const session = etat.sessions.find((s) => s.id === choix) ?? null;
  const nonLues = etat.notifications.filter((n) => !n.lue);
  const ouvrirSession = (id: number, saisie = false) => {
    // Une entrée d'historique par session ouverte : le geste ou le bouton retour d'Android ramène à la liste.
    try { if (history.state?.staffSession == null) history.pushState({ ...(history.state ?? {}), staffSession: id }, ''); else history.replaceState({ ...history.state, staffSession: id }, ''); } catch { /* sans historique */ }
    setChoix(id); setVue('session'); if (saisie) setFocusSaisie((x) => x + 1);
  };
  const fermerSession = () => { if (history.state?.staffSession != null) history.back(); else setChoix(null); };
  const ecran = vue === 'session' ? (session ? 'session' : 'liste') : 'detail';
  const relaisOk = etat.relais.includes('srv');

  // « À toi » : une carte par décision en attente, dans le périmètre de l'équipe choisie.
  const noms = new Set(visibles.map((s) => s.id));
  const aToi: Decision[] = [
    ...etat.permissions.filter((p) => noms.has(p.session_id)).map((p) => ({ type: 'permission' as const, cle: `p${p.id}`, p, s: etat.sessions.find((s) => s.id === p.session_id) })),
    ...etat.notifications.filter((n) => !n.lue && (n.type === 'question' || n.type === 'humain') && n.session_id != null && noms.has(n.session_id) && !repondues.has(n.id))
      .map((n) => ({ type: 'question' as const, cle: `q${n.id}`, n, s: etat.sessions.find((s) => s.id === n.session_id) })),
    ...visibles.filter((s) => s.etat === 'erreur' || s.etat === 'budget' || s.etat === 'limite_usage').map((s) => ({ type: 'erreur' as const, cle: `e${s.id}`, s })),
  ];
  const repondre = async (sid: number, nid: number, texte: string) => {
    await apiPost(`/api/staff/sessions/${sid}/parler`, { texte });
    // Le serveur marque déjà traitées les questions de la session ; on marque aussi celle-ci explicitement.
    await apiPost(`/api/staff/notifications/${nid}/traitee`).catch(() => undefined);
    setRepondues((r) => new Set(r).add(nid));
    void charger();
  };
  const panneauAToi = (cls: string) => (
    <AToi className={cls} decisions={aToi} roles={roles} onFait={charger} onOuvrir={ouvrirSession} onRepondre={repondre} />
  );

  const nouvelle = (eq: string) => { setEquipeNouvelle(eq); setVue('nouvelle'); setChoix(null); };
  const accueil = () => { setVue('session'); if (choix != null) fermerSession(); };
  const ctxArbre: CtxArbre = {
    parId: new Map(etat.sessions.map((s) => [s.id, s])), anciennes: new Map((etat.arbre?.anciennes ?? []).map((a) => [a.id, a])),
    taches: etat.arbre?.taches ?? {}, renouv: etat.arbre?.renouvellements ?? {}, roles, choix: vue === 'session' ? choix : null,
    plis, basculer: (cle, defaut) => setPlis((p) => ({ ...p, [cle]: !(p[cle] ?? defaut) })), ouvrir: (id) => ouvrirSession(id),
  };
  const arbreDe = (eq: string | null, l: Session[]) => (
    <ArbreSessions equipe={eq} sessions={l} cfg={etat.arbre?.equipes.find((e) => e.nom === eq) ?? null} ctx={ctxArbre} />
  );
  // Sessions en arbre par équipe (chef, rôles groupés) : dans la barre latérale (PC, tiroir) et sur l'accueil mobile.
  const listeSessions = (
    <>
      {visibles.length === 0 && <p className="st-vide">Aucune session{equipe ? ` dans ${equipe}` : ''}.</p>}
      {equipe
        ? visibles.length > 0 && arbreDe(equipe, visibles)
        : groupesEquipes(visibles, aToi).map((g) => (
            <SectionEquipe key={g.cle} g={g} repliee={!!repliees[g.cle]} auto={!!etat.arbre?.equipes.find((e) => e.nom === g.equipe)?.auto_renouvellement?.actif}
              onBasculer={() => setRepliees((r) => ({ ...r, [g.cle]: !r[g.cle] }))} onPause={charger} onNouvelle={() => nouvelle(g.equipe ?? '')}>
              {arbreDe(g.equipe, g.sessions)}
            </SectionEquipe>
          ))}
    </>
  );
  const TITRES: Partial<Record<Vue, string>> = { nouvelle: 'Nouvelle session', taches: 'Tâches', messages: 'Messages', usage: 'Consommation', interdits: 'Interdits', compte: 'Mon compte' };
  const titre = vue === 'session' ? null : TITRES[vue];

  return (
    <StaffCadre
      actif={ONGLET_DE_VUE[vue]}
      ecran={ecran}
      titre={titre}
      bandeau={etat.quota && <BandeauQuota quota={etat.quota} apres={charger} />}
      onChoisir={(c) => { if (c === 'sessions') accueil(); else if (c !== 'roles') setVue(c === 'conso' ? 'usage' : c); }}
      milieu={equipes.length > 0 && <SelecteurEquipe equipe={equipe} equipes={equipes} sessions={etat.sessions} onChoisir={setEquipe} />}
      laterale={<>
        <button type="button" className="st-nouvelle st-lat-fermer" onClick={() => nouvelle(equipe)}><Plus className="size-4" aria-hidden="true" />Nouvelle session</button>
        <button type="button" className={'st-lat-atoi st-lat-fermer' + (aToi.length ? ' plein' : '')} onClick={accueil} aria-label={`À toi : ${aToi.length} décision${aToi.length > 1 ? 's' : ''} en attente`}>
          <Sparkles className="size-4" aria-hidden="true" /><span>À toi</span><span className="st-compteur">{aToi.length}</span>
        </button>
        <p className="st-lat-titre">Sessions <span className="st-lat-nb">{visibles.length}</span></p>
        {listeSessions}
        <div className="st-relais-detail">
          <small>Relais connectés : <strong>{etat.relais.join(', ') || 'aucun'}</strong></small>
          <NotifNavigateur />
        </div>
      </>}
      droite={<>
        <LegendeBadge ton={relaisOk ? 'en_cours' : 'danger'} className="st-relais">{relaisOk ? 'relais' : 'relais coupé'} {etat.relais.join(', ') || ''}</LegendeBadge>
        <BoutonPauseGenerale equipe={equipe || undefined} apres={charger} />
        <Cloche notifs={etat.notifications} nonLues={nonLues.length} onLu={async () => { await apiPost('/api/staff/notifications/lues'); void charger(); }}
          onOuvrir={(n) => { if (!n.lue) void apiPost(`/api/staff/notifications/${n.id}/traitee`).then(charger).catch(() => undefined); if (n.session_id && etat.sessions.some((x) => x.id === n.session_id)) ouvrirSession(n.session_id); }} />
      </>}
    >
      {vue === 'session' && session
        ? <VueSession key={session.id} s={session} role={session.profil_id ? roles[session.profil_id] ?? session.profil_id : null} evs={evs}
            permissions={etat.permissions.filter((p) => p.session_id === session.id)} onMaj={charger} onRetour={fermerSession} focus={focusSaisie} />
        : (
          <main className="st-zone" aria-label="Vue principale">
            <div className={'st-page' + (vue === 'session' ? ' st-page-accueil' : '')}>
              {vue === 'nouvelle' && <Retour onClick={() => setVue('session')} />}
              {vue === 'nouvelle' && <NouvelleSession key={equipeNouvelle ?? equipe} equipe={equipeNouvelle ?? equipe} noms={etat.sessions.map((x) => x.nom)} onCree={(id) => { void charger(); ouvrirSession(id); }} />}
              {vue === 'taches' && <Taches sessions={etat.sessions} />}
              {vue === 'messages' && <Messages />}
              {vue === 'usage' && <Usage />}
              {vue === 'interdits' && <StaffInterdits />}
              {vue === 'compte' && <MonCompte />}
              {vue === 'session' && <>
                <header className="st-accueil-tete">
                  <h1 className="st-titre">Tour de contrôle</h1>
                  <p className="st-sous">{aToi.length ? `${aToi.length} décision${aToi.length > 1 ? 's' : ''} t’attend${aToi.length > 1 ? 'ent' : ''}.` : 'Rien ne t’attend : l’équipe avance seule.'} Choisis une session pour suivre son fil.</p>
                </header>
                {panneauAToi('')}
                <LegendePanel className="st-mobile-seul" titre={<>Sessions <span className="st-compteur">{visibles.length}</span></>} icone={<Users className="size-5" aria-hidden="true" />} serre
                  action={<LegendeButton petit onClick={() => nouvelle(equipe)}><Plus className="size-4" aria-hidden="true" />Nouvelle</LegendeButton>}>
                  {listeSessions}
                </LegendePanel>
                <div className="st-duo">
                  <ConsoJour />
                  <TachesResume onTout={() => setVue('taches')} />
                </div>
              </>}
            </div>
          </main>
        )}
    </StaffCadre>
  );
}

/* -------------------------------------------------------------------------- */
/* Quota des abonnements : jauges 5 h / 7 j, mode manuel                       */
/* -------------------------------------------------------------------------- */
