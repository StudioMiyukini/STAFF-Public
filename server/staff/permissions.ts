/*
 * @id     staff.permissions
 * @do     decider_permission_automatique
 * @role   securite
 * @layer  domaine
 * @human  Staff : décision automatique des demandes d'outil (lecture, eq, règles de session, interdits) ; le reste remonte à l'humain. Pur, testé.
 */
import path from 'node:path';
import { cheminReel } from '../../shared/confinement';

export type Decision = 'allow' | 'deny' | 'humain';

/** Outils sans effet de bord : jamais soumis à l'humain. */
const LECTURE = new Set(['Read', 'Glob', 'Grep', 'LS', 'TodoWrite', 'TodoRead', 'ToolSearch', 'WebSearch', 'Skill', 'Agent', 'Task', 'NotebookRead', 'BashOutput', 'KillShell', 'Monitor', 'TaskStop', 'TaskOutput']);
const ECRITURE = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

/** Un interdit explicite (liste de l’opérateur, table staff_interdits) : refus en dur, sans demande. */
export interface Interdit {
  /** Outil visé : nom exact (Bash, Write…), `*` = tous, `ecriture` = Edit/Write/MultiEdit/NotebookEdit + Bash. */
  outil: string;
  /** `regex` : expression appliquée à la commande / aux chemins (insensible à la casse) ; `glob` : motif `*` façon règle Claude Code. */
  type: 'regex' | 'glob';
  motif: string;
  description: string;
}

/** Interdits globaux semés au premier démarrage (décision de l’opérateur du 29/11 : « full auto mise à part refus explicite »). */
export const INTERDITS_DEFAUT: Interdit[] = [
  { outil: 'Bash', type: 'regex', motif: '(^|[;&|(]\\s*|\\b(xargs|env|nohup|time|exec)\\s+)sudo\\b', description: 'sudo' },
  { outil: 'Bash', type: 'regex', motif: '(^|[;&|(]\\s*)(sudo\\s+)?(shutdown|reboot|poweroff|halt)\\b|\\bsystemctl\\s+(poweroff|reboot|halt|kexec)\\b|(^|[;&|(]\\s*)init\\s+[06]\\b', description: 'arrêt ou redémarrage de la machine' },
  { outil: 'Bash', type: 'regex', motif: '\\btmux\\s+kill-server\\b', description: 'tmux kill-server (claude-rc en dépend)' },
  { outil: 'Bash', type: 'regex', motif: '\\bpm2\\s+(kill|delete\\s+all|stop\\s+all)\\b', description: 'pm2 kill / delete all / stop all' },
  { outil: 'Bash', type: 'regex', motif: '\\brm\\s+(-\\S+\\s+)*[\'"]?(\\/|\\/srv|\\/opt|\\/opt\\/staff|\\/home|\\/home\\/[\\w.-]+|~|\\$HOME|\\$\\{HOME\\})\\/?[\'"]?(\\s|$|;|&|\\|)', description: 'rm sur une racine (/, /srv, /opt/staff, /home, ~)' },
  { outil: 'Bash', type: 'regex', motif: '\\bmkfs(\\.\\w+)?\\b|\\bdd\\b[^\\n]*\\bof=\\/dev\\/', description: 'formatage ou écriture brute sur un disque' },
  { outil: 'Bash', type: 'regex', motif: '\\bgit\\s+push\\b[^\\n;&|]*(--force\\b|--force-with-lease\\b|\\s-f\\b|\\s\\+\\S)', description: 'git push --force' },
  { outil: 'Bash', type: 'regex', motif: '\\bdocker\\s+(system|volume)\\s+prune\\b', description: 'docker system/volume prune' },
  { outil: '*', type: 'regex', motif: '\\/api\\/agent\\/posts\\/\\d+\\/publish\\b', description: 'sns-hub : « publier maintenant » (programmer seulement)' },
  { outil: 'ecriture', type: 'regex', motif: '(^|\\s|[\'"=>])(\\/etc\\/|~\\/\\.claude\\/settings|\\/home\\/[\\w.-]+\\/\\.claude\\/settings|~\\/\\.codex\\/config|\\/home\\/[\\w.-]+\\/\\.codex\\/config|\\/opt\\/staff\\/\\.secrets)', description: 'écriture dans /etc, ~/.claude/settings*, ~/.codex/config*, /opt/staff/.secrets' },
];

