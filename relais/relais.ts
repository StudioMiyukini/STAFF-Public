/*
 * @id     staff.relais
 * @do     relayer_sessions_machine
 * @role   relais
 * @layer  relais
 * @human  Staff : relais d'une machine — WebSocket sortant vers le hub, lance et pilote les sessions (adaptateurs), file locale si le hub est absent.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { AdaptateurClaude } from './adaptateur-claude';
import { AdaptateurCodex } from './adaptateur-codex';
import { AdaptateurGrok } from './adaptateur-grok';
import type { Adaptateur, ConfigSession } from './types';

const MACHINE = process.env.STAFF_MACHINE || 'srv';
const HUB = process.env.STAFF_HUB_WS || 'ws://127.0.0.1:3530/v1/relais';
const HOME = process.env.STAFF_HOME || path.join(os.homedir(), '.local', 'share', 'staff');
const jeton = () => fs.readFileSync(path.join(HOME, `relais-${MACHINE}.token`), 'utf8').trim();

const sessions = new Map<number, Adaptateur>();
const fileSortante: string[] = [];
let ws: WebSocket | null = null;
let delai = 1000;
let enArret = false; // arrêt du relais : on tait les « fin » pour que le hub reprenne les sessions

function envoyer(msg: Record<string, unknown>): void {
  const s = JSON.stringify(msg);
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(s);
  else { fileSortante.push(s); if (fileSortante.length > 5000) fileSortante.shift(); }
}

function connecter(): void {
  let j: string;
  try { j = jeton(); } catch { console.error('[relais] jeton absent, nouvel essai dans 5 s'); setTimeout(connecter, 5000); return; }
  const w = new WebSocket(HUB, { headers: { 'x-staff-machine': MACHINE, 'x-staff-jeton': j } });
  w.on('open', () => {
    ws = w; delai = 1000;
    console.log(`[relais ${MACHINE}] connecté au hub`);
    w.send(JSON.stringify({ t: 'bonjour', machine: MACHINE, os: process.platform, sessions: [...sessions].map(([id, a]) => ({ id, occupe: a.occupe })) }));
    while (fileSortante.length) w.send(fileSortante.shift()!);
  });
  w.on('message', (d) => { try { commande(JSON.parse(String(d))); } catch (e) { console.error('[relais] commande invalide', e); } });
  w.on('close', () => { if (ws === w) ws = null; setTimeout(connecter, delai); delai = Math.min(delai * 2, 15000); });
  w.on('error', (e) => console.error('[relais] ws :', e.message));
}

function commande(m: any): void {
  const id = Number(m.id);
  switch (m.t) {
    case 'demarrer': {
      if (sessions.has(id)) return;
      const cfg = m as ConfigSession;
      const emettre = (ev: Record<string, unknown> & { type: string }) => {
        if (ev.type === '__livre') { envoyer({ t: 'livre', id, messages: ev.messages }); return; }
        if (ev.type === 'fin') { sessions.delete(id); if (enArret) return; }
        envoyer({ t: 'ev', id, ev });
      };
      const a: Adaptateur = cfg.cli === 'codex' ? new AdaptateurCodex(cfg, emettre) : cfg.cli === 'grok' ? new AdaptateurGrok(cfg, emettre) : new AdaptateurClaude(cfg, emettre, HOME);
      sessions.set(id, a);
      try { a.demarrer(); } catch (e: any) { sessions.delete(id); envoyer({ t: 'ev', id, ev: { type: 'erreur', message: e.message } }); envoyer({ t: 'ev', id, ev: { type: 'fin', code: -1 } }); }
      break;
    }
    case 'envoyer': sessions.get(id)?.envoyer(String(m.texte), m.messages || [], Array.isArray(m.images) ? m.images : []); break;
    case 'interrompre': sessions.get(id)?.interrompre(); break;
    case 'arreter': {
      const a = sessions.get(id);
      if (a) a.arreter(); else envoyer({ t: 'ev', id, ev: { type: 'fin', code: 0 } });
      break;
    }
  }
}

function fermer(): void {
  enArret = true;
  console.log('[relais] arrêt : fermeture des sessions (elles seront reprises au redémarrage)');
  for (const a of sessions.values()) a.arreter();
  setTimeout(() => process.exit(0), 1200).unref();
}
// Filet : une erreur imprévue (adaptateur, flux) est journalisée, le relais continue de servir les autres sessions.
process.on('uncaughtException', (e) => console.error('[relais] exception non rattrapée :', e?.stack || e));
process.on('unhandledRejection', (e: any) => console.error('[relais] promesse rejetée non traitée :', e?.stack || e));
process.on('SIGINT', fermer);
process.on('SIGTERM', fermer);

connecter();
