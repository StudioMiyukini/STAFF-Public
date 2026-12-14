/*
 * @id     cmscore.registry_components_paper_kit
 * @do     paper_styles
 * @role   donnee
 * @layer  ui
 * @human  client — module « paper-kit ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit imprimé — papier crème, empattements, trame de demi-teinte.
 *
 * ---------------------------------------------------------------------------
 * La trame Ben-Day, en une déclaration
 * ---------------------------------------------------------------------------
 * L'imprimerie ne sait pas faire de gris : elle fait des points noirs plus ou
 * moins gros. C'est ce qu'on reproduit avec un `radial-gradient` répété — un
 * point par case, dont le rayon donne la densité. Deux trames superposées et
 * décalées de quelques degrés produisent même le moiré caractéristique des
 * bichromies mal calées.
 *
 * L'effet est purement calculé : aucune image, donc net à tous les zooms et
 * recolorable d'une variable. Un scan de trame, lui, pixellise dès 200 %.
 *
 * ---------------------------------------------------------------------------
 * Le tampon, et pourquoi `multiply`
 * ---------------------------------------------------------------------------
 * Un tampon posé en opacité simple éclaircit ce qu'il recouvre et paraît
 * flotter au-dessus. `mix-blend-mode: multiply` le fait au contraire *entrer*
 * dans le papier : l'encre s'ajoute à celle qui est déjà là, exactement comme
 * un vrai tampon sur un document déjà imprimé.
 *
 * ---------------------------------------------------------------------------
 * Sur les polices
 * ---------------------------------------------------------------------------
 * Le kit n'en charge aucune — un fichier de police est un binaire sous licence,
 * et ce registre ne sert que du code. Il s'appuie sur la pile à empattements du
 * système, qui existe partout. Posez la vôtre sur `--pap-titre` si vous en avez
 * une.
 */