/** Commandes Bash qui écrivent (pour les interdits `ecriture` appliqués à Bash). */
const ECRIT_BASH = /(>|\btee\b|\bcp\b|\bmv\b|\bsed\s+-i|\binstall\b|\bln\b|\btruncate\b|\bchmod\b|\bchown\b|\brm\b|\btouch\b|\bmkdir\b|\brsync\b)/;

/** Une demande correspond-elle à un interdit ? */
export function correspondInterdit(i: Interdit, outil: string, entree: Record<string, any>): boolean {
  const cmd = outil === 'Bash' ? String(entree.command ?? '') : '';
  if (i.outil === 'ecriture') {
    if (!(ECRITURE.has(outil) || (outil === 'Bash' && ECRIT_BASH.test(cmd)))) return false;
  } else if (i.outil !== '*' && i.outil !== outil) return false;
  const cible = outil === 'Bash' ? cmd : cibleDemande(entree);
  if (i.type === 'glob') {
    if (regleCorrespond(`${outil}(${i.motif})`, outil, outil === 'Bash' ? { command: cmd } : entree)) return true;
    // Chaque segment d'une commande composée est aussi testé.
    return !!cmd && cmd.split(/&&|\|\||;|\||&|\n/).map((x) => x.trim()).filter(Boolean).some((seg) => regleCorrespond(`Bash(${i.motif})`, 'Bash', { command: seg }));
  }
  try { return new RegExp(i.motif, 'i').test(cible); } catch { return false; }
}

/** Interdits du rôle (champ outils.interdits du profil, syntaxe `Outil(motif)`) convertis. */
export function interditsDuRole(regles: string[]): Interdit[] {
  const out: Interdit[] = [];
  for (const r of regles) { const m = lireRegle(r); if (m) out.push({ outil: m.nom, type: 'glob', motif: m.motif ?? '*', description: `rôle : ${r}` }); }
  return out;
}

/**
 * Chemins et motifs SENSIBLES : refus en dur pour TOUT outil (lecture comprise), quel que soit le mode ou les règles.
 * Les secrets d'une session ne lui parviennent que par `secrets_env` (variables d'environnement posées par Staff).
 */
