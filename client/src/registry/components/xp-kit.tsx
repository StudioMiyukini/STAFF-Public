/*
 * @id     cmscore.registry_components_xp_kit
 * @do     xp_window
 * @role   donnee
 * @layer  ui
 * @human  client — module « xp-kit ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Kit rétro « bureau 2001 » — l'esthétique des systèmes d'exploitation du début
 * des années 2000 : chrome de fenêtre bleu dégradé, faces beiges, biseaux durs.
 *
 * ---------------------------------------------------------------------------
 * Ce que ce kit est, et n'est pas
 * ---------------------------------------------------------------------------
 * Le genre « OS rétro » est établi et largement pratiqué en libre — `98.css` et
 * `XP.css` sont sous MIT. Ce kit en reprend l'idée et redessine tout en CSS.
 *
 * Il ne contient donc **aucun élément appartenant à Microsoft** : ni la
 * photographie du fond d'écran, ni les icônes, ni les logos, ni le nom du
 * produit. Le fond est un dégradé calculé, pas une image. Une esthétique se
 * réinterprète ; des marques et des photographies, non.
 *
 * ---------------------------------------------------------------------------
 * Les trois recettes du look
 * ---------------------------------------------------------------------------
 *   • **le biseau dur** — quatre ombres `inset` sans flou, clair en haut à
 *     gauche, sombre en bas à droite. C'est ce qui donne le relief taillé de
 *     l'époque, là où une ombre floue moderne donnerait du papier ;
 *   • **le dégradé de barre de titre en bandes** — plusieurs arrêts très
 *     rapprochés dans les premiers pour-cent, ce qui crée le reflet vitreux ;
 *   • **le champ creusé**, biseau inversé sur fond blanc : la saisie s'enfonce,
 *     les boutons ressortent. Cette opposition dit à elle seule ce qui est
 *     cliquable.
 */

const FACE = '#ece9d8';
const OMBRE = '#808080';
const NOIR = '#404040';

/** Biseau sortant (bouton, fenêtre) ou rentrant (champ, zone de contenu). */
function biseau(rentrant = false): string {
  const [hg, bd, hg2, bd2] = rentrant
    ? [OMBRE, '#ffffff', NOIR, '#dfdfdf']
    : ['#ffffff', OMBRE, '#dfdfdf', NOIR];
  return `inset 1px 1px 0 ${hg}, inset -1px -1px 0 ${bd}, inset 2px 2px 0 ${hg2}, inset -2px -2px 0 ${bd2}`;
}

// ---------------------------------------------------------------------------
// Fenêtre
// ---------------------------------------------------------------------------

export function XpWindow({
  titre,
  icone,
  children,
  actif = true,
  onFermer,
  onReduire,
  onAgrandir,
  className,
}: {
  titre: string;
  icone?: ReactNode;
  children?: ReactNode;
  actif?: boolean;
  onFermer?: () => void;
  onReduire?: () => void;
  onAgrandir?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn('overflow-hidden rounded-t-lg', className)}
      style={{
        background: FACE,
        border: '1px solid #0831d9',
        boxShadow: '2px 2px 6px rgba(0,0,0,.35)',
        fontFamily: 'Tahoma, Verdana, "DejaVu Sans", sans-serif',
      }}
    >
      {/* La barre de titre : les arrêts serrés du haut font le reflet vitreux. */}
      <div
        className="flex h-[30px] items-center gap-1.5 rounded-t-md px-1.5 pl-2"
        style={{
          background: actif
            ? 'linear-gradient(180deg,#0058ee 0%,#3593ff 4%,#288eff 6%,#0866dd 8%,#005dd5 88%,#004ab0 96%,#0055cc 100%)'
            : 'linear-gradient(180deg,#7697d8 0%,#95b0e0 8%,#7e9ed8 92%,#6f8fce 100%)',
        }}
      >
        {icone && <span className="shrink-0 text-[13px] leading-none">{icone}</span>}
        <span
          className="min-w-0 flex-1 truncate text-[12px] font-bold text-white"
          style={{ textShadow: '1px 1px 1px rgba(0,0,0,.45)' }}
        >
          {titre}
        </span>
        <div className="flex shrink-0 gap-0.5">
          {onReduire && <BoutonTitre libelle="Réduire" onClick={onReduire}>_</BoutonTitre>}
          {onAgrandir && <BoutonTitre libelle="Agrandir" onClick={onAgrandir}>□</BoutonTitre>}
          {onFermer && <BoutonTitre libelle="Fermer" rouge onClick={onFermer}>✕</BoutonTitre>}
        </div>
      </div>

      <div className="p-0.5">{children}</div>
    </div>
  );
}