export function PaperStyles() {
  useStyles('operateur-papier', `
.pap {
  --pap-encre: #24211c;
  --pap-fond: #f4efe2;
  --pap-rouge: #b23a2e;
  color: var(--pap-encre);
  background: var(--pap-fond);
  font-family: var(--pap-corps, Georgia, "Iowan Old Style", "Times New Roman", serif);
}
/* Les fibres : deux voiles tres pales, decales, qui cassent l'aplat. */
.pap-fibre {
  background-image:
    radial-gradient(circle at 20% 30%, rgba(36,33,28,.045) 0 1px, transparent 1px),
    radial-gradient(circle at 70% 60%, rgba(36,33,28,.035) 0 1px, transparent 1px);
  background-size: 13px 13px, 17px 17px;
}
/* La trame : un point par case, le rayon fait la densite. */
.pap-trame {
  background-image: radial-gradient(circle, var(--pap-encre) var(--pap-rayon, 1.4px), transparent var(--pap-rayon, 1.4px));
  background-size: var(--pap-maille, 6px) var(--pap-maille, 6px);
}
.pap-titre {
  font-family: var(--pap-titre, Georgia, "Iowan Old Style", "Times New Roman", serif);
  text-wrap: balance;
}
.pap-filet { border: 0; border-top: 1px solid rgba(36,33,28,.35); }
.pap-filet-double { border: 0; border-top: 3px double rgba(36,33,28,.45); }

.pap-tampon {
  mix-blend-mode: multiply;
  border: 3px double var(--pap-rouge);
  color: var(--pap-rouge);
}
/* Sans support du melange, le tampon flotterait : on l'attenue plutot. */
@supports not (mix-blend-mode: multiply) { .pap-tampon { opacity: .82; } }

.pap-lettrine::first-letter {
  float: left; font-size: 3.1em; line-height: .82; padding: .06em .09em 0 0;
  font-weight: 700;
}
.pap-colonnes { column-gap: 2.2rem; column-rule: 1px solid rgba(36,33,28,.22); }
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function PaperSheet({
  children,
  className,
  trame = false,
}: {
  children?: ReactNode;
  className?: string;
  /** Pose la trame sur toute la feuille. Discret : c'est un fond, pas un motif. */
  trame?: boolean;
}) {
  return (
    <div
      className={cn('pap pap-fibre relative p-7 sm:p-10', className)}
      style={{ boxShadow: '0 1px 2px rgba(36,33,28,.12), 0 12px 30px rgba(36,33,28,.10)' }}
    >
      <PaperStyles />
      {trame && (
        <span
          aria-hidden
          className="pap-trame pointer-events-none absolute inset-0"
          style={{ ['--pap-rayon' as string]: '1px', ['--pap-maille' as string]: '7px', opacity: 0.28 }}
        />
      )}
      <div className="relative">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function PaperHeading({
  children,
  niveau = 2,
  surtitre,
  className,
}: {
  children: ReactNode;
  niveau?: 1 | 2 | 3;
  /** Petite ligne au-dessus, en capitales espacées — la rubrique. */
  surtitre?: string;
  className?: string;
}) {
  const Balise = `h${niveau}` as 'h1' | 'h2' | 'h3';
  const tailles = {
    1: 'text-[clamp(2rem,6vw,3.4rem)] leading-[1.04]',
    2: 'text-[clamp(1.4rem,4vw,2rem)] leading-[1.12]',
    3: 'text-[1.15rem] leading-snug',
  } as const;

  return (
    <header className={cn('pap', className)}>
      <PaperStyles />
      {surtitre && (
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--pap-rouge)' }}>
          {surtitre}
        </p>
      )}
      <Balise className={cn('pap-titre font-bold', tailles[niveau])}>{children}</Balise>
    </header>
  );
}

/* -------------------------------------------------------------------------- */

export function PaperRule({ double = false, className }: { double?: boolean; className?: string }) {
  return (
    <>
      <PaperStyles />
      <hr className={cn('pap', double ? 'pap-filet-double' : 'pap-filet', className)} />
    </>
  );
}

/* -------------------------------------------------------------------------- */

/** Note marginale — l'annotation au crayon dans la marge. */
export function PaperNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <aside
      className={cn('pap pl-3 text-[12.5px] italic leading-relaxed', className)}
      style={{ borderLeft: '2px solid rgba(36,33,28,.28)', color: 'rgba(36,33,28,.7)' }}
    >
      <PaperStyles />
      {children}
    </aside>
  );
}

/* -------------------------------------------------------------------------- */

export function PaperStamp({
  children,
  angle = -8,
  className,
}: {
  children: ReactNode;
  angle?: number;
  className?: string;
}) {
  return (
    <span
      className={cn('pap-tampon inline-block px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.18em]', className)}
      style={{ rotate: `${angle}deg` }}
    >
      <PaperStyles />
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Colonnes de journal.
 *
 * `column-count` coupe le texte à la hauteur du conteneur ; sans hauteur fixe,
 * il équilibre les colonnes tout seul. On ne s'en sert que pour du texte
 * continu : mettre des blocs interactifs en colonnes casse l'ordre de
 * tabulation, qui suit le flux et non ce que l'œil voit.
 */
export function PaperColumns({
  children,
  colonnes = 2,
  lettrine = false,
  className,
}: {
  children: ReactNode;
  colonnes?: 2 | 3;
  lettrine?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn('pap pap-colonnes text-[14px] leading-[1.65]', lettrine && 'pap-lettrine', className)}
      style={{ columnCount: colonnes }}
    >
      <PaperStyles />
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Un aplat de trame seul — vignette, cartouche, séparateur illustré. */
export function PaperHalftone({
  maille = 6,
  rayon = 1.6,
  className,
}: {
  maille?: number;
  rayon?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn('pap-trame block', className)}
      style={{ ['--pap-maille' as string]: `${maille}px`, ['--pap-rayon' as string]: `${rayon}px` }}
    >
      <PaperStyles />
    </span>
  );
}
