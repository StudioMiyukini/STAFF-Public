/*
 * @id     staff.ui.quota
 * @do     afficher_bandeau_quota
 * @role   interface
 * @layer  presentation
 * @human  Staff : bandeau du quota Claude / Codex par fenêtre (5 h, 7 j), teinte selon le seuil.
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

import { Quota } from './types';

export const NOM_FENETRE: Record<string, string> = { five_hour: '5 h', seven_day: '7 j' };
export const NOM_FOURNISSEUR = { claude: 'Claude', codex: 'Codex' } as const;
export const tonQuota = (p: number) => (p >= 90 ? 'danger' : p >= 75 ? 'alerte' : 'ok');
export const reinitTexte = (r: number | null) => (r ? new Date(r * 1000).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'inconnue');

export function BandeauQuota({ quota, apres }: { quota: Quota; apres: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const fournisseurs = (['claude', 'codex'] as const).filter((f) => Object.keys(quota[f]?.fenetres ?? {}).length || quota[f]?.manuel.actif);
  const maxDe = (f: 'claude' | 'codex') => Math.max(0, ...Object.values(quota[f].fenetres).map((w) => w.pourcent));
  const revenir = async (f: 'claude' | 'codex') => {
    setErr(null);
    const p = maxDe(f);
    if (!confirm(`Le quota ${NOM_FOURNISSEUR[f]} est à ${p} %.\n\nRevenir en FULL AUTO ? Les actions seront de nouveau autorisées d’office et les réveils automatiques reprendront. Les sessions en pause restent en pause : tu les reprends une par une.`)) return;
    try { await apiPost(`/api/staff/quota/${f}/full-auto`, { confirme: true, pourcent_vu: p }); apres(); } catch (e) { setErr((e as Error).message); }
  };
  if (!fournisseurs.length) return null;
  return (
    <div className="st-quota" role="region" aria-label="Quota des abonnements">
      {fournisseurs.filter((f) => quota[f].manuel.actif).map((f) => (
        <div key={f} className="st-quota-manuel" role="alert">
          <AlertTriangle className="size-5" aria-hidden="true" />
          <strong>Mode manuel : quota {NOM_FOURNISSEUR[f]} à {quota[f].manuel.pourcent} %</strong>
          <span className="st-quota-manuel-detail">Sessions {NOM_FOURNISSEUR[f]} en pause, chaque action demande ton accord, aucun réveil automatique.</span>
          <button type="button" className="st-quota-sortir" onClick={() => revenir(f)}>Revenir en full auto</button>
        </div>
      ))}
      <div className="st-quota-jauges">
        {fournisseurs.map((f) => (
          <span key={f} className="st-quota-f">
            <span className="st-quota-nom">{NOM_FOURNISSEUR[f]}</span>
            {Object.values(quota[f].fenetres).sort((a, b) => a.fenetre.localeCompare(b.fenetre)).map((w) => (
              <span key={w.fenetre} className={'st-quota-jauge ' + tonQuota(w.pourcent)} title={`Fenêtre ${NOM_FENETRE[w.fenetre] ?? w.fenetre} : ${w.pourcent} % utilisés · réinitialisation ${reinitTexte(w.reinit)} · mesuré ${heureCourte(w.maj_le)}`}>
                <span className="st-quota-lib">{NOM_FENETRE[w.fenetre] ?? w.fenetre}</span>
                <span className="st-quota-barre" aria-hidden="true"><span style={{ width: `${Math.min(100, w.pourcent)}%` }} /></span>
                <span className="st-quota-pct">{Math.round(w.pourcent)} %</span>
              </span>
            ))}
          </span>
        ))}
      </div>
      {err && <p className="st-alerte" role="alert">{err}</p>}
    </div>
  );
}