const SENSIBLES: RegExp[] = [
  /\.secrets(\/|\b)/i,                                   // /opt/staff/.secrets, /opt/staff/.secrets-2, …/projet/.secrets
  /(^|[\s\/'"=:])\.env(\.[\w.-]+)?(\b|$)/,                   // .env, .env.local, .env.production
  /[\w*-]\.env\b/,                                        // cloudflare.env, db.env
  /[\w*-]\.(token|pem|key|p12|pfx|keystore|jks)\b/i,        // sns-hub-agent.token, cert.pem, server.key
  /\bid_(rsa|ed25519|ecdsa|dsa)\b/,
  /\.ssh(\/|\b)/,
  /\.codex\/auth\.json/,
  /\.claude\/\.credentials/,
  /(~|\/home\/[\w.-]+|\$HOME|\$\{HOME\})\/\.config(\/|\b)/,
  /\/etc\/cloudflared\//,                                 // identifiants des tunnels
  /\/proc\/[\w*]+\/environ/,
  /\.local\/share\/staff\/relais-/,                        // jetons des relais Staff
  /cc-socks/,                                             // sockets de la messagerie inter-sessions de Claude Code (/tmp, /run/user)
];
/** Lecture de l'environnement du processus (où vivent EQ_TOKEN et les secrets_env). Bash seulement. */
const ENVIRONNEMENT: RegExp[] = [
  /(^|[;&|(]\s*|\s)(env|printenv)(\s*$|\s*[;&|)]|\s+-)/m,
  /(^|[;&|]\s*)env\s*$/m,
  /(^|[;&|]\s*)set\s*($|[;&|])/m,
  /\b(export\s+-p|declare\s+-[a-zA-Z]*x|compgen\s+-[ve]|typeset\s+-x)\b/,
  /\b(echo|printf|cat|tee)\b[^\n|;&]*\$\{?\w*(TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE)\w*/i,
];

/** Texte à examiner pour une demande : commande, chemins, motifs, URL. */
function cibleDemande(entree: Record<string, any>): string {
  const champs = ['command', 'file_path', 'path', 'pattern', 'glob', 'notebook_path', 'url', 'grant_root_ecriture_pour_la_session'].map((k) => entree[k]);
  if (Array.isArray(entree.file_paths)) champs.push(...entree.file_paths);
  return champs.filter((v) => typeof v === 'string').join('\n');
}

/** Vrai si la demande touche un secret (chemin sensible ou lecture de l'environnement). */
export function toucheSecret(outil: string, entree: Record<string, any>): boolean {
  const cible = cibleDemande(entree);
  if (SENSIBLES.some((re) => re.test(cible))) return true;
  return outil === 'Bash' && ENVIRONNEMENT.some((re) => re.test(String(entree.command ?? '')));
}

/** Joker d'une règle d'AUTORISATION : texte sans métacaractère. Joker d'une INTERDICTION : n'importe quoi. */
const JOKER_SUR = '[^;&|<>`$\\n]*';

function motifVersRe(motif: string, sur: boolean): RegExp {
  return new RegExp('^' + motif.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join(sur ? JOKER_SUR : '.*') + '$', 's');
}

/** Décompose une règle `Outil(motif)` ; motif absent = tout l'outil. */
function lireRegle(regle: string): { nom: string; motif?: string } | null {
  const m = /^(\w+)(?:\((.*)\))?$/.exec(regle.trim());
  return m ? { nom: m[1], motif: m[2] } : null;
}

/** Règle appliquée à une demande entière (outils non Bash, ou interdiction Bash sur la commande complète). */
function regleCorrespond(regle: string, outil: string, entree: Record<string, any>, sur = false): boolean {
  const r = lireRegle(regle);
  if (!r || r.nom !== outil) return false;
  if (r.motif === undefined || r.motif === '*') return true;
  const cible = String(entree.command ?? entree.file_path ?? entree.path ?? entree.url ?? '');
  return motifVersRe(r.motif, sur).test(cible.trim());
}

/** Règle d'autorisation Bash appliquée à UN segment de commande (joker sûr). `Bash` seul = tout. */
function regleBashSegment(regle: string, segment: string): boolean {
  const r = lireRegle(regle);
  if (!r || r.nom !== 'Bash') return false;
  if (r.motif === undefined) return true;
  return motifVersRe(r.motif, true).test(segment);
}

/**
 * Découpe une commande Bash en segments (séparateurs ; && || | & et retour à la ligne) avec un vrai suivi d'état des guillemets
 * (simples, doubles, échappement \\). Renvoie null si la commande est déséquilibrée (guillemet ou \\ final) ou contient, hors
 * guillemets simples, une substitution ($( … ), `…`, <( … ), >( … )) ou une redirection autre que 2>&1 / >/dev/null / 2>/dev/null.
 */
export function decouperShell(cmd: string): string[] | null {
  const segs: string[] = [];
  let cour = '';
  let etat: 'normal' | 'simple' | 'double' = 'normal';
  const pousser = () => { const t = cour.trim(); if (t) segs.push(t); cour = ''; };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    const suite = cmd.slice(i);
    if (etat === 'simple') { cour += c; if (c === "'") etat = 'normal'; continue; }
    if (etat === 'double') {
      if (c === '\\') { if (i + 1 >= cmd.length) return null; cour += c + cmd[++i]; continue; }
      // Non modélisé ou exécuté même entre guillemets doubles : substitution, historique.
      if (c === '`' || c === '!' || suite.startsWith('$(')) return null;
      cour += c;
      if (c === '"') etat = 'normal';
      continue;
    }
    // état normal — tout ce qui n'est pas modélisé est refusé (null) : citations ANSI-C ou localisées ($'…', $"…"),
    // commentaire (#), accolades et groupes ({ }), historique (!), substitutions, barre oblique inverse en fin de mot.
    if (c === '\\') {
      if (i + 1 >= cmd.length || /\s/.test(cmd[i + 1])) return null;
      cour += c + cmd[++i]; continue;
    }
    if (c === "'") { etat = 'simple'; cour += c; continue; }
    if (c === '"') { etat = 'double'; cour += c; continue; }
    if (suite.startsWith("$'") || suite.startsWith('$"') || c === '#' || c === '{' || c === '}' || c === '!') return null;
    if (c === '`' || suite.startsWith('$(') || suite.startsWith('<(') || suite.startsWith('>(')) return null;
    if (c === '>' || c === '<') {
      // Seules redirections tolérées : 2>&1, >/dev/null, 2>/dev/null (le descripteur 2 est déjà dans `cour`).
      const m = /^(>&1|>\s*\/dev\/null)(?![\w/.-])/.exec(suite);
      if (c === '>' && m) { cour += m[0]; i += m[0].length - 1; continue; }
      return null;
    }
    if (c === '\n' || c === ';') { pousser(); continue; }
    if (c === '&' || c === '|') { pousser(); if (cmd[i + 1] === c) i++; continue; }
    cour += c;
  }
  if (etat !== 'normal') return null;
  pousser();
  return segs;
}

/** Segments d'une commande Bash, ou null si elle est déséquilibrée ou contient un métacaractère dangereux (voir decouperShell). */
export function segmentsBash(cmd: string): string[] | null {
  const segs = decouperShell(cmd.trim());
  return segs && segs.length ? segs : null;
}

/**
 * Lecture seule : LISTE BLANCHE par commande ET par arguments (tout le reste va à l'humain).
 * Retirés exprès (exécutent ou écrivent selon leurs options) : find, rg (--pre), sort (-o), uniq (2e argument),
 * tree (-o), jq (env, $ENV), less, xargs. Limite connue : un filtre textuel reste contournable ; le vrai
 * durcissement (utilisateur Unix dédié sans accès aux secrets) est prévu après le 4/12.
 */
const LECTURE_SIMPLE = new Set(['ls', 'cat', 'head', 'tail', 'wc', 'grep', 'pwd', 'echo', 'printf', 'file', 'stat', 'du', 'df', 'which', 'type', 'cd', 'date', 'id', 'whoami', 'basename', 'dirname', 'realpath', 'cut', 'tr', 'diff', 'test', 'true', 'nl', 'column', 'identify', 'ffprobe', 'md5sum', 'sha256sum']);
function partieLectureSeule(p: string): boolean {
  const mots = p.split(/\s+/);
  const mot = mots[0];
  if (mot === 'sed') return /^sed\s+-n\s+(['"]?)\d+(,\d+)?p\1(\s+[^\s;&|<>]+)*$/.test(p);
  if (mot === 'find') {
    // find seulement sans action : ni -exec/-execdir/-ok/-okdir, ni -delete, ni écriture (-fprint, -fprintf, -fls, -fprint0).
    return !mots.slice(1).some((m) => /^-(exec|execdir|ok|okdir|delete|f\w*)$/.test(m));
  }
  if (mot === 'git') {
    const sous = mots[1] ?? '';
    if (/--output|--ext-diff|--no-index|-c\s|--exec|--upload-pack|--config/.test(p)) return false;
    if (['status', 'log', 'show', 'rev-parse', 'ls-files'].includes(sous)) return true;
    if (sous === 'diff') return true;
    if (sous === 'branch') return mots.slice(2).every((m) => ['--list', '-a', '-v', '-vv', '-r', '--show-current'].includes(m));
    return false;
  }
  return LECTURE_SIMPLE.has(mot);
}
export function bashLectureSeule(cmd: string): boolean {
  if (/\bsudo\b|\$\{?ENV\b/.test(cmd)) return false;
  const segs = segmentsBash(cmd);
  return !!segs && segs.every(partieLectureSeule);
}

/** Formes exactes d'analyse permises aux rôles en lecture seule (sans joker : `npm audit fix` écrit, `npm test` exécute le projet). */
const LECTURE_EXACTE: RegExp[] = [/^npm audit( --json| --omit=dev| --audit-level=\w+)*$/, /^npx tsc --noEmit( -p [\w./-]+)?$/];

/** Segment de bouche : `eq …` sans variable ni substitution. */
const segmentEq = (x: string) => /^eq(\s|$)/.test(x) && !x.includes('$');

export interface ContexteDecision {
  dossier: string;
  /** Rôle en lecture seule : chemins absolus des seuls fichiers qu'il peut écrire (vide/absent = pas de restriction). */
  ecritureSeule?: string[];
  /** Interdits applicables : globaux + du rôle (base) + outils.interdits du profil. */
  interdits: Interdit[];
}

/**
 * Politique « full auto mise à part refus explicite » (l’opérateur, 29/11) :
 * 1) secrets : refus en dur, non désactivable ; 2) interdits explicites : refus ; 3) tout le reste : autorisé, sans demande.
 */
/** Outils de messagerie inter-sessions de Claude Code : refus en dur (la communication passe par Staff, cloisonnée par équipe). */
export const OUTILS_INTER_SESSIONS = new Set(['SendMessage', 'ListAgents', 'SubagentHandback', 'TeamCreate', 'TeamDelete', 'SendUserMessage']);

export function deciderPermission(outil: string, entree: Record<string, any>, ctx: ContexteDecision): { decision: Decision; raison: string } {
  // Modèle interdit (fable) : ni sous-agent, ni commande qui le demanderait.
  if ((outil === 'Agent' || outil === 'Task') && /fable/i.test(String(entree.model ?? ''))) return { decision: 'deny', raison: 'modèle interdit dans Staff (fable)' };
  if (outil === 'Bash' && /claude-fable|(--model|\bmodel)[=\s"':]+fable\b|_MODEL\s*=\s*['"]?\S*fable/i.test(String(entree.command ?? ''))) return { decision: 'deny', raison: 'modèle interdit dans Staff (fable)' };
  if (OUTILS_INTER_SESSIONS.has(outil)) return { decision: 'deny', raison: 'messagerie inter-sessions de Claude Code interdite : passe par Staff (bouche >> ou eq dire, dans ton équipe)' };
  if (toucheSecret(outil, entree)) return { decision: 'deny', raison: 'accès à un secret refusé : les secrets d’une session ne passent que par ses variables d’environnement (secrets_env)' };
  for (const i of ctx.interdits) if (correspondInterdit(i, outil, entree)) return { decision: 'deny', raison: `interdit : ${i.description}` };
  if (ctx.ecritureSeule?.length) {
    // Chemins réels : un lien symbolique (AUDIT.md → ailleurs) ne fait pas écrire hors du fichier permis.
    const permis = new Set(ctx.ecritureSeule.map((f) => path.resolve(f)));
    const permisReels = new Set(ctx.ecritureSeule.map((f) => cheminReel(f)));
    if (ECRITURE.has(outil)) {
      const fichiers: string[] = Array.isArray(entree.file_paths) ? entree.file_paths.map(String) : [String(entree.file_path ?? entree.notebook_path ?? '')];
      if (!fichiers.every((f) => permis.has(path.resolve(ctx.dossier, f)) && permisReels.has(cheminReel(path.resolve(ctx.dossier, f))))) return { decision: 'deny', raison: `rôle en lecture seule : écriture permise seulement dans ${[...permis].map((f) => path.basename(f)).join(', ')}` };
    }
    if (outil === 'Bash') {
      // Lecture seule = LISTE BLANCHE : chaque segment est une lecture stricte (ls, cat, grep, find sans action, git status/log/diff…)
      // ou une forme exacte d'analyse. Tout interpréteur ou outil de build (node, python, npm test/run, npx…) peut écrire : refusé.
      const segs = segmentsBash(String(entree.command ?? ''));
      const ok = !!segs && segs.every((x) => partieLectureSeule(x) || segmentEq(x) || LECTURE_EXACTE.some((re) => re.test(x)));
      if (!ok) return { decision: 'deny', raison: 'rôle en lecture seule : seules les commandes de lecture sont permises (écris ton rapport avec l’outil Write)' };
    }
  }
  return { decision: 'allow', raison: 'autorisé d’office' };
}

/**
 * Mode manuel (quota ≥ 90 %, voir quota.ts) : une demande AUTORISÉE d'office repasse à l'humain, sauf les lectures pures
 * (outils sans effet de bord, commandes Bash de lecture de la liste blanche) et la bouche `eq …`. Les refus restent des refus.
 */
export function enManuel(d: { decision: Decision; raison: string }, outil: string, entree: Record<string, any>): { decision: Decision; raison: string } {
  if (d.decision !== 'allow') return d;
  if (LECTURE.has(outil) && outil !== 'Agent' && outil !== 'Task' && outil !== 'Skill') return d;
  if (outil === 'Bash') {
    const cmd = String(entree.command ?? '');
    const segs = segmentsBash(cmd);
    if (bashLectureSeule(cmd) || (!!segs && segs.every((x) => segmentEq(x) || partieLectureSeule(x)))) return d;
  }
  return { decision: 'humain', raison: 'mode manuel (quota) : chaque action attend l’accord de l’opérateur' };
}

/** Résumé d'une ligne d'une demande, pour l'interface et les notifications. */
export function resumeDemande(outil: string, entree: Record<string, any>): string {
  const v = entree.command ?? entree.file_path ?? entree.url ?? entree.pattern ?? entree.description ?? JSON.stringify(entree);
  const s = String(v).replace(/\s+/g, ' ');
  return `${outil} ${s.length > 160 ? s.slice(0, 159) + '…' : s}`;
}

/** Règle « toujours autoriser » proposée pour une demande : Bash(<1er mot> *), sinon l'outil seul. */
export function reglePropre(outil: string, entree: Record<string, any>): string {
  // Commande EXACTE seulement (jamais `Bash(<mot> *)`, trop large pour un interpréteur) ; rien si métacaractère.
  if (outil === 'Bash') {
    const cmd = String(entree.command ?? '').trim();
    return segmentsBash(cmd)?.length === 1 && !cmd.includes('*') && !cmd.includes('$') ? `Bash(${cmd})` : '';
  }
  return outil === 'Edit' && Array.isArray(entree.file_paths) ? '' : outil;
}
