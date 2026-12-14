/*
 * @id     cmscore.pages_wishlist
 * @do     afficher_favoris
 * @role   ui
 * @layer  ui
 * @human  Page publique « Mes favoris » : produits enregistrés par le client connecté, avec retrait rapide.
 */
import { Heart, Trash2 } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useCustomerMe, useWishlist, useToggleWishlist } from '@/api/public';

const euros = (c: number) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export function WishlistPage() {
  const me = useCustomerMe();
  const list = useWishlist();
  const toggle = useToggleWishlist();

  if (!me.data) {
    return <div className="mx-auto max-w-md py-16 text-center">
      <Heart className="mx-auto size-8 text-neutral-300" />
      <h1 className="mt-3 text-xl font-semibold">Mes favoris</h1>
      <p className="mt-1 text-neutral-500">Connectez-vous pour retrouver vos produits enregistrés.</p>
      <Link to="/account" className="mt-4 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">Se connecter</Link>
    </div>;
  }

  const items = list.data || [];
  return (
    <div className="mx-auto max-w-4xl py-8">
      <h1 className="text-2xl font-bold">Mes favoris <span className="text-neutral-400">({items.length})</span></h1>
      {list.isLoading ? <p className="mt-6 text-neutral-500">Chargement…</p> : items.length === 0 ? (
        <p className="mt-6 text-neutral-500">Aucun produit enregistré pour l'instant.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(p => {
            const price = p.sale_price_cents > 0 ? p.sale_price_cents : p.price_cents;
            return (
              <div key={p.id} className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-neutral-900">
                <Link to="/products/$slug" params={{ slug: p.slug }} className="block aspect-[4/3] bg-neutral-100 dark:bg-neutral-800">
                  {p.image_url && <img src={p.image_url} alt={p.name} className="size-full object-cover" loading="lazy" />}
                </Link>
                <div className="p-3">
                  <Link to="/products/$slug" params={{ slug: p.slug }} className="line-clamp-1 font-medium hover:underline">{p.name}</Link>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-mono text-sm">{euros(price)}</span>
                    <button onClick={() => toggle.mutate({ productId: p.id, add: false })} disabled={toggle.isPending}
                      className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-rose-600" aria-label="Retirer">
                      <Trash2 className="size-3.5" /> Retirer
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
