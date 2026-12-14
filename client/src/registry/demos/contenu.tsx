import { useMemo, useState } from 'react';
import { Inbox, SearchX } from 'lucide-react';
import { RotatingWords } from '@/registry/components/rotating-words';
import { Counter } from '@/registry/components/counter';
import { Timeline } from '@/registry/components/timeline';
import { Avatar } from '@/registry/components/avatar';
import { StatusConsole } from '@/registry/components/status-console';
import { CodeBlock } from '@/registry/components/code-block';
import { DataTable, type Colonne } from '@/registry/components/data-table';
import { Skeleton, SkeletonGroup } from '@/registry/components/skeleton';
import { EmptyState } from '@/registry/components/empty-state';
import { Progress } from '@/registry/components/progress';
import { Barre, BoutonDemo, Case, Curseur, Note, Pile, Segmente, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */
/* rotating-words                                                              */
/* -------------------------------------------------------------------------- */

const JEUX = {
  metier: ['à coller', 'sans quota', 'sans compte'],
  long: ['qu’on installe en une commande', 'qu’on relit sans grimacer', 'qu’on possède vraiment'],
  court: ['vite', 'net', 'à vous'],
} as const;

function DemoRotating() {
  const [jeu, setJeu] = useState<keyof typeof JEUX>('metier');
  const [intervalle, setIntervalle] = useState(2200);

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Jeu de mots"
          valeur={jeu}
          onChange={setJeu}
          options={[{ valeur: 'metier', texte: 'court' }, { valeur: 'court', texte: 'très court' }, { valeur: 'long' }] as const}
        />
        <Curseur libelle="Intervalle" valeur={intervalle} min={800} max={5000} pas={200} suffixe="ms" onChange={setIntervalle} />
      </Barre>
      <Surface>
        <p className="text-[clamp(1.4rem,4vw,2.2rem)] font-extrabold leading-tight tracking-tight">
          Des composants <RotatingWords key={jeu + intervalle} mots={[...JEUX[jeu]]} intervalle={intervalle} />
        </p>
      </Surface>
      <Note>
        Choisissez le jeu de mots long : la ligne ne saute pas. Les mots sont empilés dans la même case de grille, la
        largeur est donc celle du plus long, décidée une fois pour toutes. Un rendu conditionnel ferait tressauter le
        titre à chaque changement.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* counter                                                                     */
/* -------------------------------------------------------------------------- */

function DemoCounter() {
  const [tour, setTour] = useState(0);
  const [duree, setDuree] = useState(1400);

  return (
    <Pile>
      <Barre>
        <Curseur libelle="Durée" valeur={duree} min={200} max={4000} pas={100} suffixe="ms" onChange={setDuree} />
        <BoutonDemo onClick={() => setTour((t) => t + 1)}>Rejouer</BoutonDemo>
      </Barre>
      <Surface>
        <div className="grid gap-6 sm:grid-cols-3" key={tour}>
          {[
            { v: 128, suffixe: ' Go', quoi: 'Mémoire' },
            { v: 99.98, suffixe: ' %', quoi: 'Disponibilité' },
            { v: 24500, prefixe: '', suffixe: ' €', quoi: 'Économisé' },
          ].map((c) => (
            <div key={c.quoi}>
              <p className="font-mono text-[clamp(1.6rem,5vw,2.4rem)] font-bold tabular-nums text-white">
                <Counter valeur={c.v} duree={duree} prefixe={c.prefixe} suffixe={c.suffixe} />
              </p>
              <p className="mt-1 text-[12.5px] uppercase tracking-wide text-white/40">{c.quoi}</p>
            </div>
          ))}
        </div>
      </Surface>
      <Note>
        Le compte ne part qu’une fois le nombre à l’écran — un observateur d’intersection s’en charge. Un chiffre qui
        a fini de s’animer avant qu’on arrive dessus n’anime rien du tout.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* timeline                                                                    */
/* -------------------------------------------------------------------------- */

function DemoTimeline() {
  return (
    <Pile>
      <Surface>
        <Timeline
          etapes={[
            { date: '2026', titre: 'l’opérateur UI', description: 'Registre compatible shadcn, auto-hébergé.', actuel: true },
            { date: '2024 — 2025', titre: 'Plateforme interne', description: 'Vingt applications sous PM2, un tunnel par service.' },
            { date: '2023', titre: 'Bascule vers Tailwind', description: 'Feuilles de style maison retirées, cascade mise en couches.' },
            { date: '2021', titre: 'Premiers déploiements', description: 'Debian, Proxmox, sauvegardes vérifiées.' },
          ]}
        />
      </Surface>
      <Note>
        L’étape marquée « actuelle » est la seule pleine ; les autres sont creuses. La distinction ne repose pas
        que sur la couleur — un cercle plein et un cercle vide restent distincts en niveaux de gris.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* avatar                                                                      */
/* -------------------------------------------------------------------------- */

const GENS = ['Van Jean', 'Alice Moreau', 'Bernard', 'Zoé Nguyen-Tran', 'Théo K.'];

function DemoAvatar() {
  const [taille, setTaille] = useState(40);
  const [image, setImage] = useState(false);

  return (
    <Pile>
      <Barre>
        <Curseur libelle="Taille" valeur={taille} min={20} max={96} pas={4} suffixe="px" onChange={setTaille} />
        <Case libelle="Photo (URL cassée exprès)" actif={image} onChange={setImage} />
      </Barre>
      <Surface>
        <div className="flex flex-wrap items-center gap-4">
          {GENS.map((n) => (
            <div key={n} className="flex flex-col items-center gap-2">
              <Avatar nom={n} taille={taille} src={image ? '/photo-inexistante.jpg' : undefined} />
              <span className="text-[11.5px] text-white/40">{n}</span>
            </div>
          ))}
        </div>
      </Surface>
      <Note>
        Cochez la case : l’image pointe dans le vide et l’avatar retombe sur les initiales au lieu d’afficher une
        icône d’image brisée. La couleur de fond dérive du nom, elle est donc stable d’une session à l’autre.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* status-console                                                              */
/* -------------------------------------------------------------------------- */

const SERVICES = [
  { nom: 'ui.example.org', couleur: '#8b5cf6', meta: 'registre', etat: 'en ligne' },
  { nom: 'loto.operateur-home.org', couleur: '#06b6d4', meta: 'statistiques', etat: 'en ligne' },
  { nom: 'projet-a.example.org', couleur: '#10b981', meta: 'CMS', etat: 'en ligne' },
  { nom: 'admin', couleur: '#f59e0b', meta: 'interne', etat: 'restreint' },
];

function DemoConsole() {
  const [chargement, setChargement] = useState(false);
  const [deplie, setDeplie] = useState(false);

  return (
    <Pile>
      <Barre>
        <Case libelle="État de chargement" actif={chargement} onChange={setChargement} />
      </Barre>
      <Surface sansPadding>
        <StatusConsole
          titre="services"
          chargement={chargement}
          lignes={deplie ? SERVICES : SERVICES.slice(0, 2)}
          reste={deplie ? 0 : SERVICES.length - 2}
          onReste={() => setDeplie(true)}
        />
      </Surface>
      <Note>
        Le « + 2 autres » est un vrai bouton, pas une ligne de texte cliquable : il répond à Entrée et à la barre
        d’espace, et il annonce ce qu’il fait. {deplie && <BoutonDemo onClick={() => setDeplie(false)}>Replier</BoutonDemo>}
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* code-block                                                                  */
/* -------------------------------------------------------------------------- */

const EXTRAIT = `export function veinFor(niveau: number, tuiles: number): Vein {
  for (const regle of VEIN_RULES) {
    if (niveau >= regle.niveau && tuiles >= regle.tuiles) return regle.vein;
  }
  return 'rock';
}`;

function DemoCodeBlock() {
  const [lignes, setLignes] = useState(true);
  const [entete, setEntete] = useState(true);

  return (
    <Pile>
      <Barre>
        <Case libelle="Numéros de ligne" actif={lignes} onChange={setLignes} />
        <Case libelle="En-tête (fichier + langue)" actif={entete} onChange={setEntete} />
      </Barre>
      <CodeBlock
        code={EXTRAIT}
        lignes={lignes}
        fichier={entete ? 'packages/shared/src/nodes.ts' : undefined}
        langue={entete ? 'ts' : undefined}
      />
      <Note>
        Le contenu passe par <code className="mx-1 font-mono text-white/60">&lt;pre&gt;&lt;code&gt;</code> et jamais par
        du HTML injecté. Beaucoup de blocs « colorés » font l’inverse et deviennent une faille dès qu’on y affiche du
        code venu d’ailleurs. Sélectionnez le texte : les numéros ne sont pas copiés avec.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* data-table                                                                  */
/* -------------------------------------------------------------------------- */

// Un alias plutôt qu'une interface : seuls les alias reçoivent la signature
// d'index implicite que `DataTable<T extends Record<string, unknown>>` réclame.
type Serveur = {
  nom: string;
  role: string;
  charge: number;
  disque: number;
  region: string;
};

const PARC: Serveur[] = [
  { nom: 'atlas', role: 'hyperviseur', charge: 62, disque: 41, region: 'Paris' },
  { nom: 'chihiro', role: 'base de données', charge: 88, disque: 77, region: 'Paris' },
  { nom: 'totoro', role: 'web', charge: 23, disque: 18, region: 'Francfort' },
  { nom: 'ponyo', role: 'sauvegarde', charge: 12, disque: 93, region: 'Amsterdam' },
  { nom: 'calcifer', role: 'cache', charge: 47, disque: 9, region: 'Paris' },
];

function Jauge({ valeur }: { valeur: number }) {
  const ton = valeur > 85 ? 'bg-red-400' : valeur > 60 ? 'bg-amber-400' : 'bg-emerald-400';
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10">
        <span className={`block h-full ${ton}`} style={{ width: `${valeur}%` }} />
      </span>
      <span className="tabular-nums text-white/70">{valeur} %</span>
    </span>
  );
}

function DemoDataTable() {
  const [filtre, setFiltre] = useState('');
  const lignes = useMemo(
    () => PARC.filter((s) => (s.nom + s.role + s.region).toLowerCase().includes(filtre.toLowerCase())),
    [filtre],
  );

  const colonnes: Colonne<Serveur>[] = [
    { cle: 'nom', entete: 'Hôte', cellule: (l) => <span className="font-mono text-white">{l.nom}</span>, tri: (l) => l.nom },
    { cle: 'role', entete: 'Rôle', tri: (l) => l.role },
    { cle: 'region', entete: 'Région', tri: (l) => l.region, secondaire: true },
    { cle: 'charge', entete: 'Charge', nombre: true, tri: (l) => l.charge, cellule: (l) => <Jauge valeur={l.charge} /> },
    { cle: 'disque', entete: 'Disque', nombre: true, tri: (l) => l.disque, cellule: (l) => <Jauge valeur={l.disque} /> },
  ];

  return (
    <Pile>
      <Barre>
        <label className="min-w-0">
          <span className="mb-1.5 block text-[11.5px] uppercase tracking-wide text-white/40">Filtrer</span>
          <input
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
            placeholder="chihiro, cache, Paris…"
            className="w-56 rounded-lg border border-white/12 bg-black/30 px-3 py-1.5 text-[13px] text-white placeholder:text-white/25 focus:border-violet-400/50 focus:outline-none"
          />
        </label>
      </Barre>
      <DataTable
        colonnes={colonnes}
        lignes={lignes}
        cleLigne={(l) => l.nom}
        vide={<span>Aucun hôte ne correspond à « {filtre} ».</span>}
      />
      <Note>
        Cliquez une en-tête pour trier, deux fois pour inverser. « Région » est marquée secondaire : elle disparaît
        sous 768 px plutôt que de forcer un défilement horizontal. Tapez n’importe quoi dans le filtre pour voir
        l’état vide.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* skeleton                                                                    */
/* -------------------------------------------------------------------------- */

function DemoSkeleton() {
  const [charge, setCharge] = useState(true);

  return (
    <Pile>
      <Barre>
        <Case libelle="En chargement" actif={charge} onChange={setCharge} />
      </Barre>
      <Surface>
        {charge ? (
          <SkeletonGroup libelle="Chargement de la fiche">
            <div className="flex items-center gap-3">
              <Skeleton className="size-11 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <div className="mt-5 space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-8/12" />
            </div>
          </SkeletonGroup>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-full bg-violet-500/25 font-semibold text-violet-100">VJ</div>
              <div>
                <p className="text-[14px] font-medium text-white">Van Jean</p>
                <p className="text-[12.5px] text-white/45">Administration système</p>
              </div>
            </div>
            <p className="mt-5 text-[13.5px] leading-relaxed text-white/60">
              Le squelette a exactement la forme de ce paragraphe. C’est la seule chose qui compte : si les blocs ne
              correspondent pas au contenu réel, la page saute au moment de l’échange et l’attente paraît plus longue,
              pas moins.
            </p>
          </>
        )}
      </Surface>
      <Note>
        Le groupe porte <code className="mx-1 font-mono text-white/60">aria-busy</code> et un libellé : sans cela, un
        lecteur d’écran annonce le vide. Les barres elles-mêmes sont masquées — elles ne veulent rien dire à voix
        haute.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* empty-state                                                                 */
/* -------------------------------------------------------------------------- */

function DemoEmptyState() {
  const [cas, setCas] = useState<'vide' | 'recherche'>('vide');

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Situation"
          valeur={cas}
          onChange={setCas}
          options={[{ valeur: 'vide', texte: 'rien encore' }, { valeur: 'recherche', texte: 'recherche sans résultat' }] as const}
        />
      </Barre>
      <Surface>
        {cas === 'vide' ? (
          <EmptyState
            icone={<Inbox className="size-6" />}
            titre="Aucun projet pour l’instant"
            raison="Les projets que vous créez apparaîtront ici, du plus récent au plus ancien."
            action={<BoutonDemo ton="accent">Créer un projet</BoutonDemo>}
          />
        ) : (
          <EmptyState
            icone={<SearchX className="size-6" />}
            titre="Rien pour « proxmoxx »"
            raison="Vérifiez l’orthographe, ou cherchez sur un mot plus court."
            action={<BoutonDemo>Effacer la recherche</BoutonDemo>}
          />
        )}
      </Surface>
      <Note>
        Deux vides très différents. « Rien encore » appelle une création ; « aucun résultat » appelle une correction.
        Le même écran pour les deux laisse l’utilisateur sans issue dans un cas sur deux.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* progress                                                                    */
/* -------------------------------------------------------------------------- */

function DemoProgress() {
  const [valeur, setValeur] = useState(38);
  const [connu, setConnu] = useState(true);

  return (
    <Pile>
      <Barre>
        <Case libelle="Avancement connu" actif={connu} onChange={setConnu} />
        <Curseur libelle="Valeur" valeur={valeur} min={0} max={100} onChange={setValeur} />
      </Barre>
      <Surface>
        <div className="space-y-6">
          <Progress libelle="Copie des fichiers" valeur={connu ? valeur : undefined} />
          <Progress libelle="Quota de stockage" valeur={74} max={100} />
        </div>
      </Surface>
      <Note>
        Décochez la case : la barre passe en indéterminé et <code className="mx-1 font-mono text-white/60">aria-valuenow</code>
        <em>disparaît</em> au lieu de valoir 0. C’est la différence entre « je ne sais pas » et « rien n’a avancé » —
        un lecteur d’écran les annonce différemment.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoContenu
 * @do     demontrer_contenu
 * @role   ui
 * @layer  ui
 * @human  Démos « contenu » : composants d'affichage de contenu (code, texte, accordéons…) en situation.
 */
export const DEMOS_CONTENU: Record<string, Demo> = {
  'rotating-words': d({
    propos: 'Trois jeux de mots et l’intervalle réglable : la ligne ne bouge jamais, même avec des mots longs.',
    Rendu: DemoRotating,
    code: `<h1>
  Des composants <RotatingWords mots={['à coller', 'sans quota', 'sans compte']} intervalle={2200} />
</h1>`,
  }),

  counter: d({
    propos: 'Trois compteurs relançables, avec la durée au curseur.',
    Rendu: DemoCounter,
    code: `<Counter valeur={24500} suffixe=" €" duree={1400} />`,
  }),

  timeline: d({
    propos: 'Une frise complète, avec l’étape courante mise en avant.',
    Rendu: DemoTimeline,
    code: `<Timeline etapes={[
  { date: '2026', titre: 'l’opérateur UI', description: 'Registre auto-hébergé.', actuel: true },
  { date: '2023', titre: 'Bascule vers Tailwind' },
]} />`,
  }),

  avatar: d({
    propos: 'Cinq noms, toutes les tailles, et le repli quand la photo ne charge pas.',
    Rendu: DemoAvatar,
    code: `<Avatar nom="Van Jean" taille={40} />
<Avatar nom="Van Jean" src="/photo.jpg" taille={40} /> // retombe sur « VJ » si l'image casse`,
  }),

  'status-console': d({
    propos: 'Le repli « + N autres », et l’état de chargement.',
    Rendu: DemoConsole,
    code: `<StatusConsole
  titre="services"
  lignes={[{ nom: 'ui.example.org', couleur: '#8b5cf6', meta: 'registre', etat: 'en ligne' }]}
  reste={2}
  onReste={() => setDeplie(true)}
/>`,
  }),

  'code-block': d({
    propos: 'Numéros de ligne et en-tête en option — et la sélection reste copiable telle quelle.',
    Rendu: DemoCodeBlock,
    code: `<CodeBlock code={source} langue="ts" fichier="src/nodes.ts" lignes />`,
  }),

  'data-table': d({
    propos: 'Tri sur toutes les colonnes, cellules composées, colonne secondaire et état vide atteignable.',
    Rendu: DemoDataTable,
    code: `const colonnes: Colonne<Serveur>[] = [
  { cle: 'nom', entete: 'Hôte', tri: (l) => l.nom },
  { cle: 'region', entete: 'Région', tri: (l) => l.region, secondaire: true },
  { cle: 'charge', entete: 'Charge', nombre: true, tri: (l) => l.charge,
    cellule: (l) => <Jauge valeur={l.charge} /> },
];

<DataTable colonnes={colonnes} lignes={lignes} cleLigne={(l) => l.nom} vide={<span>Aucun hôte.</span>} />`,
  }),

  skeleton: d({
    propos: 'La bascule squelette → contenu réel, pour vérifier que rien ne saute.',
    Rendu: DemoSkeleton,
    code: `{charge ? (
  <SkeletonGroup libelle="Chargement de la fiche">
    <Skeleton className="size-11 rounded-full" />
    <Skeleton className="h-3 w-full" />
  </SkeletonGroup>
) : <Fiche {...donnees} />}`,
  }),

  'empty-state': d({
    propos: 'Les deux vides qu’on confond tout le temps : « rien encore » et « aucun résultat ».',
    Rendu: DemoEmptyState,
    code: `<EmptyState
  icone={<Inbox className="size-6" />}
  titre="Aucun projet pour l'instant"
  raison="Les projets que vous créez apparaîtront ici."
  action={<button>Créer un projet</button>}
/>`,
  }),

  progress: d({
    propos: 'Déterminé et indéterminé côte à côte — la différence se joue sur un attribut ARIA.',
    Rendu: DemoProgress,
    code: `<Progress libelle="Copie des fichiers" valeur={38} />

// Avancement inconnu : on omet la valeur, on ne met pas 0.
<Progress libelle="Copie des fichiers" />`,
  }),
};
