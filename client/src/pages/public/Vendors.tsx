/*
 * @id     cmscore.pages_public_vendors
 * @do     afficher_annuaire_vendeurs
 * @role   ui
 * @layer  ui
 * @human  Page publique « Boutiques » : annuaire des vendeurs de la marketplace, chacun menant à sa vitrine.
 */
import { Link } from '@tanstack/react-router';
import { Store } from 'lucide-react';
import { usePublicVendors } from '@/api/public';

export function VendorsDirectoryPage() {
  const q = usePublicVendors();
  const items = q.data || [];
  return (
    <div className="mx-auto max-w-4xl py-10">
      <h1 className="text-2xl font-bold">Boutiques</h1>
      <p className="mt-1 text-neutral-500">Nos vendeurs et leurs créations.</p>
      {q.isLoading ? <p className="mt-6 text-neutral-500">Chargement…</p> : items.length === 0 ? (
        <p className="mt-6 text-neutral-500">Aucune boutique pour l'instant.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(v => (
            <Link key={v.id} to="/boutique/$slug" params={{ slug: v.slug }} className="rounded-2xl border border-black/10 bg-white p-4 transition-shadow hover:shadow-md dark:border-white/10 dark:bg-neutral-900">
              <div className="flex items-center gap-3">
                {v.logo_url ? <img src={v.logo_url} alt="" className="size-12 rounded-lg object-cover" /> : <span className="grid size-12 place-items-center rounded-lg bg-neutral-100 dark:bg-neutral-800"><Store className="size-5 text-neutral-400" /></span>}
                <div><div className="font-semibold">{v.name}</div><div className="text-xs text-neutral-400">{v.product_count} produit(s)</div></div>
              </div>
              {v.bio && <p className="mt-2 line-clamp-2 text-sm text-neutral-500">{v.bio}</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
