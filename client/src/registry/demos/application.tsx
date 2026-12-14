import { useState } from 'react';
import {
  Copy, Database, FileText, GitBranch, Home, Pencil, Server, Settings, Trash2, Users,
} from 'lucide-react';
import { Popover } from '@/registry/components/popover';
import { Sheet } from '@/registry/components/sheet';
import { ContextMenu } from '@/registry/components/context-menu';
import { Sidebar } from '@/registry/components/sidebar';
import { SplitPane } from '@/registry/components/split-pane';
import { ThemeToggle } from '@/registry/components/theme-toggle';
import { AvatarStack } from '@/registry/components/avatar-stack';
import { ActivityFeed } from '@/registry/components/activity-feed';
import { Kbd, useShortcut } from '@/registry/components/kbd';
import { Barre, BoutonDemo, Case, Note, Pile, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */

function DemoPopover() {
  const [bas, setBas] = useState(true);
  return (
    <Pile>
      <Barre><Case libelle="Ancrer vers le bas" actif={bas} onChange={setBas} /></Barre>
      <Surface>
        <div className="flex flex-wrap items-center justify-between gap-4 py-16">
          <Popover
            cote={bas ? 'bas' : 'haut'}
            declencheur={(p) => <BoutonDemo {...p}>Partager</BoutonDemo>}
          >
            <p className="text-[13px] font-medium text-white">Lien du projet</p>
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5">
              <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-white/65">
                https://example.org/p/8f3a
              </code>
              <Copy aria-hidden className="size-3.5 shrink-0 text-white/40" />
            </div>
            <BoutonDemo ton="accent" className="mt-3 w-full">Copier le lien</BoutonDemo>
          </Popover>

          <Popover cote={bas ? 'bas' : 'haut'} aligne="fin" declencheur={(p) => <BoutonDemo {...p}>Aligné à droite</BoutonDemo>}>
            <p className="text-[13px] leading-relaxed text-white/70">
              Ce panneau s’aligne sur le bord droit de son déclencheur.
            </p>
          </Popover>
        </div>
      </Surface>
      <Note>
        Ouvrez le premier panneau, puis appuyez sur Échap : il se ferme <em>et</em> le focus revient sur le bouton.
        Sans ce retour, la tabulation repart du haut de la page — le défaut le plus courant des surcouches maison.
      </Note>
      <Note>
        Faites défiler jusqu’à coller le bouton au bas de la fenêtre et rouvrez : le panneau bascule au-dessus. On
        mesure la place réelle après la pose, parce qu’avant, la hauteur du panneau n’est pas connue.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoSheet() {
  const [ouvert, setOuvert] = useState(false);
  const [cote, setCote] = useState<'droite' | 'gauche'>('droite');
  return (
    <Pile>
      <Barre>
        <Case libelle="Depuis la gauche" actif={cote === 'gauche'} onChange={(v) => setCote(v ? 'gauche' : 'droite')} />
      </Barre>
      <Surface>
        <BoutonDemo ton="accent" onClick={() => setOuvert(true)}>Ouvrir le panneau</BoutonDemo>
      </Surface>

      <Sheet
        ouvert={ouvert}
        onClose={() => setOuvert(false)}
        cote={cote}
        titre="Réglages du projet"
        description="Modifications appliquées immédiatement."
        pied={
          <>
            <BoutonDemo onClick={() => setOuvert(false)}>Annuler</BoutonDemo>
            <BoutonDemo ton="accent" onClick={() => setOuvert(false)}>Enregistrer</BoutonDemo>
          </>
        }
      >
        <p>
          Essayez de faire défiler la page derrière : elle est figée, et elle n’a pas sauté à l’ouverture. La barre de
          défilement disparue est compensée par un remplissage de la même largeur.
        </p>
        <p className="mt-3">
          Rétrécissez la fenêtre sous 640 px : le panneau remonte du bas et gagne une poignée. Cette poignée est un
          vrai bouton — au clavier, tirer n’existe pas.
        </p>
      </Sheet>

      <Note>
        Tabulez une fois ouvert : le focus tourne à l’intérieur et ne s’échappe pas derrière le voile. C’est
        <code className="mx-1 font-mono text-white/60">&lt;dialog&gt;</code> qui l’offre, avec Échap et la mise au
        premier plan.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoContextMenu() {
  const [dernier, setDernier] = useState<string | null>(null);
  return (
    <Pile>
      <Surface>
        <ContextMenu
          entrees={[
            { cle: 'ouvrir', libelle: 'Ouvrir', icone: <FileText className="size-3.5" />, raccourci: '↵', onExecuter: () => setDernier('Ouvrir') },
            { cle: 'renommer', libelle: 'Renommer', icone: <Pencil className="size-3.5" />, raccourci: 'F2', onExecuter: () => setDernier('Renommer') },
            { cle: 'dupliquer', libelle: 'Dupliquer', icone: <Copy className="size-3.5" />, onExecuter: () => setDernier('Dupliquer') },
            { cle: 'archive', libelle: 'Archiver', desactive: true, onExecuter: () => {} },
            { cle: 'suppr', libelle: 'Supprimer', icone: <Trash2 className="size-3.5" />, destructive: true, raccourci: '⌫', onExecuter: () => setDernier('Supprimer') },
          ]}
          className="grid h-40 place-items-center border border-dashed border-white/15 bg-white/[0.02] text-center"
        >
          <p className="px-6 text-[13.5px] text-white/50">
            Clic droit ici — ou tabulez jusqu’à cette zone et appuyez sur la touche Menu, ou Maj + F10.
          </p>
        </ContextMenu>
        {dernier && <p className="mt-3 text-[13px] text-emerald-300">Exécuté : {dernier}</p>}
      </Surface>
      <Note>
        Le clavier n’est pas un rattrapage : le clic droit n’existe ni au doigt ni au clavier, et certaines
        configurations d’accessibilité l’interceptent. Les deux raccourcis système — touche Menu et Maj+F10 — sont
        donc traités au même titre.
      </Note>
      <Note>
        Ouvrez le menu tout près du bord droit de la fenêtre : il se rentre. La correction se fait après la pose,
        puisque la largeur du menu dépend de son contenu.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoSidebar() {
  const [actif, setActif] = useState('projets');
  const entrees = [
    { cle: 'accueil', libelle: 'Accueil', icone: <Home className="size-4" /> },
    { cle: 'projets', libelle: 'Projets', icone: <GitBranch className="size-4" />, compte: 12 },
    { cle: 'hotes', libelle: 'Hôtes', icone: <Server className="size-4" />, compte: 24 },
    { cle: 'bases', libelle: 'Bases de données', icone: <Database className="size-4" /> },
    { cle: 'equipe', libelle: 'Équipe', icone: <Users className="size-4" />, compte: 5 },
    { cle: 'reglages', libelle: 'Réglages', icone: <Settings className="size-4" /> },
  ].map((e) => ({ ...e, actif: e.cle === actif, onClick: () => setActif(e.cle) }));

  return (
    <Pile>
      <Surface sansPadding>
        <div className="flex h-96">
          <Sidebar entrees={entrees} marque="l’opérateur" pied={<ThemeToggle />} />
          <div className="min-w-0 flex-1 p-6">
            <h3 className="text-[15px] font-semibold text-white">{entrees.find((e) => e.actif)?.libelle}</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-white/55">
              Repliez la barre : les libellés disparaissent de l’écran mais restent dans le flux accessible, et
              l’infobulle les rend au survol. Une icône seule n’est pas un nom.
            </p>
          </div>
        </div>
      </Surface>
      <Note>
        L’entrée courante porte <code className="mx-1 font-mono text-white/60">aria-current="page"</code>. Un simple
        fond violet ne dit rien à qui n’y voit pas — ni à qui distingue mal les teintes.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoSplitPane() {
  return (
    <Pile>
      <Surface sansPadding>
        <SplitPane
          className="h-80"
          gauche={
            <div className="p-5">
              <h4 className="text-[13px] font-semibold uppercase tracking-wide text-white/45">Fichiers</h4>
              <ul className="mt-3 space-y-1.5 text-[13px] text-white/65">
                {['nodes.ts', 'render.ts', 'sprites.ts', 'combinatoire.ts'].map((f) => (
                  <li key={f} className="truncate rounded px-2 py-1 hover:bg-white/5">{f}</li>
                ))}
              </ul>
            </div>
          }
          droite={
            <div className="p-5">
              <p className="text-[13.5px] leading-relaxed text-white/60">
                Tirez le séparateur. Puis tabulez jusqu’à lui et servez-vous des flèches — Maj pour aller par pas de
                dix, Origine et Fin aux extrêmes, Entrée pour revenir au partage initial.
              </p>
            </div>
          }
        />
      </Surface>
      <Note>
        Tirez vite et sortez de la fenêtre sans relâcher : le suivi continue. C’est
        <code className="mx-1 font-mono text-white/60">setPointerCapture</code> — sans lui, un pixel hors de la
        poignée interrompt le glissement.
      </Note>
      <Note>
        Le séparateur est un <code className="mx-1 font-mono text-white/60">role="separator"</code> avec sa valeur :
        c’est ce qui le rend manœuvrable au clavier. Un div à gestionnaires de souris est invisible et inutilisable
        sans souris.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoThemeToggle() {
  return (
    <Pile>
      <Surface>
        <div className="flex flex-wrap items-center gap-6">
          <ThemeToggle />
          <p className="text-[13px] text-white/50">
            Trois états. « Système » suit le réglage du téléphone, qui bascule tout seul le soir.
          </p>
        </div>
      </Surface>
      <Note>
        Le composant ne peut pas résoudre seul le clignotement au chargement : quand React s’exécute, la page est déjà
        peinte. Le module exporte donc <code className="mx-1 font-mono text-white/60">scriptTheme</code>, à coller dans
        le <code className="mx-1 font-mono text-white/60">&lt;head&gt;</code> — il pose l’attribut pendant l’analyse du
        document, donc avant la première peinture.
      </Note>
      <Note>
        C’est un groupe de radios, pas trois boutons : les flèches le parcourent et le lecteur d’écran annonce
        « 2 sur 3 ». Le choix est retenu, et le mode « système » écoute les changements en direct.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

const EQUIPE = [
  { nom: 'Ana Reyes' }, { nom: 'Bruno Katz' }, { nom: 'Chloé Nguyen' },
  { nom: 'Diego Ferrer' }, { nom: 'Elsa Moro' }, { nom: 'Farid Ben Ali' }, { nom: 'Gabrielle Ohl' },
];

function DemoAvatarStack() {
  const [n, setN] = useState(7);
  return (
    <Pile>
      <Barre>
        <label className="text-[13px] text-white/70">
          <span className="mb-1.5 block text-[11.5px] uppercase tracking-wide text-white/40">Personnes</span>
          <input type="range" min={0} max={7} value={n} onChange={(e) => setN(Number(e.target.value))}
            className="h-1.5 w-40 cursor-pointer appearance-none rounded-full bg-white/15 accent-violet-400" />
        </label>
      </Barre>
      <Surface>
        <div className="flex flex-col gap-6">
          <AvatarStack personnes={EQUIPE.slice(0, n)} taille={40} />
          <AvatarStack personnes={EQUIPE.slice(0, n)} max={3} taille={28} />
        </div>
      </Surface>
      <Note>
        Le compteur « +N » passe <em>au-dessus</em> des avatars, pas dessous. L’ordre de superposition est inversé :
        sans cela le compteur se retrouve à moitié caché, exactement là où l’œil le cherche.
      </Note>
      <Note>
        Le groupe est annoncé une seule fois, avec les noms — « Ana Reyes, Bruno Katz, Chloé Nguyen et 4 autres ».
        Sept pastilles annoncées une par une noient l’information qu’elles portent.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoActivityFeed() {
  const t = (min: number) => new Date(Date.now() - min * 60000);
  return (
    <Pile>
      <Surface>
        <ActivityFeed
          evenements={[
            { cle: '1', acteur: 'Ana', action: 'a déployé en production', ton: 'succes', date: t(4), detail: 'atlas · master · 2,4 s' },
            { cle: '2', acteur: 'Bruno', action: 'a ouvert une revue', date: t(52), icone: <GitBranch className="size-3.5" /> },
            { cle: '3', acteur: 'Superviseur', action: 'a signalé un disque à 93 %', ton: 'alerte', date: t(190) },
            { cle: '4', acteur: 'Chloé', action: 'a créé le projet', date: t(60 * 30) },
          ]}
        />
      </Surface>
      <Note>
        Le trait vertical s’arrête à l’avant-dernière entrée. Un trait qui continue sous la dernière pastille suggère
        une suite qui n’existe pas — l’œil le relève sans savoir pourquoi.
      </Note>
      <Note>
        Survolez une date : l’infobulle donne l’horodatage complet. « il y a 3 h » est confortable à lire et
        inexploitable par une machine ; l’attribut <code className="mx-1 font-mono text-white/60">datetime</code> porte
        la valeur exacte.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoKbd() {
  const [tir, setTir] = useState(0);
  useShortcut('mod+k', () => setTir((n) => n + 1));
  return (
    <Pile>
      <Surface>
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[13px] text-white/60">
            <span>Palette : <Kbd touches="mod+k" /></span>
            <span>Rechercher : <Kbd touches="mod+shift+f" /></span>
            <span>Fermer : <Kbd touches="escape" /></span>
            <span>Valider : <Kbd touches="mod+enter" /></span>
          </div>
          <p className="text-[13px] text-white/45">
            Essayez le raccourci : déclenché <span className="font-mono text-white/75">{tir}</span> fois.
          </p>
          <label className="max-w-sm text-[13px] text-white/60">
            <span className="mb-1.5 block">Tapez « k » ici — le raccourci ne se déclenche pas :</span>
            <input placeholder="champ de saisie" className="w-full rounded-lg border border-white/12 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/25 focus:outline-none" />
          </label>
        </div>
      </Surface>
      <Note>
        Le même littéral — <code className="mx-1 font-mono text-white/60">mod+k</code> — sert à l’affichage et à
        l’écoute. C’est ce qui évite la dérive classique : l’aide qui annonce Ctrl+K pendant que le code écoute Ctrl+J.
      </Note>
      <Note>
        Sur Mac les touches s’affichent en symboles, ailleurs en toutes lettres. Et l’écoute ignore les champs de
        saisie quand le raccourci n’a pas de modificateur — sans quoi un raccourci d’une lettre rend un formulaire
        inutilisable.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoApplication
 * @do     demontrer_theme_application
 * @role   ui
 * @layer  ui
 * @human  Démos « application » : composition complète d'un écran applicatif thémé (scriptTheme à coller).
 */
export const DEMOS_APPLICATION: Record<string, Demo> = {
  popover: d({
    propos: 'Deux panneaux ancrés — Échap ferme et rend le focus, et le repli se déclenche près du bord.',
    Rendu: DemoPopover,
    code: `<Popover declencheur={(p) => <button {...p}>Partager</button>}>
  <p>Lien du projet</p>
  <button>Copier le lien</button>
</Popover>`,
  }),
  sheet: d({
    propos: 'Latéral sur grand écran, remontant sous 640 px — le fond ne défile pas et n’a pas sauté.',
    Rendu: DemoSheet,
    code: `<Sheet
  ouvert={ouvert} onClose={() => setOuvert(false)}
  titre="Réglages du projet"
  pied={<button onClick={enregistrer}>Enregistrer</button>}
>
  Le contenu du panneau.
</Sheet>`,
  }),
  'context-menu': d({
    propos: 'Clic droit, touche Menu ou Maj+F10 — les trois chemins mènent au même endroit.',
    Rendu: DemoContextMenu,
    code: `<ContextMenu entrees={[
  { cle: 'renommer', libelle: 'Renommer', raccourci: 'F2', onExecuter: renommer },
  { cle: 'suppr', libelle: 'Supprimer', destructive: true, onExecuter: supprimer },
]}>
  <div>Zone cliquable</div>
</ContextMenu>`,
  }),
  sidebar: d({
    propos: 'Repliez-la : les libellés quittent l’écran mais pas le flux accessible.',
    Rendu: DemoSidebar,
    code: `<Sidebar
  marque="l’opérateur"
  pied={<ThemeToggle />}
  entrees={[
    { cle: 'projets', libelle: 'Projets', icone: <GitBranch />, compte: 12, actif: true },
    { cle: 'hotes', libelle: 'Hôtes', icone: <Server />, compte: 24 },
  ]}
/>`,
  }),
  'split-pane': d({
    propos: 'Tirez, ou tabulez jusqu’au séparateur et servez-vous des flèches.',
    Rendu: DemoSplitPane,
    code: `<SplitPane
  defaut={40} min={20} max={80}
  gauche={<Arborescence />}
  droite={<Editeur />}
/>`,
  }),
  'theme-toggle': d({
    propos: 'Trois états, dont « système » — et le script anti-clignotement qui va avec.',
    Rendu: DemoThemeToggle,
    code: `import { ThemeToggle, scriptTheme } from '@/components/ui/theme-toggle';

// Dans le <head>, AVANT tout rendu :
<script dangerouslySetInnerHTML={{ __html: scriptTheme }} />

<ThemeToggle />`,
  }),
  'avatar-stack': d({
    propos: 'De zéro à sept personnes : le compteur reste au-dessus et l’annonce reste unique.',
    Rendu: DemoAvatarStack,
    code: `<AvatarStack
  personnes={[{ nom: 'Ana Reyes' }, { nom: 'Bruno Katz' }]}
  max={4} taille={40}
/>`,
  }),
  'activity-feed': d({
    propos: 'Quatre événements, quatre tons — et le trait qui s’arrête au bon endroit.',
    Rendu: DemoActivityFeed,
    code: `<ActivityFeed evenements={[
  { cle: '1', acteur: 'Ana', action: 'a déployé en production',
    ton: 'succes', date: new Date(), detail: 'atlas · master · 2,4 s' },
]} />`,
  }),
  kbd: d({
    propos: 'Appuyez sur le raccourci — puis essayez depuis le champ de saisie.',
    Rendu: DemoKbd,
    code: `// Le meme litteral pour l'affichage et l'ecoute.
useShortcut('mod+k', () => setOuvert(true));

Palette : <Kbd touches="mod+k" />`,
  }),
};
