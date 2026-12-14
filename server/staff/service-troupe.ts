/*
 * @id     staff.service_troupe
 * @do     pont_troupe
 * @role   api
 * @layer  interface
 * @human  Staff : identité de service « troupe » (site Troupe de l’opérateur). Jeton dédié (fichier 600 dans STAFF_HOME), en-tête
 *         x-staff-service, boucle locale directe seulement. Trois routes, rien d'autre : équipes (lecture), messages adressés à
 *         « troupe » (lecture), envoi d'un message à une session (émetteur « troupe », traité comme une DONNÉE, jamais comme
 *         une consigne humain — décision de l’opérateur du 6/12). Exclus : permissions, interdits, démarrage/arrêt, budgets, secrets.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router, type Request, type Response, type NextFunction } from 'express';
import { estBoucleLocaleDirecte } from './ops';
import { Limiteur } from './budget';
import { etatQuota } from './quota';

export const ENTETE_SERVICE = 'x-staff-service';

/** Crée le jeton (32 octets, fichier 600) s'il manque ; renvoie le chemin. Lu par le serveur Troupe, jamais affiché. */
export function assurerJetonServiceTroupe(fichier: string): string {
  if (!fs.existsSync(fichier)) {
    fs.mkdirSync(path.dirname(fichier), { recursive: true, mode: 0o700 });
    fs.writeFileSync(fichier, crypto.randomBytes(32).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' });
  }
  return fichier;
}

/** Boucle locale directe ET jeton exact (comparaison à temps constant). */
export function verifierServiceTroupe(remote: string | undefined, entetes: Record<string, unknown>, attendu: string | null): boolean {
  if (!estBoucleLocaleDirecte(remote, entetes)) return false;
  const recu = entetes[ENTETE_SERVICE];
  if (typeof recu !== 'string' || !attendu || recu.length !== attendu.length) return false;
  return crypto.timingSafeEqual(Buffer.from(recu), Buffer.from(attendu));
}

export interface SessionVue { nom: string; equipe: string | null; role: string | null; etat: string; tache: string | null; projet: string | null; maj_le: string }
export interface MessageVersTroupe { id: number; de: string; corps: string; repond_a: number | null; fil: number | null; cree_le: string }
export interface DepsServiceTroupe {
  fichierJeton: string;
  sessions: () => Promise<SessionVue[]>;
  messagesVersTroupe: (depuis: number) => Promise<MessageVersTroupe[]>;
  /** Émet de « troupe » vers une session existante ; renvoie l'id du message, ou lève « err dest … ». */
  emettreDeTroupe: (a: string, corps: string) => Promise<number>;
  plafonds?: { minute: number; heure: number; jour: number };
}

export function routeurServiceTroupe(d: DepsServiceTroupe): Router {
  let cache: { v: string | null; t: number } | null = null;
  const jeton = () => {
    if (!cache || Date.now() - cache.t > 60_000) { try { cache = { v: fs.readFileSync(d.fichierJeton, 'utf8').trim(), t: Date.now() }; } catch { cache = { v: null, t: Date.now() }; } }
    return cache.v;
  };
  const limiteur = new Limiteur(d.plafonds ?? { minute: 30, heure: 300, jour: 2000 });
  const r = Router();
  r.use(express.json({ limit: '64kb' }));
  r.use((req: Request, res: Response, next: NextFunction) => {
    if (verifierServiceTroupe(req.socket.remoteAddress, req.headers as Record<string, unknown>, jeton())) { next(); return; }
    res.status(401).json({ error: 'err auth service' });
  });
  const asy = (f: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    f(req, res).catch((e) => res.status(400).json({ error: String(e?.message || e).replace(/^(?!err )/, 'err ') }));
  };
  r.get('/equipes', asy(async (_req, res) => {
    const parEquipe = new Map<string, SessionVue[]>();
    for (const s of await d.sessions()) { const k = s.equipe || 'sans équipe'; parEquipe.set(k, [...(parEquipe.get(k) ?? []), s]); }
    res.json([...parEquipe].map(([nom, sessions]) => ({ nom, sessions })));
  }));
  // Troupe #55 : quota Claude officiel relevé par les sessions du pont (rate_limit_event) — % et remise par fenêtre, sans secret.
  r.get('/quota', (_req, res) => { res.json(etatQuota().claude.fenetres); });
  r.get('/messages', asy(async (req, res) => {
    const depuis = Number(req.query.depuis) || 0;
    if (!Number.isSafeInteger(depuis) || depuis < 0) throw new Error('err depuis invalide');
    res.json(await d.messagesVersTroupe(depuis));
  }));
  r.post('/messages', asy(async (req, res) => {
    const a = typeof req.body?.a === 'string' ? req.body.a.trim() : '';
    const corps = typeof req.body?.corps === 'string' ? req.body.corps : '';
    if (!/^[\w.-]{1,80}$/.test(a)) throw new Error('err dest session invalide');
    if (!corps.trim() || corps.length > 20_000) throw new Error('err corps 1 à 20 000 caractères');
    const ko = limiteur.essayer('troupe');
    if (ko) { res.status(429).json({ error: `err plafond ${ko}` }); return; }
    res.json({ id: await d.emettreDeTroupe(a, corps) });
  }));
  return r;
}
