/*
 * @id     cmscore.comp_two_factor_settings
 * @do     gerer_2fa_compte
 * @role   securite
 * @layer  ui
 * @human  Panneau « mon compte » : activer/désactiver l'authentification à deux facteurs (TOTP), afficher le secret d'enrôlement et les codes de secours.
 */
import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert, Copy, Check } from 'lucide-react';
import { apiGet, apiPost } from '@/api/client';

type Setup = { secret: string; uri: string };

export function TwoFactorSettings() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [codeActuel, setCodeActuel] = useState('');
  const [backup, setBackup] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => { apiGet<{ enabled: boolean }>('/api/auth/2fa/status').then(r => setEnabled(r.enabled)).catch(() => setEnabled(false)); }, []);

  async function begin() { setErr(null); setBusy(true); try { setSetup(await apiPost<Setup>('/api/auth/2fa/setup')); } catch (e: any) { setErr(e?.message); } finally { setBusy(false); } }
  async function enable() {
    setErr(null); setBusy(true);
    try { const r = await apiPost<{ backupCodes: string[] }>('/api/auth/2fa/enable', { code: code.trim() }); setBackup(r.backupCodes); setEnabled(true); setSetup(null); setCode(''); }
    catch (e: any) { setErr(e?.message || 'Code incorrect'); } finally { setBusy(false); }
  }
  async function disable() {
    setErr(null); setBusy(true);
    try { await apiPost('/api/auth/2fa/disable', { password, code: codeActuel.trim() }); setEnabled(false); setPassword(''); setCodeActuel(''); setBackup(null); }
    catch (e: any) { setErr(e?.message || 'Mot de passe invalide'); } finally { setBusy(false); }
  }

  const box = 'rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-neutral-900';
  const btn = 'rounded-lg px-4 py-2 text-sm font-medium';
  const inp = 'w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-neutral-800';

  return (
    <div className={box + ' mb-4'}>
      <div className="flex items-center gap-2">
        {enabled ? <ShieldCheck className="size-5 text-emerald-600" /> : <ShieldAlert className="size-5 text-amber-600" />}
        <h2 className="text-base font-semibold">Authentification à deux facteurs (2FA)</h2>
        <span className={'ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium ' + (enabled ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800')}>
          {enabled === null ? '…' : enabled ? 'Activée' : 'Désactivée'}
        </span>
      </div>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">Protège la connexion admin avec un code temporaire (Google Authenticator, Aegis…).</p>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}

      {backup && (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 dark:bg-amber-950/40">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Codes de secours — notez-les, ils ne seront plus affichés :</p>
          <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm sm:grid-cols-4">
            {backup.map(c => <span key={c} className="rounded bg-white px-2 py-1 text-center dark:bg-neutral-800">{c}</span>)}
          </div>
          <button className="mt-2 inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300"
            onClick={() => { navigator.clipboard?.writeText(backup.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copié' : 'Copier'}
          </button>
        </div>
      )}

      {!enabled && !setup && !backup && (
        <button className={btn + ' mt-3 bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900'} onClick={begin} disabled={busy}>
          {busy ? '…' : 'Activer la 2FA'}
        </button>
      )}

      {setup && (
        <div className="mt-3 grid gap-3">
          <p className="text-sm">1. Ajoutez ce compte dans votre application (saisie manuelle de la clé, ou scan de l'URI) :</p>
          <div className="rounded-lg bg-neutral-100 p-3 dark:bg-neutral-800">
            <div className="text-xs text-neutral-500">Clé secrète</div>
            <div className="break-all font-mono text-sm">{setup.secret}</div>
            <div className="mt-1 break-all text-[11px] text-neutral-400">{setup.uri}</div>
          </div>
          <p className="text-sm">2. Saisissez le code généré pour confirmer :</p>
          <input className={inp} inputMode="numeric" placeholder="123456" value={code} onChange={e => setCode(e.target.value)} />
          <div className="flex gap-2">
            <button className={btn + ' bg-emerald-600 text-white hover:bg-emerald-500'} onClick={enable} disabled={busy}>Confirmer et activer</button>
            <button className={btn + ' text-neutral-500 hover:text-neutral-800'} onClick={() => { setSetup(null); setCode(''); }}>Annuler</button>
          </div>
        </div>
      )}

      {enabled && !backup && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="grow">
            <label className="text-xs text-neutral-500">Mot de passe pour désactiver</label>
            <input className={inp} type="password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
          <div className="w-32">
            <label className="text-xs text-neutral-500">Code TOTP actuel</label>
            <input className={inp} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={codeActuel} onChange={e => setCodeActuel(e.target.value)} />
          </div>
          <button className={btn + ' border border-red-300 text-red-600 hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950/40'} onClick={disable} disabled={busy || !password || codeActuel.trim().length < 6}>
            Désactiver la 2FA
          </button>
        </div>
      )}
    </div>
  );
}
