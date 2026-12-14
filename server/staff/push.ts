/*
 * @id     staff.push
 * @do     notifier_par_web_push
 * @role   notification
 * @layer  service
 * @human  Staff : notifications Web Push (téléphone/PC, onglet fermé) — clés VAPID locales, abonnements en base, envoi sur les événements qui demandent l'humain.
 */
import fs from 'node:fs';
import path from 'node:path';
import webpush from 'web-push';
import { sqlRaw } from '../db/client';
import { STAFF_HOME } from './auth';

/** Types de notification poussés sur l'appareil (les autres restent dans la cloche de l'interface). */
export const TYPES_POUSSES = new Set(['permission', 'humain', 'question', 'erreur', 'budget', 'limite_usage', 'limite_alerte', 'destinataire_inconnu', 'emballement', 'tache', 'budget_tache', 'contexte', 'message_en_attente', 'securite', 'quota_alerte', 'mode_manuel', 'veilleur']);

let pret = false;
function cles(): { publicKey: string; privateKey: string } {
  const f = path.join(STAFF_HOME, 'vapid.json');
  fs.mkdirSync(STAFF_HOME, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(webpush.generateVAPIDKeys()), { mode: 0o600 });
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
function initialiser(): void {
  if (pret) return;
  const k = cles();
  // Sujet VAPID : l'URL du service (pas d'adresse e-mail transmise aux services de push).
  webpush.setVapidDetails(process.env.PUBLIC_BASE_URL || 'https://staff.example.org', k.publicKey, k.privateKey);
  pret = true;
}

export async function initPushDb(): Promise<void> {
  await sqlRaw(`CREATE TABLE IF NOT EXISTS staff_push (
    id serial PRIMARY KEY, endpoint text NOT NULL UNIQUE, cles jsonb NOT NULL, appareil text NOT NULL DEFAULT '',
    cree_le timestamptz NOT NULL DEFAULT now(), dernier_envoi timestamptz)`);
}

export function clePublique(): string { initialiser(); return cles().publicKey; }

export async function abonner(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, appareil: string): Promise<void> {
  if (!/^https:\/\//.test(sub.endpoint)) throw new Error('abonnement invalide');
  await sqlRaw(`INSERT INTO staff_push (endpoint, cles, appareil) VALUES ($1,$2,$3) ON CONFLICT (endpoint) DO UPDATE SET cles = $2, appareil = $3`,
    [sub.endpoint, JSON.stringify(sub.keys), appareil.slice(0, 200)]);
}

export async function desabonner(endpoint: string): Promise<void> {
  await sqlRaw('DELETE FROM staff_push WHERE endpoint = $1', [endpoint]);
}

/** Envoie à tous les appareils abonnés ; supprime les abonnements expirés (404/410). Ne lève jamais. */
export async function pousser(n: { id?: number; type: string; titre: string; corps?: string; session_id?: number | null }): Promise<number> {
  try {
    initialiser();
    const subs = (await sqlRaw('SELECT id, endpoint, cles FROM staff_push')).rows;
    const charge = JSON.stringify({ type: n.type, titre: n.titre.slice(0, 120), corps: (n.corps || '').slice(0, 300), tag: `staff-${n.type}-${n.session_id ?? 0}`, url: '/admin/staff' });
    let ok = 0;
    await Promise.all(subs.map(async (s: any) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.cles }, charge, { TTL: 3600, urgency: n.type === 'permission' ? 'high' : 'normal' });
        ok++;
        await sqlRaw('UPDATE staff_push SET dernier_envoi = now() WHERE id = $1', [s.id]);
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await sqlRaw('DELETE FROM staff_push WHERE id = $1', [s.id]);
        else console.error('[staff] push :', e?.statusCode, e?.body?.slice?.(0, 200) ?? e?.message);
      }
    }));
    return ok;
  } catch (e: any) {
    console.error('[staff] push :', e.message);
    return 0;
  }
}
