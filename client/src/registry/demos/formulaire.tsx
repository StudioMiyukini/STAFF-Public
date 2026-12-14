import { useState } from 'react';
import { Select } from '@/registry/components/select';
import { Combobox } from '@/registry/components/combobox';
import { DatePicker } from '@/registry/components/date-picker';
import { Slider } from '@/registry/components/slider';
import { TagInput } from '@/registry/components/tag-input';
import { FileDrop } from '@/registry/components/file-drop';
import { InlineEdit } from '@/registry/components/inline-edit';
import { SegmentedControl } from '@/registry/components/segmented-control';
import { Barre, Case, Note, Pile, Surface, d, type Demo } from './atelier';

const HOTES = [
  { valeur: 'atlas', libelle: 'atlas', detail: 'hyperviseur', alias: ['prod', 'principal'] },
  { valeur: 'chihiro', libelle: 'chihiro', detail: 'base de données', alias: ['sql', 'psql', 'bdd'] },
  { valeur: 'totoro', libelle: 'totoro', detail: 'web', alias: ['front', 'nginx'] },
  { valeur: 'ponyo', libelle: 'ponyo', detail: 'sauvegarde', alias: ['backup', 'archives'] },
  { valeur: 'calcifer', libelle: 'calcifer', detail: 'cache', alias: ['redis'] },
  { valeur: 'eclair', libelle: 'éclair', detail: 'calcul', alias: ['gpu'] },
];

function DemoSelect() {
  const [v, setV] = useState('paris');
  const [erreur, setErreur] = useState(false);
  return (
    <Pile>
      <Barre><Case libelle="Afficher une erreur" actif={erreur} onChange={setErreur} /></Barre>
      <Surface>
        <div className="grid max-w-sm gap-5">
          <Select
            label="Région de déploiement"
            value={v}
            onChange={(e) => setV(e.target.value)}
            aide="Le stockage reste dans la région choisie."
            erreur={erreur ? 'Cette région est saturée.' : undefined}
            options={[
              { valeur: 'paris', libelle: 'Paris', groupe: 'Europe' },
              { valeur: 'francfort', libelle: 'Francfort', groupe: 'Europe' },
              { valeur: 'amsterdam', libelle: 'Amsterdam', groupe: 'Europe' },
              { valeur: 'virginie', libelle: 'Virginie', groupe: 'Amérique' },
              { valeur: 'oregon', libelle: 'Oregon', groupe: 'Amérique', desactive: true },
            ]}
          />
          <p className="text-[13px] text-white/45">Choisi : <span className="font-mono text-white/75">{v}</span></p>
        </div>
      </Surface>
      <Note>
        Ouvrez-la sur téléphone : c’est la roue du système, celle que tout le monde sait manœuvrer. Tapez « f »
        clavier ouvert : la sélection saute à Francfort. Ces deux comportements sont gratuits avec le natif et
        représentent l’essentiel du travail d’une version maison.
      </Note>
    </Pile>
  );
}

function DemoCombobox() {
  const [v, setV] = useState('chihiro');
  return (
    <Pile>
      <Surface>
        <div className="grid max-w-sm gap-4">
          <Combobox label="Hôte cible" options={HOTES} valeur={v} onChange={setV} />
          <p className="text-[13px] text-white/45">Choisi : <span className="font-mono text-white/75">{v}</span></p>
        </div>
      </Surface>
      <Note>
        Tapez « psql » ou « backup » : ce sont des alias, aucun n’apparaît à l’écran. Puis tapez « eclair » sans
        accent — « éclair » sort quand même. On cherche sur une copie normalisée et on affiche l’original.
      </Note>
      <Note>
        Naviguez aux flèches <em>tout en tapant</em> : le curseur ne quitte jamais le champ. C’est le cœur du motif —
        `aria-activedescendant` désigne l’option courante sans déplacer le focus, ce qu’une version qui focalise la
        liste rend impossible.
      </Note>
    </Pile>
  );
}

