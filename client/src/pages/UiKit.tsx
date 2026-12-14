/*
 * @id     cmscore.pages_uikit
 * @do     parcourir_elements_ui
 * @role   ui
 * @layer  ui
 * @human  Page admin « Éléments UI » : galerie de tous les composants d'ui.staff (démos live par catégorie, aperçu et code d'usage), intégrée au noyau.
 */
import { useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { CATALOGUE, type Composant, type Categorie } from '@/registry/catalogue';
import type { Demo } from '@/registry/demos/atelier';
import { DEMOS_SOCLE } from '@/registry/demos/socle';
import { DEMOS_CONTENU } from '@/registry/demos/contenu';
import { DEMOS_APPLI } from '@/registry/demos/appli';
import { DEMOS_KITS } from '@/registry/demos/kits';
import { DEMOS_STYLES } from '@/registry/demos/styles';
import { DEMOS_JEU } from '@/registry/demos/jeu';
import { DEMOS_RUE } from '@/registry/demos/rue';
import { DEMOS_FORMULAIRE } from '@/registry/demos/formulaire';
import { DEMOS_APPLICATION } from '@/registry/demos/application';
import { DEMOS_VITRINE } from '@/registry/demos/vitrine';
import { DEMOS_MOUVEMENT } from '@/registry/demos/mouvement';

/** Toutes les démonstrations d'ui.staff, fusionnées, indexées par nom de composant. */
const DEMOS: Record<string, Demo> = {
  ...DEMOS_SOCLE, ...DEMOS_CONTENU, ...DEMOS_APPLI, ...DEMOS_KITS, ...DEMOS_STYLES,
  ...DEMOS_JEU, ...DEMOS_RUE, ...DEMOS_FORMULAIRE, ...DEMOS_APPLICATION,
  ...DEMOS_VITRINE, ...DEMOS_MOUVEMENT,
};

const CAT_LABELS: Record<Categorie, string> = {
  'mise-en-page': 'Mise en page', navigation: 'Navigation', affichage: 'Affichage',
  fond: 'Fond', formulaire: 'Formulaire', donnees: 'Données', retour: 'Retour',
  surcouche: 'Surcouche', theme: 'Thème',
};
const ORDER: Categorie[] = ['mise-en-page', 'navigation', 'affichage', 'formulaire', 'donnees', 'retour', 'surcouche', 'fond', 'theme'];

export function UiKitPage() {
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const withDemo = useMemo(() => CATALOGUE.filter((c) => DEMOS[c.nom]), []);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return withDemo;
    return withDemo.filter((c) => `${c.titre} ${c.nom} ${c.description}`.toLowerCase().includes(s));
  }, [q, withDemo]);
  const byCat = useMemo(() => {
    const m = new Map<Categorie, Composant[]>();
    for (const c of filtered) { const a = m.get(c.categorie) || []; a.push(c); m.set(c.categorie, a); }
    return ORDER.filter((k) => m.has(k)).map((k) => [k, m.get(k)!] as const);
  }, [filtered]);

  // ── Aperçu d'un composant ──
  if (sel) {
    const c = CATALOGUE.find((x) => x.nom === sel);
    const demo = DEMOS[sel];
    if (!c || !demo) { setSel(null); return null; }
    const Rendu = demo.Rendu;
    return (
      <>
        <button className="btn btn-ghost mb-3" onClick={() => setSel(null)}><ArrowLeft className="size-4" /> Tous les éléments</button>
        <div className="topbar-row">
          <div>
            <h1>{c.titre} <span className="ml-1 font-mono text-sm font-normal text-neutral-400">{c.nom}</span></h1>
            <p>{c.description}</p>
          </div>
          <span className={'rounded-full px-2 py-0.5 text-xs ' + (c.source === 'maison' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-sky-500/15 text-sky-600')}>{c.source === 'maison' ? 'maison' : 'dérivé'}</span>
        </div>
        {demo.propos && <p className="mb-3 max-w-[70ch] text-sm text-neutral-500">{demo.propos}</p>}
        <div className="card"><div className="overflow-hidden rounded-xl border border-black/10 p-5 dark:border-white/10"><Rendu /></div></div>
        <div className="card mt-4">
          <h2 className="mb-2 text-sm font-semibold">Usage</h2>
          <pre className="overflow-auto rounded-lg bg-neutral-950 p-3 font-mono text-xs leading-relaxed text-neutral-200"><code>{demo.code}</code></pre>
        </div>
      </>
    );
  }

  // ── Galerie ──
  return (
    <>
      <div className="topbar-row">
        <div><h1>Éléments UI</h1><p>{withDemo.length} composants d’ui.staff, prêts à l’emploi dans vos pages.</p></div>
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-neutral-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un élément…"
            className="w-56 rounded-lg border border-black/15 bg-white py-2 pl-8 pr-3 text-sm dark:border-white/15 dark:bg-neutral-800" />
        </label>
      </div>

      {byCat.length === 0 ? <p className="py-8 text-center text-neutral-500">Aucun élément ne correspond.</p> : byCat.map(([cat, items]) => (
        <div key={cat} className="mb-7">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">{CAT_LABELS[cat] || cat} <span className="text-neutral-300 dark:text-neutral-600">· {items.length}</span></h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((c) => (
              <button key={c.nom} onClick={() => setSel(c.nom)}
                className="card flex flex-col items-start gap-1 text-left transition hover:-translate-y-0.5 hover:border-black/20 dark:hover:border-white/20">
                <span className="font-medium">{c.titre}</span>
                <span className="line-clamp-2 text-xs text-neutral-500">{c.description}</span>
                <span className="mt-1 font-mono text-[11px] text-neutral-400">{c.nom}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
