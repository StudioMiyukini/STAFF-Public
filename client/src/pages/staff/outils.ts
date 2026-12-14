/*
 * @id     staff.ui.outils
 * @do     fournir_utilitaires_staff_ui
 * @role   utilitaire
 * @layer  presentation
 * @human  Staff : correspondances vue/onglet, notification navigateur, formats courts, phrases de permission, réponses rapides.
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

import { Vue } from './types';

export const VUE_DE_HASH: Record<string, Vue> = { taches: 'taches', messages: 'messages', conso: 'usage', nouvelle: 'nouvelle', interdits: 'interdits', compte: 'compte' };
export const ONGLET_DE_VUE: Record<Vue, CleOnglet> = { session: 'sessions', nouvelle: 'sessions', messages: 'messages', usage: 'conso', taches: 'taches', interdits: 'interdits', compte: 'sessions' };

/** Vrai quand cet appareil reçoit déjà les notifications par Web Push (évite le doublon dans la page). */
let pushActif = false;
export function marquerPushActif(v: boolean) { pushActif = v; }
export function notifierNavigateur(n: Notif) {
  // Déjà traitée (ex. trace sobre du veilleur) : visible dans la liste, sans alerte.
  if (n.lue || pushActif || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try { new Notification(`Staff · ${n.titre}`, { body: n.corps.slice(0, 200), tag: `staff-${n.id}` }); } catch { /* mobile : ignoré */ }
}

export function cleVersOctets(b64: string): Uint8Array {
  const p = '='.repeat((4 - (b64.length % 4)) % 4);
  const brut = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(brut, (c) => c.charCodeAt(0));
}

/* -------------------------------------------------------------------------- */
/* Langage courant                                                             */
/* -------------------------------------------------------------------------- */

export const base = (p: string) => String(p || '').split('/').filter(Boolean).pop() || String(p || '');
export const court = (s: string, n = 120) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** Une demande d'outil dite en français courant : une phrase, une précision, le détail technique. */
export function phrasePermission(outil: string, e: any): { phrase: string; precision?: string; detail?: string } {
  e = e || {};
  switch (outil) {
    case 'Bash': return { phrase: 'Veut lancer une commande', precision: e.description, detail: e.command };
    case 'Write': return { phrase: `Veut écrire le fichier ${base(e.file_path)}`, detail: e.file_path };
    case 'Edit': case 'MultiEdit': return { phrase: `Veut modifier ${Array.isArray(e.file_paths) ? `${e.file_paths.length} fichiers` : `le fichier ${base(e.file_path)}`}`, detail: e.file_path ?? (e.file_paths || []).join('\n') };
    case 'NotebookEdit': return { phrase: `Veut modifier le carnet ${base(e.notebook_path)}`, detail: e.notebook_path };
    case 'Read': return { phrase: `Veut lire ${base(e.file_path)}`, detail: e.file_path };
    case 'WebFetch': { let h = e.url; try { h = new URL(e.url).host; } catch { /* url brute */ } return { phrase: `Veut consulter ${h}`, precision: e.prompt ? court(e.prompt) : undefined, detail: e.url }; }
    case 'WebSearch': return { phrase: `Veut chercher sur le Web : « ${court(e.query, 80)} »` };
    case 'Glob': case 'Grep': return { phrase: 'Veut chercher dans les fichiers', detail: [e.pattern, e.path].filter(Boolean).join('  ·  ') };
    default: return { phrase: `Veut utiliser l’outil ${outil}`, detail: JSON.stringify(e, null, 1).slice(0, 1500) };
  }
}

/** Réponses rapides : « Ocre ou vert pour le logo ? » → Ocre / Vert ; une autre question → Oui / Non. */
export function reponsesRapides(texte: string): string[] {
  const t = String(texte || '').replace(/\s+/g, ' ').trim();
  const q = t.split(/(?<=[.!?…])\s+/).reverse().find((x) => x.includes('?'));
  if (!q) return [];
  const m = q.match(/((?:[\p{L}\p{N}’'-]+,\s*)*)([\p{L}\p{N}’'-]+)\s+ou\s+([\p{L}\p{N}’'-]+)/u);
  const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (m && m[2]!.length <= 20 && m[3]!.length <= 20 && !/^(et|ou|le|la|les|un|une|de|des|du)$/i.test(m[2]!)) {
    // « A, B ou C » : on reprend aussi les termes énumérés avant, s'ils sont courts (pas « préfères-tu »).
    const avant = (m[1] || '').split(',').map((x) => x.trim()).filter((x) => x && x.length <= Math.max(m[2]!.length, m[3]!.length) + 3 && !/-(tu|vous|je|il|elle|on|nous)$/i.test(x));
    return [...avant, m[2]!, m[3]!].slice(-4).map(maj);
  }
  return ['Oui', 'Non'];
}

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */
