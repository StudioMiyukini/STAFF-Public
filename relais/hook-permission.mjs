#!/usr/bin/env node
/*
 * @id     staff.relais.hook_permission
 * @do     attendre_decision_humaine
 * @role   securite
 * @layer  relais
 * @human  Staff : hook PreToolUse de Claude Code — demande la décision au hub et attend (long-poll) ; refus si délai dépassé ou hub injoignable.
 */
const HUB = process.env.EQ_HUB || 'http://127.0.0.1:3530';
const JETON = process.env.EQ_TOKEN || '';
const DELAI_MS = 840_000; // < timeout du hook (900 s)

const sortir = (decision, raison) => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: raison } }));
  process.exit(0);
};

let brut = '';
process.stdin.on('data', (d) => (brut += d));
process.stdin.on('end', async () => {
  let ev;
  try { ev = JSON.parse(brut); } catch { sortir('deny', 'Staff : entrée du hook illisible'); return; }
  if (!JETON) sortir('deny', 'Staff : session sans jeton');
  const h = { authorization: `Bearer ${JETON}`, 'content-type': 'application/json' };
  const debut = Date.now();
  let demande = null;
  while (!demande && Date.now() - debut < 60_000) {
    try {
      const r = await fetch(`${HUB}/v1/permissions`, { method: 'POST', headers: h, body: JSON.stringify({ outil: ev.tool_name, entree: ev.tool_input || {} }) });
      if (r.status === 401) sortir('deny', 'Staff : jeton refusé');
      demande = await r.json();
    } catch { await new Promise((ok) => setTimeout(ok, 3000)); }
  }
  if (!demande) sortir('deny', 'Staff : hub injoignable, action refusée par prudence');
  if (demande.decision) sortir(demande.decision === 'allow' ? 'allow' : 'deny', `Staff : ${demande.raison || demande.decision}`);
  while (Date.now() - debut < DELAI_MS) {
    try {
      const d = await (await fetch(`${HUB}/v1/permissions/${demande.id}?attendre=50`, { headers: h })).json();
      if (d.decision === 'allow') sortir('allow', `Staff : ${d.raison || 'autorisé'}`);
      if (d.decision === 'deny') sortir('deny', `Staff : ${d.raison || 'refusé'} — ne réessaie pas la même action ; propose autre chose ou demande avec eq humain.`);
    } catch { await new Promise((ok) => setTimeout(ok, 3000)); }
  }
  await fetch(`${HUB}/v1/permissions/${demande.id}/expirer`, { method: 'POST', headers: h }).catch(() => {});
  sortir('deny', 'Staff : pas de réponse de l’opérateur dans le délai ; action refusée. Continue sur autre chose ou demande avec eq humain.');
});
