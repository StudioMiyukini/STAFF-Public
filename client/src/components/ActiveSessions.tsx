/*
 * @id     cmscore.comp_active_sessions
 * @do     gerer_sessions_actives
 * @role   securite
 * @layer  ui
 * @human  Panneau « mon compte » : liste les sessions ouvertes de l'administrateur et permet d'en révoquer une (déconnexion à distance d'un appareil).
 */
import { useEffect, useState } from 'react';
import { MonitorSmartphone, LogOut } from 'lucide-react';
import { apiGet, apiDelete } from '@/api/client';

type Sess = { sid: string; current: boolean; expires: number };

export function ActiveSessions() {
  const [list, setList] = useState<Sess[] | null>(null);
  const [busy, setBusy] = useState('');
  const load = () => apiGet<Sess[]>('/api/auth/sessions').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);

  async function revoke(sid: string) {
    setBusy(sid);
    try { await apiDelete(`/api/auth/sessions/${encodeURIComponent(sid)}`); await load(); }
    finally { setBusy(''); }
  }

  const box = 'rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-neutral-900 mb-4';
  return (
    <div className={box}>
      <div className="flex items-center gap-2">
        <MonitorSmartphone className="size-5 text-neutral-500" />
        <h2 className="text-base font-semibold">Sessions actives</h2>
        <span className="ml-auto text-xs text-neutral-400">{list ? list.length : '…'}</span>
      </div>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">Appareils connectés à votre compte. Révoquez ceux que vous ne reconnaissez pas.</p>
      <div className="mt-3 grid gap-2">
        {(list || []).map(s => (
          <div key={s.sid} className="flex items-center gap-3 rounded-lg bg-neutral-50 px-3 py-2 text-sm dark:bg-neutral-800/60">
            <span className="font-mono text-xs text-neutral-500">{s.sid.slice(0, 10)}…</span>
            {s.current && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">cet appareil</span>}
            <span className="ml-auto text-xs text-neutral-400">expire {new Date(s.expires).toLocaleDateString('fr-FR')}</span>
            {!s.current && (
              <button onClick={() => revoke(s.sid)} disabled={busy === s.sid}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                <LogOut className="size-3.5" /> Révoquer
              </button>
            )}
          </div>
        ))}
        {list && list.length === 0 && <p className="text-sm text-neutral-400">Aucune session listée.</p>}
      </div>
    </div>
  );
}
