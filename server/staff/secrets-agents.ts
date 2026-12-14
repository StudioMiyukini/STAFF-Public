/*
 * @id     staff.secrets_agents
 * @do     filtrer_secrets_des_sessions
 * @role   securite
 * @layer  infra
 * @human  Staff : seuls les fichiers listés comme « secrets d'agent » (/opt/staff/.secrets/secrets-agents.list) peuvent être injectés par secrets_env ; certains sont refusés en dur.
 */
import fs from 'node:fs';
import path from 'node:path';

export const LISTE_SECRETS_AGENTS = process.env.STAFF_SECRETS_AGENTS_LIST || '/opt/staff/.secrets/secrets-agents.list';

/** Jamais injectables, même listés : pilotage du hub, des tunnels, ou jeton personnel de l’opérateur. */
const TOUJOURS_REFUSES = [/\/staff-ops\.token$/, /\/relais-[\w-]+\.token$/, /\/cloudflare\.env$/, /\/sns-hub-agent\.token$/, /\/vapid\.json$/, /\.pem$/];

function lireListe(): Set<string> {
  try {
    return new Set(fs.readFileSync(LISTE_SECRETS_AGENTS, 'utf8').split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean).map((l) => path.resolve(l)));
  } catch { return new Set(); }
}

/** null si le fichier peut être donné à une session, sinon la raison du refus. */
export function refusSecretAgent(chemin: string): string | null {
  const p = path.resolve(chemin);
  if (TOUJOURS_REFUSES.some((re) => re.test(p))) return `${path.basename(p)} ne peut jamais être donné à un agent`;
  if (!lireListe().has(p)) return `${p} n'est pas listé comme secret d'agent (${LISTE_SECRETS_AGENTS})`;
  return null;
}

/** Crée la liste au démarrage si elle manque (vide, 0600). */
export function assurerListeSecretsAgents(): void {
  if (fs.existsSync(LISTE_SECRETS_AGENTS)) return;
  fs.writeFileSync(LISTE_SECRETS_AGENTS, '# Secrets d’agent : fichiers que Staff peut injecter dans une session (secrets_env). Un chemin par ligne.\n', { mode: 0o600 });
}
