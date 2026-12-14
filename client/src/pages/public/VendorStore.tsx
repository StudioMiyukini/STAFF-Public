/*
 * @id     cmscore.pages_vendor_store
 * @do     afficher_vitrine_vendeur
 * @role   ui
 * @layer  ui
 * @human  Vitrine publique d'un vendeur : sa présentation et ses produits publiés.
 */
import { Link, useParams } from '@tanstack/react-router';
import { Store } from 'lucide-react';
import { usePublicVendor } from '@/api/public';

const euros = (c: number) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export function VendorStorePage() {
  const { slug } = useParams({ strict: false }) as { slug: string };
  const q = usePublicVendor(slug);
  if (q.isLoading) return <div className="loading">Chargement…</div>;
  if (q.isError || !q.data) return <div className="empty">Cette boutique n'existe pas ou n'est plus disponible.</div>;
  const { vendor, products } = q.data;
  return (
    <div className="mx-auto max-w-5xl py-8">
      <div className="flex items-center gap-4">
        {vendor.logo_url ? <img src={vendor.logo_url} alt="" className="size-16 rounded-xl object-cover" /> : <span className="grid size-16 place-items-center rounded-xl bg-neutral-100 dark:bg-neutral-800"><Store className="size-7 text-neutral-400" /></span>}
        <div><h1 className="text-2xl font-bold">{vendor.name}</h1>{vendor.bio && <p className="mt-1 max-w-2xl text-neutral-500">{vendor.bio}</p>}</div>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {products.length === 0 && <p className="text-neutral-500">Aucun produit publié.</p>}
        {products.map(p => {
          const price = p.sale_price_cents > 0 ? p.sale_price_cents : p.price_cents;
          return (
            <Link key={p.id} to="/products/$slug" params={{ slug: p.slug }} className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-neutral-900">
              <div className="aspect-square bg-neutral-100 dark:bg-neutral-800">{p.image_url && <img src={p.image_url} alt={p.name} className="size-full object-cover" loading="lazy" />}</div>
              <div className="p-3"><div className="line-clamp-1 font-medium">{p.name}</div><div className="mt-1 font-mono text-sm">{euros(price)}</div></div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
