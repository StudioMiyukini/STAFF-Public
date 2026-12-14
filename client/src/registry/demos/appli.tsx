import { useState } from 'react';
import { Database, Rocket, Server, Terminal } from 'lucide-react';
import { Field } from '@/registry/components/field';
import { Switch } from '@/registry/components/switch';
import { CopyButton } from '@/registry/components/copy-button';
import { Dialog } from '@/registry/components/dialog';
import { ToastProvider, useToast } from '@/registry/components/toast';
import { CommandPalette } from '@/registry/components/command-palette';
import { Alert, type TonAlerte } from '@/registry/components/alert';
import { Tooltip } from '@/registry/components/tooltip';
import { Stepper } from '@/registry/components/stepper';
import { Barre, BoutonDemo, Case, Note, Pile, Segmente, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */
/* field                                                                       */
/* -------------------------------------------------------------------------- */

function DemoField() {
  const [courriel, setCourriel] = useState('van.jean@');
  const [note, setNote] = useState('');
  const erreur = courriel.length > 0 && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(courriel);

  return (
    <Pile>
      <Surface>
        <div className="grid max-w-md gap-5">
          <Field
            label="Adresse de courriel"
            requis
            type="email"
            value={courriel}
            onChange={(e) => setCourriel(e.target.value)}
            aide="Sert uniquement aux notifications de déploiement."
            erreur={erreur ? 'Il manque le domaine après l’arobase.' : undefined}
          />

          <Field label="Note interne" aide="Facultatif, visible par l’équipe seulement.">
            {(p) => (
              <textarea
                {...p}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-black/30 px-3 py-2 text-[13.5px] text-white placeholder:text-white/25 focus:border-violet-400/50 focus:outline-none"
                placeholder="Contexte, ticket, personne à prévenir…"
              />
            )}
          </Field>
        </div>
      </Surface>
      <Note>
        Effacez le domaine du courriel pour déclencher l’erreur, puis cliquez sur le <em>texte</em> de l’étiquette :
        le focus va bien dans le champ. Le second champ montre la fonction-enfant — c’est ce qui permet d’habiller une
        zone de texte, un sélecteur ou n’importe quel contrôle avec les mêmes liaisons ARIA.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* switch                                                                      */
/* -------------------------------------------------------------------------- */

function DemoSwitch() {
  const [etat, setEtat] = useState({ courriel: true, sms: false, hebdo: true });

  return (
    <Pile>
      <Surface>
        <div className="grid max-w-md gap-4">
          <Switch actif={etat.courriel} onChange={(v) => setEtat((e) => ({ ...e, courriel: v }))} label="Notifications par courriel" />
          <Switch actif={etat.sms} onChange={(v) => setEtat((e) => ({ ...e, sms: v }))} label="Alertes par SMS" />
          <Switch actif={etat.hebdo} onChange={(v) => setEtat((e) => ({ ...e, hebdo: v }))} label="Résumé hebdomadaire" />
          <Switch actif={false} onChange={() => {}} label="Webhooks (offre supérieure)" disabled />
        </div>
      </Surface>
      <Note>
        C’est un <code className="mx-1 font-mono text-white/60">&lt;button role="switch"&gt;</code>, pas une case à
        cocher déguisée : un lecteur d’écran annonce « activé / désactivé » et non « coché ». Le dernier est désactivé
        et le reste au clavier, pas seulement à la souris.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* copy-button                                                                 */
/* -------------------------------------------------------------------------- */

function DemoCopy() {
  return (
    <Pile>
      <Surface>
        <div className="grid gap-3">
          {[
            { t: 'npx shadcn@latest add https://ui.example.org/r/dialog.json', l: 'Copier la commande' },
            { t: 'ssh admin@atlas.local', l: 'Copier la connexion' },
            { t: '2a01:4f8:1c1e:0000::1', l: 'Copier l’adresse' },
          ].map((c) => (
            <div key={c.t} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2">
              <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-white/70">{c.t}</code>
              <CopyButton texte={c.t} libelle={c.l} delai={2000} />
            </div>
          ))}
        </div>
      </Surface>
      <Note>
        La confirmation dure deux secondes puis revient à l’icône d’origine — un bouton qui reste sur « copié ! » ne
        dit plus rien de son état. Le changement passe aussi par une zone <code className="mx-1 font-mono text-white/60">aria-live</code>,
        sinon la réussite n’existe que pour ceux qui voient.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* dialog                                                                      */
/* -------------------------------------------------------------------------- */

function DemoDialog() {
  const [simple, setSimple] = useState(false);
  const [destructif, setDestructif] = useState(false);

  return (
    <Pile>
      <Surface>
        <div className="flex flex-wrap gap-3">
          <BoutonDemo onClick={() => setSimple(true)}>Modale d’information</BoutonDemo>
          <BoutonDemo ton="danger" onClick={() => setDestructif(true)}>Suppression</BoutonDemo>
        </div>
      </Surface>

      <Dialog
        ouvert={simple}
        onClose={() => setSimple(false)}
        titre="Ce que fait cette modale"
        description="Elle repose sur l’élément natif <dialog>."
        pied={<BoutonDemo onClick={() => setSimple(false)}>Fermer</BoutonDemo>}
      >
        <p className="text-[13.5px] leading-relaxed text-white/65">
          Essayez la tabulation : le focus tourne à l’intérieur et ne s’échappe pas derrière le voile. Essayez
          <kbd className="mx-1 rounded border border-white/15 px-1 font-mono text-[11px]">Échap</kbd>. Cliquez à côté du
          cadre. Ces trois comportements sont gratuits avec <code className="font-mono">showModal()</code> ; une
          modale en <code className="font-mono">&lt;div&gt;</code> doit les recoder, et en oublie généralement un.
        </p>
      </Dialog>

      <Dialog
        ouvert={destructif}
        onClose={() => setDestructif(false)}
        titre="Supprimer « chihiro » ?"
        description="Cette action est définitive."
        pied={
          <>
            <BoutonDemo onClick={() => setDestructif(false)}>Annuler</BoutonDemo>
            <BoutonDemo ton="danger" onClick={() => setDestructif(false)}>Supprimer définitivement</BoutonDemo>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed text-white/65">
          L’hôte et ses instantanés seront retirés. Les sauvegardes hors site ne sont pas touchées.
        </p>
      </Dialog>

      <Note>
        Le voile ne reçoit pas les clics — <code className="mx-1 font-mono text-white/60">::backdrop</code> n’est pas un
        élément. La fermeture au clic extérieur se décide donc en comparant le point cliqué au rectangle du cadre.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* toast                                                                       */
/* -------------------------------------------------------------------------- */

function BancToast() {
  const { pousser } = useToast();
  return (
    <Surface>
      <div className="flex flex-wrap gap-2">
        <BoutonDemo onClick={() => pousser({ titre: 'Déploiement lancé', detail: 'atlas · branche master', ton: 'info' })}>
          Information
        </BoutonDemo>
        <BoutonDemo onClick={() => pousser({ titre: 'Sauvegarde vérifiée', detail: '412 Go, empreinte conforme', ton: 'succes' })}>
          Succès
        </BoutonDemo>
        <BoutonDemo onClick={() => pousser({ titre: 'Disque à 93 %', detail: 'ponyo · /srv/backup', ton: 'alerte' })}>
          Alerte
        </BoutonDemo>
        <BoutonDemo
          onClick={() =>
            pousser({
              titre: 'Échec du certificat',
              detail: 'Le renouvellement ACME a expiré.',
              ton: 'erreur',
              duree: 0,
              action: { libelle: 'Réessayer', onClick: () => pousser({ titre: 'Nouvelle tentative…', ton: 'info' }) },
            })
          }
        >
          Erreur persistante
        </BoutonDemo>
      </div>
    </Surface>
  );
}

function DemoToast() {
  return (
    <Pile>
      <ToastProvider max={4}>
        <BancToast />
      </ToastProvider>
      <Note>
        Cliquez plusieurs fois : la pile est plafonnée, les plus anciens sortent. L’erreur a une durée de zéro, elle
        reste donc jusqu’au clic — faire disparaître un échec au bout de trois secondes, c’est le cacher. La zone
        d’annonce existe avant les messages ; créée en même temps, elle ne serait pas lue.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* command-palette                                                             */
/* -------------------------------------------------------------------------- */

function DemoPalette() {
  const [ouvert, setOuvert] = useState(false);
  const [dernier, setDernier] = useState<string | null>(null);

  const commandes = [
    { cle: 'deploy', libelle: 'Déployer en production', groupe: 'Actions', alias: ['prod', 'mise en ligne'], icone: <Rocket className="size-4" />, onExecuter: () => setDernier('Déployer en production') },
    { cle: 'logs', libelle: 'Ouvrir les journaux', groupe: 'Actions', alias: ['logs', 'traces'], icone: <Terminal className="size-4" />, onExecuter: () => setDernier('Ouvrir les journaux') },
    { cle: 'db', libelle: 'Console de base de données', groupe: 'Actions', alias: ['sql', 'psql'], icone: <Database className="size-4" />, onExecuter: () => setDernier('Console de base de données') },
    { cle: 'atlas', libelle: 'atlas — hyperviseur', groupe: 'Hôtes', icone: <Server className="size-4" />, onExecuter: () => setDernier('atlas') },
    { cle: 'chihiro', libelle: 'chihiro — base de données', groupe: 'Hôtes', icone: <Server className="size-4" />, onExecuter: () => setDernier('chihiro') },
    { cle: 'totoro', libelle: 'totoro — web', groupe: 'Hôtes', icone: <Server className="size-4" />, onExecuter: () => setDernier('totoro') },
  ];

  return (
    <Pile>
      <Surface>
        <div className="flex flex-wrap items-center gap-3">
          <BoutonDemo ton="accent" onClick={() => setOuvert(true)}>Ouvrir la palette</BoutonDemo>
          <span className="text-[13px] text-white/45">
            ou <kbd className="rounded border border-white/15 px-1.5 py-0.5 font-mono text-[11px]">Ctrl</kbd>
            <span className="mx-1">+</span>
            <kbd className="rounded border border-white/15 px-1.5 py-0.5 font-mono text-[11px]">K</kbd>
          </span>
        </div>
        {dernier && <p className="mt-4 text-[13px] text-emerald-300">Exécuté : {dernier}</p>}
      </Surface>

      <CommandPalette commandes={commandes} ouvert={ouvert} onOuvert={setOuvert} placeholder="Chercher une action ou un hôte…" />

      <Note>
        Tapez « prod », « sql » ou « psql » : ce sont des alias, aucun n’apparaît dans les intitulés. Sans eux une
        palette n’est utile qu’à ceux qui connaissent déjà le libellé exact — c’est-à-dire à ceux qui n’en ont pas
        besoin. Flèches pour naviguer, Entrée pour exécuter.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* alert                                                                       */
/* -------------------------------------------------------------------------- */

function DemoAlert() {
  const [avecAction, setAvecAction] = useState(true);
  const tons: { ton: TonAlerte; titre: string; texte: string }[] = [
    { ton: 'info', titre: 'Maintenance planifiée', texte: 'Dimanche 3 h – 5 h. Les services publics restent joignables.' },
    { ton: 'succes', titre: 'Sauvegarde vérifiée', texte: 'L’empreinte du dernier instantané correspond à la source.' },
    { ton: 'alerte', titre: 'Espace disque faible', texte: 'ponyo est à 93 %. La rotation échouera au prochain cycle.' },
    { ton: 'erreur', titre: 'Certificat expiré', texte: 'Le renouvellement automatique a échoué il y a deux jours.' },
  ];

  return (
    <Pile>
      <Barre>
        <Case libelle="Avec action" actif={avecAction} onChange={setAvecAction} />
      </Barre>
      <div className="grid gap-3">
        {tons.map((t) => (
          <Alert key={t.ton} ton={t.ton} titre={t.titre} action={avecAction ? <BoutonDemo>Voir</BoutonDemo> : undefined}>
            {t.texte}
          </Alert>
        ))}
      </div>
      <Note>
        Chaque ton a son icône. La couleur seule ne suffit pas : environ un homme sur douze la perçoit différemment,
        et une alerte qui ne se distingue que par sa teinte ne se distingue pas. Le ton « erreur » porte
        <code className="mx-1 font-mono text-white/60">role="alert"</code>, les autres non — tout annoncer d’urgence
        revient à ne rien annoncer.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* tooltip                                                                     */
/* -------------------------------------------------------------------------- */

function DemoTooltip() {
  const [cote, setCote] = useState<'haut' | 'bas'>('haut');

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Côté"
          valeur={cote}
          onChange={setCote}
          options={[{ valeur: 'haut' }, { valeur: 'bas' }] as const}
        />
      </Barre>
      <Surface>
        <div className="flex flex-wrap items-center justify-center gap-6 py-8">
          <Tooltip cote={cote} contenu="Relance le service sans couper les connexions en cours">
            <BoutonDemo>Recharger</BoutonDemo>
          </Tooltip>
          <Tooltip cote={cote} contenu="Dernière exécution : il y a 14 minutes">
            <BoutonDemo>Sauvegarder</BoutonDemo>
          </Tooltip>
          <Tooltip cote={cote} contenu="Irréversible">
            <BoutonDemo ton="danger">Détruire</BoutonDemo>
          </Tooltip>
        </div>
      </Surface>
      <Note>
        Tabulez jusqu’aux boutons : l’infobulle s’ouvre au focus, pas seulement au survol. C’est le défaut le plus
        répandu du genre — au clavier ou au doigt, une infobulle qui n’écoute que la souris n’existe pas. Elle est
        liée par <code className="mx-1 font-mono text-white/60">aria-describedby</code>, donc lue comme une
        description et non comme un nom.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* stepper                                                                     */
/* -------------------------------------------------------------------------- */

const ETAPES = [
  { cle: 'compte', libelle: 'Compte', detail: 'Identité et courriel' },
  { cle: 'projet', libelle: 'Projet', detail: 'Nom et dépôt' },
  { cle: 'domaine', libelle: 'Domaine', detail: 'DNS et certificat' },
  { cle: 'revue', libelle: 'Revue', detail: 'Vérification finale' },
];

function DemoStepper() {
  const [courante, setCourante] = useState(1);

  return (
    <Pile>
      <Surface>
        <Stepper etapes={ETAPES} courante={courante} />
        <div className="mt-8 flex items-center justify-between gap-3 border-t border-white/10 pt-5">
          <BoutonDemo onClick={() => setCourante((c) => Math.max(0, c - 1))} disabled={courante === 0}>
            Précédent
          </BoutonDemo>
          <span className="text-[12.5px] text-white/40">
            Étape {courante + 1} sur {ETAPES.length}
          </span>
          <BoutonDemo ton="accent" onClick={() => setCourante((c) => Math.min(ETAPES.length - 1, c + 1))} disabled={courante === ETAPES.length - 1}>
            Suivant
          </BoutonDemo>
        </div>
      </Surface>
      <Note>
        Le fil ne décore pas : il répond à « où j’en suis, et combien il reste ». C’est aussi ce que dit son
        <code className="mx-1 font-mono text-white/60">aria-label</code> — l’information que les pastilles donnent à
        l’œil et à personne d’autre.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoAppli
 * @do     demontrer_applications
 * @role   ui
 * @layer  ui
 * @human  Démos « appli » : mises en situation des composants dans des interfaces d'application.
 */
export const DEMOS_APPLI: Record<string, Demo> = {
  field: d({
    propos: 'Une erreur qu’on déclenche soi-même, et la fonction-enfant appliquée à une zone de texte.',
    Rendu: DemoField,
    code: `<Field
  label="Adresse de courriel" requis type="email"
  aide="Sert aux notifications de déploiement."
  erreur={invalide ? 'Il manque le domaine.' : undefined}
  value={valeur} onChange={(e) => setValeur(e.target.value)}
/>

{/* N'importe quel contrôle, avec les mêmes liaisons ARIA */}
<Field label="Note">{(p) => <textarea {...p} rows={3} />}</Field>`,
  }),

  switch: d({
    propos: 'Quatre interrupteurs, dont un désactivé, tous manœuvrables au clavier.',
    Rendu: DemoSwitch,
    code: `const [actif, setActif] = useState(true);

<Switch actif={actif} onChange={setActif} label="Notifications par courriel" />`,
  }),

  'copy-button': d({
    propos: 'Trois textes à copier — regardez la confirmation revenir à son état initial.',
    Rendu: DemoCopy,
    code: `<CopyButton texte="npx shadcn@latest add …" libelle="Copier la commande" delai={2000} />`,
  }),

  dialog: d({
    propos: 'Une modale d’information et une modale destructive : tabulation, Échap et clic extérieur.',
    Rendu: DemoDialog,
    code: `<Dialog
  ouvert={ouvert} onClose={() => setOuvert(false)}
  titre="Supprimer « chihiro » ?"
  description="Cette action est définitive."
  pied={<>
    <button onClick={() => setOuvert(false)}>Annuler</button>
    <button onClick={supprimer}>Supprimer</button>
  </>}
>
  L'hôte et ses instantanés seront retirés.
</Dialog>`,
  }),

  toast: d({
    propos: 'Les quatre tons, la pile plafonnée, et une erreur qui ne s’efface pas toute seule.',
    Rendu: DemoToast,
    code: `<ToastProvider max={4}>
  <App />
</ToastProvider>

// puis, n'importe où dessous :
const { pousser } = useToast();
pousser({ titre: 'Échec du certificat', ton: 'erreur', duree: 0,
          action: { libelle: 'Réessayer', onClick: reessayer } });`,
  }),

  'command-palette': d({
    propos: 'Six commandes groupées, avec des alias qui n’apparaissent nulle part à l’écran.',
    Rendu: DemoPalette,
    code: `<CommandPalette
  ouvert={ouvert} onOuvert={setOuvert}
  commandes={[
    { cle: 'deploy', libelle: 'Déployer en production', groupe: 'Actions',
      alias: ['prod', 'mise en ligne'], onExecuter: deployer },
  ]}
/>`,
  }),

  alert: d({
    propos: 'Les quatre tons, avec et sans action — et pourquoi un seul est annoncé d’urgence.',
    Rendu: DemoAlert,
    code: `<Alert ton="alerte" titre="Espace disque faible" action={<button>Voir</button>}>
  ponyo est à 93 %. La rotation échouera au prochain cycle.
</Alert>`,
  }),

  tooltip: d({
    propos: 'Au-dessus ou en dessous, et surtout : ouvrable à la tabulation.',
    Rendu: DemoTooltip,
    code: `<Tooltip contenu="Relance le service sans couper les connexions" cote="haut">
  <button>Recharger</button>
</Tooltip>`,
  }),

  stepper: d({
    propos: 'Un parcours en quatre étapes qu’on avance et recule vraiment.',
    Rendu: DemoStepper,
    code: `<Stepper courante={etape} etapes={[
  { cle: 'compte', libelle: 'Compte', detail: 'Identité et courriel' },
  { cle: 'projet', libelle: 'Projet', detail: 'Nom et dépôt' },
]} />`,
  }),
};
