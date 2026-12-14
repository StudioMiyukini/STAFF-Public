#!/usr/bin/env node
/*
 * @id     staff.relais.hook_oreilles
 * @do     injecter_messages_urgents
 * @role   messagerie
 * @layer  relais
 * @human  Staff : hook PostToolUse — injecte en plein tour les messages haute/urgente en attente (une ligne chacun), rien sinon.
 */
const HUB = process.env.EQ_HUB || 'http://127.0.0.1:3530';
const JETON = process.env.EQ_TOKEN || '';
process.stdin.resume();
process.stdin.on('data', () => {});
process.stdin.on('end', async () => {
  if (!JETON) process.exit(0);
  try {
    const c = new AbortController();
    setTimeout(() => c.abort(), 3000).unref();
    const r = await fetch(`${HUB}/v1/oreilles/urgentes`, { headers: { authorization: `Bearer ${JETON}` }, signal: c.signal });
    const t = (await r.text()).trim();
    if (r.ok && t) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: t } }));
  } catch { /* silencieux : les oreilles repasseront entre deux tours */ }
  process.exit(0);
});
