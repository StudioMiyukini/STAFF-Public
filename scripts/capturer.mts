/*
 * @id     staff.scripts.capturer
 * @do     capturer_interface_staff
 * @role   exploitation
 * @layer  outil
 * @human  Staff : captures d'écran de l'interface (bureau, mobile, page au choix) par l'accès d'exploitation local — sans compte ni connexion.
 *
 *   cd apps/staff && ../../node_modules/.bin/tsx scripts/capturer.mts [chemin=/admin/staff] [dossier=/tmp/staff-captures]
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const [chemin = '/admin/staff', dossier = '/tmp/staff-captures'] = process.argv.slice(2);
const require = createRequire('/opt/staff/mip/');
const { chromium } = require('playwright-core');
const jeton = fs.readFileSync(process.env.STAFF_OPS_TOKEN_FILE || '/opt/staff/.secrets/staff-ops.token', 'utf8').trim();
const B = `http://127.0.0.1:${process.env.PORT || 3530}`;
fs.mkdirSync(dossier, { recursive: true });
const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  for (const [w, h, nom] of [[1400, 900, 'bureau'], [390, 844, 'mobile']] as const) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, extraHTTPHeaders: { 'x-staff-ops': jeton } });
    const p = await ctx.newPage();
    const erreurs: string[] = [];
    p.on('pageerror', (e: Error) => erreurs.push(e.message));
    p.on('response', (r: any) => { if (r.status() >= 400 && r.url().includes('/api/')) erreurs.push(`${r.status()} ${r.url()}`); });
    await p.goto(B + chemin, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    const f = `${dossier}/${nom}.png`;
    await p.screenshot({ path: f, fullPage: nom === 'bureau' });
    console.log(f, erreurs.length ? `erreurs : ${erreurs.slice(0, 4).join(' | ')}` : 'sans erreur');
    await ctx.close();
  }
} finally { await nav.close(); }