function DemoDatePicker() {
  const [d1, setD1] = useState<Date>();
  return (
    <Pile>
      <Surface>
        <div className="flex flex-wrap items-start gap-6">
          <DatePicker valeur={d1} onChange={setD1} />
          <p className="text-[13px] text-white/55">
            {d1 ? d1.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Aucune date choisie.'}
          </p>
        </div>
      </Surface>
      <Note>
        Tabulez jusqu’à la grille : <strong className="text-white/80">une seule</strong> tabulation y entre. Les flèches
        déplacent ensuite la sélection et franchissent les bords du mois ; Page haut et Page bas sautent de quatre
        semaines. Une grille où l’on tabule case par case demande trente tabulations pour traverser un mois.
      </Note>
    </Pile>
  );
}

function DemoSlider() {
  const [prix, setPrix] = useState(45);
  const [ram, setRam] = useState(8);
  return (
    <Pile>
      <Surface>
        <div className="grid max-w-md gap-7">
          <Slider label="Budget mensuel" valeur={prix} min={0} max={200} pas={5} onChange={setPrix}
            format={(v) => v.toLocaleString('fr-FR')} suffixe=" €" reperes={[0, 50, 100, 150, 200]} />
          <Slider label="Mémoire" valeur={ram} min={1} max={64} onChange={setRam} suffixe=" Go" />
          <Slider label="Réplicas (verrouillé)" valeur={3} min={1} max={9} onChange={() => {}} disabled />
        </div>
      </Surface>
      <Note>
        Focalisez le curseur et servez-vous des flèches, d’Origine, de Fin, de Page haut et Page bas : tout marche,
        et rien n’a été codé pour. C’est l’argument de l’élément natif — l’habillage seul a demandé du travail, parce
        que les pseudo-éléments de piste et de pointeur diffèrent d’un moteur à l’autre.
      </Note>
    </Pile>
  );
}

function DemoTagInput() {
  const [tags, setTags] = useState(['production', 'urgent']);
  return (
    <Pile>
      <Surface>
        <div className="grid max-w-md gap-4">
          <TagInput label="Étiquettes" valeurs={tags} onChange={setTags} max={8}
            aide="Entrée, virgule ou point-virgule pour valider." />
          <p className="text-[13px] text-white/45">{tags.length} étiquette{tags.length > 1 ? 's' : ''}.</p>
        </div>
      </Surface>
      <Note>
        Trois gestes à essayer. Videz le champ et appuyez sur retour arrière : la dernière étiquette part. Collez
        « rouge, vert, bleu » d’un coup : trois étiquettes, pas une. Et tabulez jusqu’à une croix — elle annonce
        « Retirer production », pas « Retirer ».
      </Note>
    </Pile>
  );
}

function DemoFileDrop() {
  const [f, setF] = useState<File[]>([]);
  return (
    <Pile>
      <Surface>
        <FileDrop label="Pièces jointes" fichiers={f} onChange={setF} tailleMax={2 * 1024 * 1024}
          aide="Jusqu’à 2 Mo par fichier." className="max-w-lg" />
      </Surface>
      <Note>
        Glissez un fichier et promenez le pointeur au-dessus du texte intérieur : la zone ne clignote pas.
        <code className="mx-1 font-mono text-white/60">dragleave</code> se déclenche pourtant à chaque enfant survolé —
        c’est le compteur d’entrées et de sorties qui absorbe le faux départ.
      </Note>
      <Note>
        Tabulez : « parcourez » est un vrai <code className="mx-1 font-mono text-white/60">input file</code>. Le
        glisser-déposer est un raccourci pour la souris, jamais l’unique chemin — au clavier et au doigt il n’existe
        pas.
      </Note>
    </Pile>
  );
}

function DemoInlineEdit() {
  const [titre, setTitre] = useState('Migration du parc — phase 2');
  const [note, setNote] = useState('Prévoir une fenêtre de maintenance le dimanche.');
  const [vue, setVue] = useState<'apercu' | 'liste'>('apercu');
  return (
    <Pile>
      <Surface>
        <div className="grid max-w-xl gap-6">
          <div>
            <p className="mb-1 text-[11.5px] uppercase tracking-wide text-white/35">Titre du projet</p>
            <div className="text-[20px] font-semibold">
              <InlineEdit valeur={titre} onChange={setTitre} label="Modifier le titre du projet" />
            </div>
          </div>
          <div>
            <p className="mb-1 text-[11.5px] uppercase tracking-wide text-white/35">Note</p>
            <div className="text-[13.5px] leading-relaxed">
              <InlineEdit valeur={note} onChange={setNote} label="Modifier la note" multiligne />
            </div>
          </div>
          <SegmentedControl
            label="Affichage"
            valeur={vue}
            onChange={setVue}
            segments={[{ valeur: 'apercu', libelle: 'Aperçu' }, { valeur: 'liste', libelle: 'Liste' }]}
          />
        </div>
      </Surface>
      <Note>
        Cliquez le titre, changez-le, puis appuyez sur Échap : l’ancienne valeur revient. Sans annulation, une frappe
        accidentelle écrase une valeur sans recours — et la perte est silencieuse. Après validation, le focus revient
        sur le déclencheur et non sur le corps de la page.
      </Note>
      <Note>
        La boîte ne change pas de taille au basculement : le champ hérite de la typographie du texte affiché. Sinon la
        mise en page saute à chaque clic et donne l’impression que quelque chose a cassé.
      </Note>
    </Pile>
  );
}

function DemoSegmented() {
  const [vue, setVue] = useState<'jour' | 'semaine' | 'mois' | 'an'>('semaine');
  const [align, setAlign] = useState<'g' | 'c' | 'd'>('c');
  return (
    <Pile>
      <Surface>
        <div className="grid gap-6">
          <SegmentedControl
            label="Période"
            valeur={vue}
            onChange={setVue}
            segments={[
              { valeur: 'jour', libelle: 'Jour' },
              { valeur: 'semaine', libelle: 'Semaine' },
              { valeur: 'mois', libelle: 'Mois' },
              { valeur: 'an', libelle: 'Année', desactive: true },
            ]}
          />
          <SegmentedControl
            label="Alignement"
            valeur={align}
            onChange={setAlign}
            segments={[
              { valeur: 'g', libelle: '⇤', titre: 'À gauche' },
              { valeur: 'c', libelle: '↔', titre: 'Centré' },
              { valeur: 'd', libelle: '⇥', titre: 'À droite' },
            ]}
          />
          <SegmentedControl
            label="Portée"
            valeur={vue === 'jour' ? 'jour' : 'semaine'}
            onChange={() => {}}
            pleineLargeur
            segments={[{ valeur: 'jour', libelle: 'Cette machine' }, { valeur: 'semaine', libelle: 'Tout le parc' }]}
          />
        </div>
      </Surface>
      <Note>
        La pastille glisse au lieu de sauter : un seul élément mobile, positionné en mesurant l’option choisie. Elle
        est mesurée avant la peinture — avec un effet ordinaire, elle apparaîtrait une image au mauvais endroit.
      </Note>
      <Note>
        Le second groupe n’a que des icônes : chacune porte son nom prononçable. Tabulez dessus, puis servez-vous des
        flèches — c’est un vrai groupe de radios, l’onglet « Année » désactivé est enjambé.
      </Note>
    </Pile>
  );
}

/*
 * @id     cmscore.demoFormulaire
 * @do     demontrer_formulaires
 * @role   ui
 * @layer  ui
 * @human  Démos « formulaire » : champs, sélecteurs et contrôles de saisie en situation.
 */
export const DEMOS_FORMULAIRE: Record<string, Demo> = {
  select: d({
    propos: 'Groupes, option désactivée, aide et erreur — sur l’élément natif.',
    Rendu: DemoSelect,
    code: `<Select
  label="Région de déploiement"
  value={v} onChange={(e) => setV(e.target.value)}
  aide="Le stockage reste dans la région choisie."
  options={[
    { valeur: 'paris', libelle: 'Paris', groupe: 'Europe' },
    { valeur: 'oregon', libelle: 'Oregon', groupe: 'Amérique', desactive: true },
  ]}
/>`,
  }),
  combobox: d({
    propos: 'Six hôtes, des alias invisibles, et une recherche qui ignore les accents.',
    Rendu: DemoCombobox,
    code: `<Combobox
  label="Hôte cible" valeur={v} onChange={setV}
  options={[
    { valeur: 'chihiro', libelle: 'chihiro', detail: 'base de données',
      alias: ['sql', 'psql', 'bdd'] },
  ]}
/>`,
  }),
  'date-picker': d({
    propos: 'Une seule tabulation entre dans la grille — les flèches font le reste.',
    Rendu: DemoDatePicker,
    code: `const [date, setDate] = useState<Date>();

<DatePicker valeur={date} onChange={setDate} min={new Date()} />`,
  }),
  slider: d({
    propos: 'Repères, mise en forme, état désactivé — et tout le clavier, gratuitement.',
    Rendu: DemoSlider,
    code: `<Slider
  label="Budget mensuel" valeur={prix} onChange={setPrix}
  min={0} max={200} pas={5} suffixe=" €"
  format={(v) => v.toLocaleString('fr-FR')}
  reperes={[0, 50, 100, 150, 200]}
/>`,
  }),
  'tag-input': d({
    propos: 'Retour arrière, collage multiple, plafond — les trois gestes attendus.',
    Rendu: DemoTagInput,
    code: `const [tags, setTags] = useState(['production']);

<TagInput label="Étiquettes" valeurs={tags} onChange={setTags} max={8}
  aide="Entrée, virgule ou point-virgule pour valider." />`,
  }),
  'file-drop': d({
    propos: 'Déposez un fichier : la zone ne clignote pas, et le plafond de taille refuse proprement.',
    Rendu: DemoFileDrop,
    code: `const [fichiers, setFichiers] = useState<File[]>([]);

<FileDrop label="Pièces jointes" fichiers={fichiers} onChange={setFichiers}
  tailleMax={2 * 1024 * 1024} aide="Jusqu'à 2 Mo par fichier." />`,
  }),
  'inline-edit': d({
    propos: 'Cliquez le titre, modifiez, puis Échap — la valeur revient.',
    Rendu: DemoInlineEdit,
    code: `<InlineEdit
  valeur={titre} onChange={setTitre}
  label="Modifier le titre du projet"
/>

<InlineEdit valeur={note} onChange={setNote} label="Modifier la note" multiligne />`,
  }),
  'segmented-control': d({
    propos: 'Trois groupes, dont un tout en icônes — la pastille glisse.',
    Rendu: DemoSegmented,
    code: `<SegmentedControl
  label="Période" valeur={vue} onChange={setVue}
  segments={[
    { valeur: 'jour', libelle: 'Jour' },
    { valeur: 'semaine', libelle: 'Semaine' },
    { valeur: 'an', libelle: 'Année', desactive: true },
  ]}
/>`,
  }),
};
