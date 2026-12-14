/*
 * @id     staff.ui.types
 * @do     definir_types_staff_ui
 * @role   donnee
 * @layer  presentation
 * @human  Staff (tour de contrôle) : types partagés — sessions, permissions, événements, quota, rôles, vues.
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


export interface Session {
  id: number; nom: string; cli: string; machine: string; dossier: string; profil_id: string | null; profil_json: any;
  mission: string; etat: string; equipe: string | null; projet: string | null; tache_courante: string | null;
  budget_tokens: number; tokens_eq: number; cout_usd: number; contexte_tokens: number; derniere_erreur: string | null;
  regles_auto: string[]; nuit?: { de: string; a: string } | null; rc_url?: string | null; vivante: boolean; occupe: boolean; permissions_en_attente?: number; maj_le: string;
  parent?: string | null; rang?: string | null; auto_renouvellement?: { actif?: boolean } | null;
}
/** Données de l'arbre (GET /etat) : réglages d'équipe, tâches ouvertes, renouvellements 24 h, anciennes sessions renouvelées. */
export interface Ancienne { id: number; nom: string; etat: string; equipe: string | null; maj_le: string; tokens_total: number }
export interface DonneesArbre {
  equipes: Array<{ nom: string; superviseur: string | null; auto_renouvellement: { actif?: boolean; max_par_jour?: number; objectifs?: Array<{ id: string; texte: string; fait: boolean }> } | null }>;
  taches: Record<string, number[]>; renouvellements: Record<string, number>; anciennes: Ancienne[];
}
export interface Permission { id: number; session_id: number; nom: string; outil: string; entree: any; resume: string; regle: string; cree_le: string }
export interface Ev { id: number; ts: string; type: string; donnees: any; session_id?: number }
export interface FenetreQuota { fenetre: string; pourcent: number; reinit: number | null; maj_le: string }
export interface QuotaFournisseur { fenetres: Record<string, FenetreQuota>; manuel: { actif: boolean; depuis: string | null; fenetre: string | null; pourcent: number | null } }
export type Quota = Record<'claude' | 'codex', QuotaFournisseur>;
export interface Etat { quota?: Quota; arbre?: DonneesArbre; sessions: Session[]; relais: string[]; permissions: Permission[]; notifications: Notif[] }
export interface Role { id: string; nom: string; cli: string; modele: string; effort: string; budget_session: number; description: string }

export type Vue = 'session' | 'nouvelle' | 'messages' | 'usage' | 'taches' | 'interdits' | 'compte';
