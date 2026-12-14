/*
 * @id     cmscore.comp_wishlist_button
 * @do     basculer_favori
 * @role   ui
 * @layer  ui
 * @human  Bouton « cœur » qui ajoute/retire un produit de la liste de souhaits du client (masqué si non connecté).
 */
import { Heart } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useCustomerMe, useWishlist, useToggleWishlist } from '@/api/public';

export function WishlistButton({ productId, className = '' }: { productId: number; className?: string }) {
  const me = useCustomerMe();
  const list = useWishlist();
  const toggle = useToggleWishlist();

  if (!me.data) {
    return <Link to="/account" className={'inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-800 ' + className}>
      <Heart className="size-4" /> Se connecter pour enregistrer
    </Link>;
  }
  const inList = (list.data || []).some(i => i.id === productId);
  return (
    <button
      type="button"
      aria-pressed={inList}
      disabled={toggle.isPending}
      onClick={() => toggle.mutate({ productId, add: !inList })}
      className={'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ' +
        (inList
          ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/40'
          : 'border-neutral-300 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-800') + ' ' + className}
    >
      <Heart className={'size-4 ' + (inList ? 'fill-rose-500 text-rose-500' : '')} />
      {inList ? 'Dans mes favoris' : 'Ajouter aux favoris'}
    </button>
  );
}