function BoutonTitre({
  children, libelle, rouge, onClick,
}: { children: ReactNode; libelle: string; rouge?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={libelle}
      title={libelle}
      className="grid size-[21px] place-items-center rounded-[3px] text-[11px] font-bold leading-none text-white active:translate-y-px"
      style={{
        background: rouge
          ? 'linear-gradient(180deg,#e8846b 0%,#d8482c 45%,#b32f14 100%)'
          : 'linear-gradient(180deg,#529de4 0%,#2b6fc4 45%,#1c4f9c 100%)',
        border: '1px solid rgba(255,255,255,.55)',
        textShadow: '0 1px 1px rgba(0,0,0,.4)',
      }}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Bouton
// ---------------------------------------------------------------------------

export function XpButton({
  children, className, ...props
}: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'min-h-[23px] min-w-[75px] px-3 text-[11px] text-black active:pt-px',
        'focus-visible:outline focus-visible:outline-1 focus-visible:outline-dotted focus-visible:outline-black',
        'disabled:text-[#888] disabled:active:pt-0',
        className,
      )}
      style={{
        background: FACE,
        boxShadow: biseau(),
        fontFamily: 'Tahoma, Verdana, sans-serif',
        ...props.style,
      }}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Champ creusé
// ---------------------------------------------------------------------------

export function XpField({
  label, className, ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cn('flex items-center gap-2 text-[11px] text-black', className)} style={{ fontFamily: 'Tahoma, sans-serif' }}>
      <span className="shrink-0">{label}</span>
      <input
        {...props}
        className="min-h-[21px] min-w-0 flex-1 bg-white px-1.5 text-[11px] text-black focus:outline-none"
        style={{ boxShadow: biseau(true) }}
      />
    </label>
  );
}

// ---------------------------------------------------------------------------
// Panneau latéral bleu — les « tâches » de l'explorateur
// ---------------------------------------------------------------------------

export function XpTaskPanel({
  titre, children, className,
}: { titre: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-[4px]', className)} style={{ fontFamily: 'Tahoma, sans-serif' }}>
      <div
        className="px-2.5 py-1 text-[11px] font-bold text-[#0c327d]"
        style={{ background: 'linear-gradient(90deg,#f0f4fd 0%,#c6d8f7 100%)' }}
      >
        {titre}
      </div>
      <div
        className="flex flex-col gap-1.5 px-2.5 py-2 text-[11px] text-[#0c327d]"
        style={{ background: 'linear-gradient(180deg,#eff3fd 0%,#dbe6fb 100%)' }}
      >
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Barre des tâches
// ---------------------------------------------------------------------------

export function XpTaskbar({
  onDemarrer, taches, heure, className,
}: {
  onDemarrer?: () => void;
  taches?: { cle: string; libelle: string; actif?: boolean }[];
  heure?: string;
  className?: string;
}) {
  return (
    <div
      className={cn('flex h-[30px] items-center gap-1.5 pr-1', className)}
      style={{
        background: 'linear-gradient(180deg,#3168d5 0%,#4993e5 9%,#2b76dd 18%,#2361d2 92%,#2158c8 100%)',
        borderTop: '1px solid #4d90e8',
        fontFamily: 'Tahoma, sans-serif',
      }}
    >
      <button
        type="button"
        onClick={onDemarrer}
        className="flex h-full items-center gap-1.5 rounded-r-[10px] pl-2.5 pr-4 text-[13px] font-bold italic text-white active:brightness-95"
        style={{
          background: 'linear-gradient(180deg,#4b9b34 0%,#3d8b26 12%,#2f7a1c 55%,#256614 100%)',
          textShadow: '1px 1px 1px rgba(0,0,0,.45)',
        }}
      >
        <span aria-hidden className="grid size-4 place-items-center rounded-sm bg-white/85 text-[10px] text-[#2f7a1c]">◧</span>
        démarrer
      </button>

      <div className="flex min-w-0 flex-1 gap-1">
        {(taches ?? []).map((t) => (
          <button
            key={t.cle}
            type="button"
            className="min-w-0 max-w-40 flex-1 truncate px-2 py-1 text-left text-[11px] text-white"
            style={{
              background: t.actif ? 'rgba(0,0,0,.22)' : 'linear-gradient(180deg,#3d80e8 0%,#2c69cf 100%)',
              boxShadow: t.actif ? 'inset 1px 1px 2px rgba(0,0,0,.45)' : 'inset 1px 1px 0 rgba(255,255,255,.25)',
              borderRadius: 3,
            }}
          >
            {t.libelle}
          </button>
        ))}
      </div>

      {heure && (
        <div
          className="shrink-0 px-3 text-[11px] text-white"
          style={{ background: 'linear-gradient(180deg,#1592e6 0%,#0d7fd4 12%,#0a6cc0 100%)', height: '100%', display: 'grid', placeItems: 'center' }}
        >
          {heure}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bureau
// ---------------------------------------------------------------------------

/**
 * Fond de bureau.
 *
 * Un dégradé calculé — ciel, horizon, colline — et non la photographie
 * d'origine, qui est une œuvre protégée. L'évocation suffit et n'emprunte rien.
 */
export function XpDesktop({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={{
        background:
          'linear-gradient(180deg,#2b6fd4 0%,#4f97e0 28%,#8fc4ee 46%,#cfe6f5 54%,#a8d06a 58%,#6faf3c 72%,#4e8f28 100%)',
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-[38%] h-[26%]"
        style={{ background: 'radial-gradient(120% 100% at 50% 100%, rgba(255,255,255,.55), transparent 70%)' }}
      />
      {children}
    </div>
  );
}
