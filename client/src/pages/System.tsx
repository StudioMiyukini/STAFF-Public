/*
 * @id     cmscore.pages_system
 * @do     piloter_mise_a_jour_systeme
 * @role   ui
 * @layer  ui
 * @human  Page admin « Système » : version et état du dépôt, vérification et application des mises à jour (avec journal en direct), sauvegarde, mode maintenance, rollback et redémarrage.
 */
import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Download, RotateCcw, Power, ShieldAlert, GitCommit, Server, Clock, ArrowUpCircle, CheckCircle2, XCircle } from 'lucide-react';
import { apiGet, apiPost } from '@/api/client';

interface GitInfo { branch: string; commit: string; subject: string; dirty: boolean; behind: number; ahead: number; remote: string }
interface LastRun { ok: boolean; startedAt: string; endedAt: string; action: string; message: string }
interface Status {
  version: string; node: string; platform: string; uptimeSeconds: number; underPm2: boolean;
  maintenance: boolean; running: boolean; git: GitInfo; prevCommit: string; backups: string[]; lastRun: LastRun | null;
}
type LogLine = { at: string; line: string };

const fmtUptime = (s: number) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} j ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
};

export function SystemPage() {
  const [st, setSt] = useState<Status | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [incoming, setIncoming] = useState<string[] | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  const load = () => apiGet<Status>('/api/admin/system/status').then(setSt).catch(() => {});
  useEffect(() => { load(); }, []);

  // Poll du journal tant qu'une opération tourne.
  useEffect(() => {
    if (!st?.running) return;
    const t = setInterval(async () => {
      const r = await apiGet<{ running: boolean; log: LogLine[]; lastRun: LastRun | null }>('/api/admin/system/log').catch(() => null);
      if (r) { setLog(r.log); if (!r.running) { load(); } }
    }, 1200);
    return () => clearInterval(t);
  }, [st?.running]);

  useEffect(() => { logRef.current?.scrollTo(0, logRef.current.scrollHeight); }, [log]);

  const act = async (label: string, fn: () => Promise<any>, confirmMsg?: string) => {
    if (confirmMsg && !confirm(confirmMsg)) return;
    setErr(''); setBusy(label);
    try { await fn(); await load(); }
    catch (e: any) { setErr(e?.message || 'Action échouée'); }
    finally { setBusy(''); }
  };

  const check = () => act('check', async () => {
    const r = await apiPost<{ behind: number; incoming: string[] }>('/api/admin/system/check', {});
    setIncoming(r.incoming);
  });
  const update = () => act('update', async () => {
    setLog([{ at: '', line: 'Démarrage de la mise à jour…' }]);
    await apiPost('/api/admin/system/update', {});
    setSt(s => s ? { ...s, running: true } : s); // déclenche le polling
  }, 'Lancer la mise à jour ?\n\nLe site passe en maintenance, une sauvegarde est faite, puis git pull + build. En cas d’échec de build, l’ancienne version reste en ligne (rien n’est cassé).');
  const rollback = () => act('rollback', async () => {
    await apiPost('/api/admin/system/rollback', {});
    setSt(s => s ? { ...s, running: true } : s);
  }, `Revenir au commit précédent (${st?.prevCommit?.slice(0, 7) || '—'}) et reconstruire ?`);
  const backup = () => act('backup', () => apiPost('/api/admin/system/backup', {}));
  const restart = () => act('restart', () => apiPost('/api/admin/system/restart', {}), 'Redémarrer le serveur maintenant ?');
  const toggleMaint = () => act('maint', () => apiPost('/api/admin/system/maintenance', { on: !st?.maintenance }));

  if (!st) return <div className="loading">Chargement…</div>;
  const g = st.git;
  const updatable = g.behind > 0;

  return (
    <>
      <div className="topbar-row">
        <div><h1>Système</h1><p>Version, sauvegarde et mise à jour sûre du CMS.</p></div>
        <button className="btn btn-ghost" onClick={() => { setIncoming(null); load(); }} disabled={!!busy}><RefreshCw className="size-4" /> Actualiser</button>
      </div>

      {err && <p className="mb-3 text-sm text-red-600">{err}</p>}
      {st.maintenance && <div className="mb-3 flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"><ShieldAlert className="size-4" /> Mode maintenance actif — le site public affiche une page d’attente.</div>}
      {!st.underPm2 && <div className="mb-3 flex items-center gap-2 rounded-lg bg-neutral-500/10 px-3 py-2 text-sm text-neutral-500"><Server className="size-4" /> Hors PM2 : le redémarrage automatique est indisponible (les mises à jour se construisent, mais le redémarrage est manuel).</div>}

      {/* Cartes d'état */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card"><div className="flex items-center gap-2 text-xs text-neutral-500"><GitCommit className="size-3.5" /> VERSION</div><div className="mt-1 text-2xl font-bold">v{st.version}</div><div className="text-xs text-neutral-400">Node {st.node}</div></div>
        <div className="card"><div className="flex items-center gap-2 text-xs text-neutral-500"><GitCommit className="size-3.5" /> COMMIT</div><div className="mt-1 font-mono text-lg font-bold">{g.commit || '—'}</div><div className="truncate text-xs text-neutral-400" title={g.subject}>{g.branch}{g.dirty ? ' · modifié' : ''}</div></div>
        <div className="card"><div className="flex items-center gap-2 text-xs text-neutral-500"><ArrowUpCircle className="size-3.5" /> MISES À JOUR</div><div className={'mt-1 text-2xl font-bold ' + (updatable ? 'text-amber-600' : 'text-emerald-600')}>{updatable ? `${g.behind}` : 'À jour'}</div><div className="text-xs text-neutral-400">{updatable ? 'commit(s) en attente' : 'aucune en attente'}</div></div>
        <div className="card"><div className="flex items-center gap-2 text-xs text-neutral-500"><Clock className="size-3.5" /> EN LIGNE</div><div className="mt-1 text-2xl font-bold">{fmtUptime(st.uptimeSeconds)}</div><div className="text-xs text-neutral-400">{st.underPm2 ? 'PM2' : st.platform}</div></div>
      </div>

      {/* Actions */}
      <div className="card mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn" onClick={check} disabled={!!busy || st.running}><RefreshCw className={'size-4 ' + (busy === 'check' ? 'animate-spin' : '')} /> Vérifier les mises à jour</button>
          <button className="btn" onClick={update} disabled={!!busy || st.running || !updatable} title={updatable ? '' : 'Aucune mise à jour en attente'}><ArrowUpCircle className="size-4" /> Mettre à jour</button>
          <button className="btn btn-ghost" onClick={backup} disabled={!!busy || st.running}><Download className={'size-4 ' + (busy === 'backup' ? 'animate-spin' : '')} /> Sauvegarder</button>
          <button className="btn btn-ghost" onClick={toggleMaint} disabled={!!busy || st.running}><ShieldAlert className="size-4" /> {st.maintenance ? 'Lever la maintenance' : 'Maintenance'}</button>
          <div className="ml-auto flex gap-2">
            <button className="btn btn-ghost" onClick={rollback} disabled={!!busy || st.running || !st.prevCommit} title={st.prevCommit ? '' : 'Aucun commit précédent'}><RotateCcw className="size-4" /> Rollback</button>
            <button className="btn btn-ghost text-red-600" onClick={restart} disabled={!!busy || st.running || !st.underPm2}><Power className="size-4" /> Redémarrer</button>
          </div>
        </div>

        {st.running && <div className="mt-3 flex items-center gap-2 text-sm text-amber-600"><RefreshCw className="size-4 animate-spin" /> Opération en cours…</div>}
        {st.lastRun && !st.running && (
          <div className={'mt-3 flex items-center gap-2 text-sm ' + (st.lastRun.ok ? 'text-emerald-600' : 'text-red-600')}>
            {st.lastRun.ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {st.lastRun.message}
          </div>
        )}
      </div>

      {/* Commits entrants */}
      {incoming && (
        <div className="card mt-4">
          <h2 className="text-sm font-semibold">Commits en attente {incoming.length ? `(${incoming.length})` : ''}</h2>
          {incoming.length === 0 ? <p className="mt-2 text-sm text-neutral-500">Aucun — vous êtes à jour.</p> : (
            <ul className="mt-2 space-y-1 font-mono text-xs">{incoming.map((c, i) => <li key={i} className="truncate text-neutral-500">{c}</li>)}</ul>
          )}
        </div>
      )}

      {/* Journal en direct */}
      {log.length > 0 && (
        <div className="card mt-4">
          <h2 className="text-sm font-semibold">Journal</h2>
          <div ref={logRef} className="mt-2 max-h-72 overflow-auto rounded-lg bg-neutral-950 p-3 font-mono text-xs leading-relaxed text-neutral-300">
            {log.map((l, i) => <div key={i} className={l.line.startsWith('$') ? 'text-sky-400' : l.line.startsWith('✓') ? 'text-emerald-400' : l.line.startsWith('✗') || /échec|erreur/i.test(l.line) ? 'text-red-400' : ''}>{l.line}</div>)}
          </div>
        </div>
      )}

      {/* Sauvegardes récentes */}
      {st.backups.length > 0 && (
        <div className="card mt-4">
          <h2 className="text-sm font-semibold">Sauvegardes récentes</h2>
          <ul className="mt-2 space-y-1 font-mono text-xs text-neutral-500">{st.backups.map(b => <li key={b}>{b}</li>)}</ul>
        </div>
      )}
    </>
  );
}
