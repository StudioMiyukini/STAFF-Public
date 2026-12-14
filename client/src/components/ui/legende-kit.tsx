import { useId, useRef, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';
import { CompassRose, OrnamentRule } from '@/components/ui/ornaments';

/**
 * Kit « Légende » — marine et or, pour une table de jeu de rôle en ligne.
 *
 * C'est l'habillage de l’opérateur JDR (jdr.example.org), sorti en kit : un ciel
 * d'illustration sous un voile marine, des barres de nuit liserées d'or, des
 * panneaux clairs à bandeau marine, des titres en capitales d'affiche italiques
 * dont un mot prend la dorure.
 *
 * ---------------------------------------------------------------------------
 * Ce qui va avec
 * ---------------------------------------------------------------------------
 * Le kit pose le monde. Les pièces de jeu sont des composants à part, que l'on
 * peut prendre sans lui et qui s'accordent avec lui sans réglage :
 *
 *   chamfer-button   le bouton à pans coupés (appels à l'action)
 *   character-card   la carte de personnage 3:4
 *   resource-gauge   les jauges de vie et de magie
 *   stat-radar       le radar des caractéristiques
 *   dice-roller      le lanceur de dés
 *   ornaments        rose des vents, dé à vingt faces, filet à losange
 *
 * Ils s'accordent parce que le panneau **papier** redéfinit les jetons
 * `--st-*` du registre à ses couleurs claires : une jauge ou un lanceur de
 * dés posé dedans passe en encre marine sur papier, et le même composant posé
 * sur la nuit reste clair. Aucune variante à choisir.
 *
 * ---------------------------------------------------------------------------
 * Polices
 * ---------------------------------------------------------------------------
 * Le kit appelle **Noto Serif Display** (titres) et **Noto Serif** (texte),
 * toutes deux sous licence SIL OFL, et retombe sur Georgia. Chargez-les vous-
 * même — Google Fonts, ou les fichiers WOFF servis par votre site — ou
 * remplacez `--legende-titre` et `--legende-texte` sur `.legende`.
 *
 * ---------------------------------------------------------------------------
 * Contrastes vérifiés
 * ---------------------------------------------------------------------------
 *   encre #13213f sur papier ............ 14,9:1
 *   encre tertiaire #56688d sur papier .. 5,3:1
 *   lait #fffaf0 sur bandeau marine ..... 14,6:1
 *   encre d'or #2a1b05 sur or ........... 11,8:1
 *   pastilles de statut (texte blanc) ... ≥ 4,8:1
 *
 * Les titres posés sur l'illustration ont une double ombre portée : c'est elle,
 * et le voile, qui garantissent la lecture — pas la chance d'un ciel sombre.
 */

const CSS = `
.legende {
  --marine-950:#06122f; --marine-900:#0a1a3f; --marine-800:#0f2a5c; --marine-700:#16397a; --marine-600:#1f4a96;
  --or-100:#fff3c8; --or-200:#fbe39a; --or-300:#f3d27a; --or-400:#e5b850; --or-600:#b8862b; --or-700:#8a5f17;
  --encre-or:#2a1b05; --lait:#fffaf0; --lait-2:#e6e0d0;
  --papier:rgba(241,246,253,.97); --papier-2:#e2eaf6; --papier-3:#d4e0f1; --ligne:#c3d1e6;
  --encre:#13213f; --encre-2:#34466b; --encre-3:#56688d;
  --legende-titre:"Noto Serif Display","Iowan Old Style",Georgia,serif;
  --legende-texte:"Noto Serif",Georgia,serif;
  --titre-police:var(--legende-titre);
  --sortie:cubic-bezier(.16,1,.3,1);
  --ombre:0 2px 6px rgba(3,12,36,.18),0 18px 40px -22px rgba(3,12,36,.6);
  /* Jetons du registre, version nuit : ce qui est posé directement sur la scène. */
  --st-ink:#fffaf0; --st-ink-doux:#e6e0d0; --st-ink-faible:rgba(230,224,208,.7);
  --st-filet:rgba(243,210,122,.3); --st-voile:rgba(255,250,240,.06); --st-fond:#0f2a5c;
  --st-inverse-fond:#fbe39a; --st-inverse-encre:#2a1b05; --st-alerte:#ffb4a8;
  font-family:var(--legende-texte); color:var(--lait); font-variant-numeric:tabular-nums;
}
.legende ::selection { background:var(--or-300); color:var(--marine-900); }
.legende :focus-visible { outline:2px solid var(--or-200); outline-offset:3px; }

/* Scène : l'illustration, puis le voile qui fonce vers le bas, là où vit le contenu. */
.lg-scene { position:relative; isolation:isolate; overflow:hidden; background:var(--marine-900); }
.lg-scene-image { position:absolute; inset:0; z-index:-2; width:100%; height:100%; object-fit:cover; }
.lg-scene-voile {
  position:absolute; inset:0; z-index:-1; pointer-events:none;
  background:linear-gradient(to bottom, rgba(6,18,47,.3) 0%, rgba(6,18,47,.12) 18%, rgba(8,24,62,.64) 46%, rgba(7,20,52,.9) 78%, rgba(6,18,47,.96) 100%);
}
.lg-scene-nue {
  background:
    radial-gradient(60% 50% at 78% 8%, rgba(243,210,122,.16), transparent 70%),
    radial-gradient(70% 60% at 12% 0%, rgba(42,120,219,.35), transparent 70%),
    linear-gradient(180deg, #16397a 0%, #0a1a3f 55%, #06122f 100%);
}

/* Barre haute */
.lg-barre {
  position:relative; z-index:5; display:flex; align-items:center; gap:16px; min-height:68px; padding:0 clamp(14px,3vw,40px);
  background:linear-gradient(to bottom, rgba(7,22,60,.94), rgba(12,36,92,.8));
  border-bottom:1px solid rgba(243,210,122,.45); box-shadow:0 10px 26px -16px rgba(3,10,30,.8);
  backdrop-filter:blur(6px);
}
.lg-barre.collante { position:sticky; top:0; }
.lg-nav { display:flex; align-self:stretch; gap:clamp(6px,1.6vw,26px); overflow-x:auto; scrollbar-width:none; }
.lg-nav::-webkit-scrollbar { display:none; }
.lg-nav a {
  position:relative; display:inline-flex; align-items:center; gap:8px; padding:0 4px; white-space:nowrap;
  color:var(--lait-2); text-decoration:none; transition:color .16s ease;
}
.lg-nav a:hover { color:var(--lait); }
.lg-nav a[aria-current="page"] { color:var(--or-300); font-weight:700; }
.lg-nav a[aria-current="page"]::after {
  content:""; position:absolute; left:-6px; right:-6px; bottom:0; height:3px;
  background:linear-gradient(90deg, transparent, var(--or-300) 18%, var(--or-200) 50%, var(--or-300) 82%, transparent);
}
.lg-marque { display:inline-flex; align-items:center; gap:8px; flex:none; color:inherit; text-decoration:none; }
.lg-marque-mots { display:flex; flex-direction:column; line-height:.9; font-family:var(--legende-titre); font-style:italic; }
.lg-marque-haut { font-size:.68rem; letter-spacing:.16em; text-transform:uppercase; color:var(--or-200); padding-left:.2em; }
.lg-marque-bas {
  font-size:1.8rem; font-weight:700; padding-right:.1em;
  background:linear-gradient(180deg, var(--or-100) 15%, var(--or-300) 55%, var(--or-600) 100%);
  -webkit-background-clip:text; background-clip:text; color:transparent;
}

/* Titre de page */
.lg-titre {
  margin:0; font-family:var(--legende-titre); font-style:italic; font-weight:700;
  font-size:clamp(2rem,4.2vw,3.4rem); line-height:1.05; color:var(--lait); text-wrap:balance;
  text-shadow:0 2px 4px rgba(4,16,48,.4), 0 10px 30px rgba(4,16,48,.55);
}
.lg-titre em {
  font-style:italic; padding-right:.08em; text-shadow:none; color:transparent;
  background:linear-gradient(180deg,#fff4c8 12%,#f5d273 44%,#d9a23a 72%); -webkit-background-clip:text; background-clip:text;
  filter:drop-shadow(0 3px 8px rgba(4,16,48,.5));
}
.lg-sous { margin:0; font-style:italic; font-size:clamp(1rem,1.4vw,1.15rem); text-shadow:0 2px 10px rgba(4,16,48,.7); }
.lg-fil {
  display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:.9rem; color:var(--lait);
  text-shadow:0 1px 2px rgba(4,16,48,.9), 0 2px 10px rgba(4,16,48,.75);
}
.lg-fil a { color:var(--or-200); text-decoration:none; }
.lg-fil a:hover { color:var(--or-100); }

/* Panneaux */
.lg-panneau {
  position:relative; display:flex; flex-direction:column; min-width:0; overflow:hidden; border-radius:12px;
  border:1px solid rgba(243,210,122,.55); box-shadow:var(--ombre);
}
.lg-papier {
  background:var(--papier); color:var(--encre);
  --st-ink:#13213f; --st-ink-doux:#34466b; --st-ink-faible:#56688d;
  --st-filet:#c3d1e6; --st-voile:rgba(19,33,63,.045); --st-fond:#fff;
  --st-inverse-fond:#0f2a5c; --st-inverse-encre:#fffaf0; --st-alerte:#b42318;
}
.lg-nuit { background:rgba(10,26,66,.88); color:var(--lait); }
.lg-panneau-tete {
  display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; min-height:52px; padding:8px 16px;
  background:linear-gradient(180deg, var(--marine-800), var(--marine-900)); color:var(--lait);
  border-bottom:1px solid rgba(243,210,122,.55);
  /* Le bandeau est toujours de nuit, même dans un panneau papier. */
  --st-ink:#fffaf0; --st-ink-doux:#e6e0d0; --st-filet:rgba(243,210,122,.45);
}
.lg-panneau-tete h2, .lg-panneau-tete h3 { margin:0; font:700 1.1rem/1.2 var(--legende-texte); letter-spacing:.01em; color:inherit; }
.lg-panneau-tete > svg { color:var(--or-300); flex:none; }
.lg-panneau-action { margin-left:auto; display:flex; align-items:center; gap:8px; }
.lg-panneau-corps { display:flex; flex-direction:column; gap:12px; min-width:0; padding:16px; }
.lg-panneau-corps.serre { gap:8px; padding:12px 14px; }

/* Boutons de panneau */
.lg-bouton {
  display:inline-flex; align-items:center; justify-content:center; gap:7px; min-height:36px; padding:0 14px;
  border-radius:8px; border:1px solid var(--marine-700); background:transparent; color:var(--marine-800);
  font:700 .9rem/1 var(--legende-texte); white-space:nowrap; text-decoration:none; cursor:pointer;
  transition:background-color .14s ease, color .14s ease, border-color .14s ease;
}
.lg-bouton:hover:not(:disabled) { background:var(--marine-800); color:var(--lait); }
.lg-bouton.plein { background:var(--marine-800); color:var(--lait); }
.lg-bouton.plein:hover:not(:disabled) { background:var(--marine-700); }
.lg-bouton.or { border-color:var(--or-600); background:linear-gradient(180deg,#fde9a8,#e8bb51); color:var(--encre-or); }
.lg-bouton.or:hover:not(:disabled) { background:linear-gradient(180deg,#fff0bd,#f0c862); color:var(--encre-or); }
.lg-bouton.discret { border-color:transparent; color:var(--encre-2); }
.lg-bouton.discret:hover:not(:disabled) { background:var(--papier-3); color:var(--encre); }
.lg-bouton.danger { border-color:rgba(180,35,24,.5); color:#b42318; }
.lg-bouton.danger:hover:not(:disabled) { background:#b42318; color:#fff; }
.lg-bouton.petit { min-height:30px; padding:0 10px; font-size:.82rem; }
.lg-bouton:disabled { opacity:.5; cursor:not-allowed; }
/* Sur la nuit (bandeau, panneau sombre), le contour passe à l'or. */
.lg-nuit .lg-bouton:not(.or):not(.plein), .lg-panneau-tete .lg-bouton:not(.or):not(.plein) { border-color:rgba(243,210,122,.6); color:var(--or-100); }
.lg-nuit .lg-bouton:not(.or):not(.plein):hover:not(:disabled), .lg-panneau-tete .lg-bouton:not(.or):not(.plein):hover:not(:disabled) { background:rgba(243,210,122,.16); color:var(--or-100); }

/* Pastilles */
.lg-pastille { display:inline-flex; align-items:center; gap:5px; padding:3px 11px; border-radius:999px; font-size:.78rem; font-weight:700; white-space:nowrap; color:#fff; }
.lg-pastille > svg { flex:none; }
.lg-pastille.en_cours { background:#1d8049; }
.lg-pastille.en_pause { background:#6a4cc9; }
.lg-pastille.preparation { background:#2b68c8; }
.lg-pastille.terminee { background:#697184; }
.lg-pastille.danger { background:#b42318; }
.lg-pastille.or, .lg-pastille.mj { background:linear-gradient(180deg,#fde9a8,#e8bb51); color:var(--encre-or); }
.lg-pastille.nuit, .lg-pastille.joueur { background:rgba(10,26,66,.84); color:var(--lait); border:1px solid rgba(243,210,122,.5); padding:2px 10px; }
.lg-pastille.nuit > svg { color:var(--or-300); }

/* Onglets : la face active est d'or, les autres de nuit. */
.lg-onglets { display:flex; gap:4px; overflow-x:auto; scrollbar-width:none; padding:0 2px; }
.lg-onglets::-webkit-scrollbar { display:none; }
.lg-onglet {
  position:relative; isolation:isolate; flex:1 0 auto; display:inline-flex; align-items:center; justify-content:center; gap:8px;
  min-height:46px; padding:0 18px; border:0; background:none; color:var(--lait); cursor:pointer;
  font:700 .96rem/1 var(--legende-texte); white-space:nowrap;
}
.lg-onglet::before {
  content:""; position:absolute; inset:0; z-index:-1; border-radius:10px 10px 0 0;
  background:linear-gradient(180deg, rgba(24,52,112,.92), rgba(8,22,58,.92));
  border:1px solid rgba(243,210,122,.45); border-bottom:0;
}
.lg-onglet[aria-selected="true"] { color:var(--encre-or); }
.lg-onglet[aria-selected="true"]::before { background:linear-gradient(180deg,#fde9a8 0%,#f2cb62 50%,#e2ae48 100%); border-color:var(--or-600); }
.lg-onglet:hover:not([aria-selected="true"]) { color:var(--or-100); }
.lg-onglet:focus-visible { outline-offset:-4px; border-radius:10px 10px 0 0; }
.lg-onglets-panneau > .lg-panneau:first-child { border-top-left-radius:0; border-top-right-radius:0; }

/* Champs */
.lg-champ { display:flex; flex-direction:column; gap:5px; min-width:0; }
.lg-champ-libelle { font-size:.84rem; font-weight:700; color:var(--st-ink-doux); }
.lg-champ-aide { font-size:.8rem; color:var(--st-ink-faible); }
.lg-champ input, .lg-champ textarea, .lg-champ select {
  width:100%; min-height:38px; padding:8px 11px; border-radius:8px; font:inherit;
  color:var(--encre); background:#fff; border:1px solid var(--ligne);
}
.lg-champ textarea { min-height:90px; resize:vertical; line-height:1.5; }
.lg-champ input:focus, .lg-champ textarea:focus, .lg-champ select:focus { outline:none; border-color:var(--marine-600); box-shadow:0 0 0 3px rgba(42,120,219,.22); }
.lg-champ [aria-invalid="true"] { border-color:#b42318; }

/* Liste clé / valeur */
.lg-cles { margin:0; display:flex; flex-direction:column; }
.lg-cles > div { display:flex; justify-content:space-between; gap:12px; padding:7px 4px; border-bottom:1px solid var(--st-filet); }
.lg-cles > div:last-child { border-bottom:0; }
.lg-cles dt { color:var(--st-ink-doux); }
.lg-cles dd { margin:0; font-weight:700; text-align:right; }

/* Journal */
.lg-journal { margin:0; padding:0; list-style:none; display:flex; flex-direction:column; }
.lg-journal li { display:flex; gap:12px; padding:10px 2px; border-bottom:1px solid var(--st-filet); }
.lg-journal li:last-child { border-bottom:0; }
.lg-journal-icone { flex:none; margin-top:2px; color:var(--marine-600); }
.lg-nuit .lg-journal-icone { color:var(--or-300); }
.lg-journal strong { display:block; font-size:.94rem; }
.lg-journal span { font-size:.82rem; color:var(--st-ink-faible); }

@media (prefers-reduced-motion: reduce) {
  .lg-nav a, .lg-bouton { transition:none; }
}
`;

/*
 * @id     ui.legendeKit
 * @do     fournir_kit_legende
 * @role   ui
 * @layer  ui
 * @human  Kit « Légende » marine et or de l’opérateur JDR : scène, barre, titres dorés, panneaux, onglets, pastilles, champs.
 */
export function LegendeStyles() {
  useStyles('operateur-legende', CSS);
  return null;
}

/* -------------------------------------------------------------------------- */

/** La racine : porte les jetons du kit. Avec `image`, l'illustration passe sous un voile marine. */
export function LegendeScene({
  image,
  cadrage = '50% 30%',
  children,
  className,
}: {
  image?: string;
  /** `object-position` de l'illustration. */
  cadrage?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('legende lg-scene', !image && 'lg-scene-nue', className)}>
      <LegendeStyles />
      {image && (
        <>
          <img className="lg-scene-image" src={image} alt="" style={{ objectPosition: cadrage }} />
          <span className="lg-scene-voile" aria-hidden="true" />
        </>
      )}
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** L'emblème : rose des vents et nom en deux étages, le second doré. */
export function LegendeBrand({ haut, bas, href = '/' }: { haut?: string; bas: string; href?: string }) {
  return (
    <a href={href} className="lg-marque" aria-label={[haut, bas].filter(Boolean).join(' ')}>
      <CompassRose taille={44} />
      <span className="lg-marque-mots" aria-hidden="true">
        {haut && <span className="lg-marque-haut">{haut}</span>}
        <span className="lg-marque-bas">{bas}</span>
      </span>
    </a>
  );
}

export interface LienLegende {
  libelle: string;
  href: string;
  icone?: ReactNode;
  actif?: boolean;
}

/**
 * Barre haute : emblème, navigation (qui défile au doigt sur petit écran), zone droite libre.
 * `collante` la garde en haut de l'écran au défilement — à couper quand elle vit dans un cadre.
 */
export function LegendeBar({
  marque,
  liens = [],
  droite,
  libelle = 'Navigation principale',
  collante = true,
  className,
}: {
  marque?: ReactNode;
  liens?: LienLegende[];
  droite?: ReactNode;
  libelle?: string;
  collante?: boolean;
  className?: string;
}) {
  return (
    <header className={cn('legende lg-barre', collante && 'collante', className)}>
      <LegendeStyles />
      {marque}
      {liens.length > 0 && (
        <nav aria-label={libelle} className="lg-nav min-w-0">
          {liens.map((l) => (
            <a key={l.href + l.libelle} href={l.href} aria-current={l.actif ? 'page' : undefined}>
              {l.icone}
              {l.libelle}
            </a>
          ))}
        </nav>
      )}
      {droite && <div className="ml-auto flex shrink-0 items-center gap-2.5">{droite}</div>}
    </header>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Titre de page sur la scène. Mettez en `<em>` le mot à dorer :
 * `<LegendeTitle>Mes <em>personnages</em></LegendeTitle>`.
 */
export function LegendeTitle({
  children,
  sous,
  fil,
  actions,
  niveau = 1,
  className,
}: {
  children: ReactNode;
  sous?: ReactNode;
  /** Fil d'Ariane, au-dessus du titre. */
  fil?: ReactNode;
  actions?: ReactNode;
  niveau?: 1 | 2;
  className?: string;
}) {
  const H = niveau === 1 ? 'h1' : 'h2';
  return (
    <div className={cn('legende flex flex-wrap items-end justify-between gap-4', className)}>
      <LegendeStyles />
      <div className="flex min-w-0 flex-col gap-1.5">
        {fil && <nav aria-label="Fil d’Ariane" className="lg-fil">{fil}</nav>}
        <H className="lg-titre">{children}</H>
        {sous && <p className="lg-sous">{sous}</p>}
        <OrnamentRule className="mt-1" />
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Panneau à bandeau marine. `papier` (clair) pour le contenu à lire, `nuit`
 * pour les encarts posés sur l'illustration.
 */
export function LegendePanel({
  titre,
  icone,
  action,
  variante = 'papier',
  serre,
  children,
  className,
}: {
  titre?: ReactNode;
  icone?: ReactNode;
  /** À droite du bandeau : un lien « Tout voir », un bouton. */
  action?: ReactNode;
  variante?: 'papier' | 'nuit';
  serre?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section
      className={cn('legende lg-panneau', variante === 'nuit' ? 'lg-nuit' : 'lg-papier', className)}
      aria-labelledby={titre ? id : undefined}
    >
      <LegendeStyles />
      {titre && (
        <div className="lg-panneau-tete">
          {icone}
          <h2 id={id}>{titre}</h2>
          {action && <div className="lg-panneau-action">{action}</div>}
        </div>
      )}
      <div className={cn('lg-panneau-corps', serre && 'serre')}>{children}</div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */

export interface OngletLegende {
  cle: string;
  libelle: string;
  icone?: ReactNode;
}

/**
 * Onglets de fiche : la face active est dorée. Motif d'onglets ARIA complet —
 * flèches gauche/droite, Début et Fin, un seul onglet dans l'ordre de
 * tabulation. Le contenu de l'onglet actif est passé en `children`.
 */
export function LegendeTabs({
  onglets,
  valeur,
  onChange,
  libelle,
  children,
  className,
}: {
  onglets: OngletLegende[];
  valeur: string;
  onChange: (cle: string) => void;
  libelle: string;
  children?: ReactNode;
  className?: string;
}) {
  const base = useId();
  const liste = useRef<HTMLDivElement>(null);
  const idx = Math.max(0, onglets.findIndex((o) => o.cle === valeur));

  const clavier = (e: KeyboardEvent) => {
    const n = onglets.length;
    const cible =
      e.key === 'ArrowRight' ? (idx + 1) % n : e.key === 'ArrowLeft' ? (idx - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (cible < 0) return;
    e.preventDefault();
    onChange(onglets[cible]!.cle);
    liste.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[cible]?.focus();
  };

  return (
    // min-width 0 : sans lui, la rangée d'onglets (qui défile) élargit la colonne qui la contient.
    <div className={cn('legende min-w-0', className)}>
      <LegendeStyles />
      <div ref={liste} role="tablist" aria-label={libelle} className="lg-onglets" onKeyDown={clavier}>
        {onglets.map((o, i) => (
          <button
            key={o.cle}
            type="button"
            role="tab"
            id={`${base}-t${i}`}
            aria-selected={i === idx}
            aria-controls={`${base}-p`}
            tabIndex={i === idx ? 0 : -1}
            className="lg-onglet"
            onClick={() => onChange(o.cle)}
          >
            {o.icone}
            {o.libelle}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-p`} aria-labelledby={`${base}-t${idx}`} className="lg-onglets-panneau">
        {children}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export type TonPastille = 'en_cours' | 'en_pause' | 'preparation' | 'terminee' | 'danger' | 'mj' | 'joueur' | 'or' | 'nuit';

/** Pastille : statut de campagne, rôle à la table, étiquette. Le texte dit toujours ce que la couleur montre. */
export function LegendeBadge({ ton = 'nuit', icone, children, className }: { ton?: TonPastille; icone?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn('legende lg-pastille', ton, className)}>
      <LegendeStyles />
      {icone}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/** Bouton de panneau : contour marine, plein, or, discret ou danger. Pour un appel à l'action, prenez `chamfer-button`. */
export function LegendeButton({
  variante = 'contour',
  petit,
  className,
  type = 'button',
  ...props
}: { variante?: 'contour' | 'plein' | 'or' | 'discret' | 'danger'; petit?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <>
      <LegendeStyles />
      <button type={type} {...props} className={cn('lg-bouton', variante !== 'contour' && variante, petit && 'petit', className)} />
    </>
  );
}

/* -------------------------------------------------------------------------- */

/** Champ libellé : le libellé est un vrai `<label>`, l'aide est reliée par `aria-describedby`. */
export function LegendeField({
  libelle,
  aide,
  erreur,
  className,
  ...props
}: { libelle: string; aide?: ReactNode; erreur?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const decrit = [aide && `${id}-a`, erreur && `${id}-e`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('lg-champ', className)}>
      <LegendeStyles />
      <label htmlFor={id} className="lg-champ-libelle">{libelle}</label>
      <input id={id} aria-describedby={decrit} aria-invalid={erreur ? true : undefined} {...props} />
      {aide && <span id={`${id}-a`} className="lg-champ-aide">{aide}</span>}
      {erreur && <span id={`${id}-e`} role="alert" className="text-[.84rem] font-bold text-[var(--st-alerte)]">{erreur}</span>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Liste clé / valeur (identité, initiative, encombrement…), en `<dl>`. */
export function LegendeKeyList({ entrees, className }: { entrees: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn('lg-cles', className)}>
      <LegendeStyles />
      {entrees.map(([k, v], i) => (
        <div key={i}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Journal de campagne : une icône, ce qui s'est passé, quand. */
export function LegendeJournal({ elements, className }: { elements: { icone?: ReactNode; titre: ReactNode; quand: ReactNode }[]; className?: string }) {
  return (
    <ul className={cn('lg-journal', className)}>
      <LegendeStyles />
      {elements.map((e, i) => (
        <li key={i}>
          {e.icone && <span className="lg-journal-icone" aria-hidden="true">{e.icone}</span>}
          <div>
            <strong>{e.titre}</strong>
            <span>{e.quand}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
