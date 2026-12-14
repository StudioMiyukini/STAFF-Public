/*
 * @id     staff.ui.fil
 * @do     afficher_fil_evenements
 * @role   interface
 * @layer  presentation
 * @human  Staff : fil en direct d'une session (événements, regroupement des appels d'outils).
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

import { Ev } from './types';
import { Pieces } from './compte';

export function LigneEv({ ev, sid }: { ev: Ev; sid: number }) {
  const d = ev.donnees || {};
  const t = <time className="st-ev-heure" dateTime={ev.ts} title={dateHeure(ev.ts)}>{heure(ev.ts)}</time>;
  switch (ev.type) {
    case 'texte': return <li className="st-ev st-ev-texte">{t}<div className="st-ev-corps">{d.texte ?? d.extrait}</div></li>;
    case 'humain': return (
      <li className="st-ev st-ev-humain">{t}<div className="st-ev-corps"><span className="sr-only">Toi : </span>{String(d.texte ?? '').replace(/\n\((images? jointes?|image jointe)[^)]*\)$/, '')}
        {Array.isArray(d.images) && d.images.length > 0 && (
          <span className="st-ev-images">
            {d.images.map((im: any) => (
              <a key={im.nom} href={im.apercu ?? `/api/staff/sessions/${sid}/recus/${encodeURIComponent(im.nom)}`} target="_blank" rel="noreferrer" title={`${im.nom} — ouvrir l’aperçu`}>
                <img src={`/api/staff/sessions/${sid}/recus/${encodeURIComponent(im.nom)}`} alt={im.nom} loading="lazy" />
              </a>
            ))}
          </span>
        )}
      </div></li>
    );
    case 'outil': return <li className="st-ev st-ev-outil">{t}<div className="st-ev-corps"><Wrench className="size-3.5" aria-hidden="true" /> <code>{d.nom}</code> {d.resume}</div></li>;
    case 'resultat_outil': return <li className="st-ev st-ev-erreur">{t}<div className="st-ev-corps"><span aria-hidden="true">✗</span> {d.extrait}</div></li>;
    case 'message': return <li className="st-ev st-ev-message">{t}<div className="st-ev-corps"><Mail className="size-3.5" aria-hidden="true" /> <code>&gt;&gt;</code> <strong>{d.a}</strong> : {d.objet} <small>#{d.id}</small></div></li>;
    case 'tour_fin': return <li className="st-ev st-ev-fin"><span>fin de tour{d.erreur ? ' (erreur)' : ''}{d.duree_ms ? ` · ${Math.round(d.duree_ms / 1000)} s` : ''}</span></li>;
    case 'piece': return <li className="st-ev st-ev-piece">{t}<div className="st-ev-corps"><Pieces pieces={[d]} /></div></li>;
    case 'autorise': return <li className="st-ev st-ev-systeme st-ev-autorise">{t}<div className="st-ev-corps"><span aria-hidden="true">✓</span> autorisé d’office : {d.texte}</div></li>;
    case 'refus': return <li className="st-ev st-ev-erreur">{t}<div className="st-ev-corps"><span aria-hidden="true">⛔</span> refusé : {d.texte}</div></li>;
    case 'erreur': return <li className="st-ev st-ev-erreur">{t}<div className="st-ev-corps"><AlertTriangle className="size-3.5" aria-hidden="true" /> {d.texte}</div></li>;
    case 'question': return <li className="st-ev st-ev-question">{t}<div className="st-ev-corps"><HelpCircle className="size-4" aria-hidden="true" /> {d.texte}</div></li>;
    case 'veilleur': return <li className="st-ev st-ev-systeme">{t}<div className="st-ev-corps"><span aria-hidden="true">👁</span> {d.texte}</div></li>;
    default: return <li className="st-ev st-ev-systeme">{t}<div className="st-ev-corps">{d.texte ?? ev.type}</div></li>;
  }
}

/** Les appels d'outils consécutifs (et leurs autorisations d'office) sont regroupés en une ligne repliable. */
export type BlocFil = { cle: string; ev: Ev } | { cle: string; outils: Ev[] };
export const EST_OUTIL = new Set(['outil', 'autorise']);
export function grouperFil(evs: Ev[]): BlocFil[] {
  const blocs: BlocFil[] = [];
  for (const ev of evs) {
    const der = blocs[blocs.length - 1];
    if (EST_OUTIL.has(ev.type)) {
      if (der && 'outils' in der) der.outils.push(ev); else blocs.push({ cle: `g${ev.id}`, outils: [ev] });
    } else blocs.push({ cle: `e${ev.id}`, ev });
  }
  return blocs;
}

export function BlocOutils({ evs, sid }: { evs: Ev[]; sid: number }) {
  if (evs.length === 1) return <LigneEv ev={evs[0]!} sid={sid} />;
  const appels = evs.filter((e) => e.type === 'outil');
  const noms = [...new Set(appels.map((e) => String(e.donnees?.nom ?? '?')))];
  const dernier = evs[evs.length - 1]!;
  return (
    <li className="st-ev st-ev-outils">
      <details>
        <summary>
          <Wrench className="size-3.5" aria-hidden="true" />
          <span>{appels.length || evs.length} action{(appels.length || evs.length) > 1 ? 's' : ''}{noms.length ? ` · ${noms.slice(0, 4).join(', ')}${noms.length > 4 ? '…' : ''}` : ''}</span>
          <time className="st-ev-heure" dateTime={dernier.ts}>{heure(dernier.ts)}</time>
        </summary>
        <ol className="st-evs">{evs.map((ev) => <LigneEv key={ev.id} ev={ev} sid={sid} />)}</ol>
      </details>
    </li>
  );
}

/** HEIC (iPhone) → JPEG dans le navigateur (Safari sait le décoder) ; échec : le serveur tentera la conversion. */
export async function enJpeg(f: File): Promise<File> {
  const bmp = await createImageBitmap(f);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new Error('conversion impossible');
  return new File([blob], f.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
}
