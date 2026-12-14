import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { HeroSplit } from '@/registry/components/hero-split';
import { FeatureSteps } from '@/registry/components/feature-steps';
import { PricingTable } from '@/registry/components/pricing-table';
import { LogoWall } from '@/registry/components/logo-wall';
import { TestimonialWall } from '@/registry/components/testimonial-wall';
import { FaqSearch } from '@/registry/components/faq-search';
import { StatStrip } from '@/registry/components/stat-strip';
import { Highlight } from '@/registry/components/highlight';
import { AvatarStack } from '@/registry/components/avatar-stack';
import { Barre, BoutonDemo, Case, Note, Pile, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */

function ApercuConsole() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/12 bg-black/50">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
          <span key={c} aria-hidden className="size-2.5 rounded-full" style={{ background: c }} />
        ))}
        <span className="ml-2 font-mono text-[11.5px] text-white/35">deploy.log</span>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-white/65">
{`$ operateur deploy --prod
  ▸ build     2.4 s
  ▸ tests     18 passés
  ▸ upload    412 Ko
  ✓ en ligne  https://example.org`}
      </pre>
    </div>
  );
}

function DemoHero() {
  const [inverse, setInverse] = useState(false);
  return (
    <Pile>
      <Barre><Case libelle="Aperçu à gauche" actif={inverse} onChange={setInverse} /></Barre>
      <Surface sansPadding>
        <HeroSplit
          inverse={inverse}
          surtitre={<><Sparkles className="size-3.5" /> Version 4 disponible</>}
          titre="Déployez sans quitter votre terminal"
          description="Une commande, et votre projet est en ligne avec un certificat, un domaine et des journaux consultables. Pas de tableau de bord à apprendre."
          actions={
            <>
              <BoutonDemo ton="accent">Commencer</BoutonDemo>
              <BoutonDemo>Voir la documentation</BoutonDemo>
            </>
          }
          preuve={
            <div className="flex flex-wrap items-center gap-4">
              <AvatarStack personnes={[{ nom: 'Ana Reyes' }, { nom: 'Bruno Katz' }, { nom: 'Chloé Nguyen' }, { nom: 'Diego Ferrer' }]} taille={28} />
              <p className="text-[12.5px] text-white/45">Utilisé par 2 400 équipes</p>
            </div>
          }
          apercu={<ApercuConsole />}
        />
      </Surface>
      <Note>
        Rétrécissez la fenêtre : l’aperçu passe <em>sous</em> le texte. C’est le point du composant — un visuel avant
        le titre repousse la promesse hors de l’écran, et c’est la promesse qui décide si l’on descend.
      </Note>
      <Note>
        Le titre porte <code className="mx-1 font-mono text-white/60">text-wrap: balance</code> : ses lignes se
        répartissent au lieu de laisser un mot seul en dernière ligne. C’est le défaut le plus visible d’un grand
        titre, et le moins cher à corriger.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function Vignette({ titre, corps }: { titre: string; corps: string }) {
  return (
    <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-6">
      <p className="text-[13px] font-semibold text-white">{titre}</p>
      <p className="mt-2 font-mono text-[12px] leading-relaxed text-white/50">{corps}</p>
      <div className="mt-4 h-32 rounded-lg bg-gradient-to-br from-violet-500/25 to-cyan-500/15" />
    </div>
  );
}

function DemoFeatureSteps() {
  return (
    <Pile>
      <Surface sansPadding>
        <div className="py-6">
          <FeatureSteps
            etapes={[
              { cle: '1', titre: 'Connectez le dépôt', description: 'Une clé de déploiement, rien d’autre à configurer. Les branches deviennent des environnements.', visuel: <Vignette titre="Dépôt lié" corps="git remote add operateur …" /> },
              { cle: '2', titre: 'Poussez', description: 'Chaque poussée déclenche une construction isolée. Les journaux sont consultables pendant qu’elle tourne.', visuel: <Vignette titre="Construction" corps="▸ build 2.4 s" /> },
              { cle: '3', titre: 'C’est en ligne', description: 'Certificat, domaine et redirections posés automatiquement. Le retour arrière est une commande.', visuel: <Vignette titre="En production" corps="✓ https://example.org" /> },
            ]}
          />
        </div>
      </Surface>
      <Note>
        Faites défiler cette page : sur grand écran le visuel de droite reste et change. Sous 1024 px la colonne
        collante disparaît et chaque étape reprend son propre visuel — un visuel figé dans un petit écran mange toute
        la page et le texte défilerait dans une fente.
      </Note>
      <Note>
        C’est un observateur d’intersection, pas un écouteur de défilement. L’écouteur se déclenche à chaque pixel et
        impose un calcul de position à chaque image ; la différence se voit sur téléphone.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoPricing() {
  return (
    <Pile>
      <Surface sansPadding>
        <div className="p-6 sm:p-8">
          <PricingTable
            offres={[
              {
                cle: 'libre', nom: 'Libre', mensuel: 0, annuel: 0, description: 'Pour essayer.',
                action: <BoutonDemo className="w-full">Commencer</BoutonDemo>,
                points: [
                  { libelle: 'Projets', valeur: '3' },
                  { libelle: 'Domaine personnalisé', valeur: false },
                  { libelle: 'Journaux', valeur: '24 h' },
                  { libelle: 'Assistance', valeur: false },
                ],
              },
              {
                cle: 'studio', nom: 'Studio', mensuel: 24, annuel: 19, description: 'Pour une équipe.', conseillee: true,
                action: <BoutonDemo ton="accent" className="w-full">Choisir Studio</BoutonDemo>,
                points: [
                  { libelle: 'Projets', valeur: 'illimités' },
                  { libelle: 'Domaine personnalisé', valeur: true },
                  { libelle: 'Journaux', valeur: '30 j' },
                  { libelle: 'Assistance', valeur: 'sous 24 h' },
                ],
              },
              {
                cle: 'atelier', nom: 'Atelier', mensuel: 79, annuel: 63, description: 'Pour une organisation.',
                action: <BoutonDemo className="w-full">Nous écrire</BoutonDemo>,
                points: [
                  { libelle: 'Projets', valeur: 'illimités' },
                  { libelle: 'Domaine personnalisé', valeur: true },
                  { libelle: 'Journaux', valeur: '1 an' },
                  { libelle: 'Assistance', valeur: 'dédiée' },
                ],
              },
            ]}
          />
        </div>
      </Surface>
      <Note>
        Basculez sur « Annuel » : la remise affichée — 21 % — n’est écrite nulle part. Elle se déduit des deux prix,
        donc elle ne peut pas mentir. Une remise en dur dérive au premier changement de tarif.
      </Note>
      <Note>
        Les lignes absentes sont barrées et portent « non inclus » pour qui écoute. Une coche verte et un tiret gris
        ne se distinguent pas à l’oreille — ni pour une partie des lecteurs à l’écran.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoLogoWall() {
  const [attenue, setAttenue] = useState(true);
  return (
    <Pile>
      <Barre><Case libelle="Atténuer au repos" actif={attenue} onChange={setAttenue} /></Barre>
      <Surface sansPadding>
        <LogoWall
          attenue={attenue}
          titre="Ils déploient avec nous"
          logos={[
            { cle: '1', nom: 'Atlas', contenu: <span>ATLAS</span> },
            { cle: '2', nom: 'Chihiro Labs', contenu: <span className="text-[13px] tracking-[0.2em]">CHIHIRO</span> },
            { cle: '3', nom: 'Totoro', contenu: <span className="text-[19px]">totoro</span> },
            { cle: '4', nom: 'Ponyo', contenu: <span className="italic">Ponyo</span> },
            { cle: '5', nom: 'Calcifer', contenu: <span className="font-mono text-[13px]">calcifer()</span> },
          ]}
        />
      </Surface>
      <Note>
        Décochez : au repos, les logos restent lisibles. La désaturation totale qui se lève au survol est un piège —
        au doigt il n’y a pas de survol, donc la moitié des visiteurs ne voit jamais que des logos ternes.
      </Note>
      <Note>
        Les cinq contenus n’ont ni la même longueur ni la même casse, et pourtant la rangée reste calme : chacun reçoit
        une <em>boîte</em> commune et se centre dedans. Imposer une largeur écraserait les uns et gonflerait les autres.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoTestimonials() {
  return (
    <Pile>
      <Surface sansPadding>
        <div className="p-6">
          <TestimonialWall
            temoignages={[
              { cle: '1', note: 5, auteur: 'Ana Reyes', role: 'CTO, Atlas', avatar: <AvatarStack personnes={[{ nom: 'Ana Reyes' }]} taille={32} />, citation: 'On a supprimé deux outils et une réunion hebdomadaire. Le déploiement est redevenu un non-événement, ce qu’il aurait toujours dû être.' },
              { cle: '2', note: 4, auteur: 'Bruno Katz', role: 'Développeur indépendant', citation: 'La documentation dit ce que fait le produit et ce qu’il ne fait pas. C’est plus rare que ça ne devrait.' },
              { cle: '3', note: 5, auteur: 'Chloé Nguyen', role: 'Lead SRE', citation: 'Le retour arrière en une commande a sauvé un vendredi soir. Je n’en demandais pas plus.' },
              { cle: '4', note: 5, auteur: 'Diego Ferrer', role: 'Fondateur', citation: 'Mise en ligne le jour même.' },
              { cle: '5', note: 4, auteur: 'Farid Ben Ali', role: 'Architecte', citation: 'Les journaux consultables pendant la construction changent le débogage : on ne devine plus, on regarde. C’est un détail qui fait gagner des heures sur une semaine.' },
            ]}
          />
        </div>
      </Surface>
      <Note>
        Les colonnes se remplissent verticalement et aucune citation ne se coupe en deux. À connaître : l’ordre de
        lecture suit les colonnes — ce qui convient à des témoignages, et pas à une suite d’étapes.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoFaq() {
  return (
    <Pile>
      <Surface>
        <FaqSearch
          className="mx-auto max-w-2xl"
          questions={[
            { cle: '1', categorie: 'Facturation', question: 'Comment obtenir un remboursement ?', texte: 'remboursement sous 14 jours sans justification', reponse: 'Sous 14 jours, sans justification. Écrivez-nous, le remboursement part le jour même.' },
            { cle: '2', categorie: 'Facturation', question: 'La TVA est-elle incluse ?', texte: 'TVA incluse France numéro intracommunautaire', reponse: 'Les prix affichés sont hors taxes. La TVA s’ajoute selon votre pays ; un numéro intracommunautaire valide l’exonère.' },
            { cle: '3', categorie: 'Technique', question: 'Puis-je utiliser mon propre domaine ?', texte: 'domaine personnalisé CNAME certificat', reponse: 'Oui, dès l’offre Studio. Un CNAME suffit, le certificat est posé automatiquement.' },
            { cle: '4', categorie: 'Technique', question: 'Où sont hébergées les données ?', texte: 'hébergement Paris Francfort région données', reponse: 'Dans la région choisie au déploiement : Paris, Francfort ou Amsterdam. Elles n’en sortent pas.' },
            { cle: '5', categorie: 'Compte', question: 'Comment supprimer mon compte ?', texte: 'supprimer compte définitif export', reponse: 'Depuis les réglages. La suppression est définitive après 30 jours ; un export vous est proposé avant.' },
          ]}
        />
      </Surface>
      <Note>
        Tapez « remboursement » : la question qui sort ne contient pas ce mot dans son intitulé. Le filtre porte sur
        les <em>réponses</em> — on cherche un mot dont on se souvient, rarement celui du titre.
      </Note>
      <Note>
        Le nombre de résultats est annoncé à chaque frappe. Sans cela, filtrer ne produit aucun retour pour qui n’y
        voit pas. Et comme tout repose sur <code className="mx-1 font-mono text-white/60">&lt;details&gt;</code>, la
        recherche du navigateur trouve aussi le texte des réponses fermées.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoStatStrip() {
  const [inverse, setInverse] = useState(true);
  return (
    <Pile>
      <Barre><Case libelle="Latence : hausse défavorable" actif={inverse} onChange={setInverse} /></Barre>
      <Surface sansPadding>
        <div className="p-5">
          <StatStrip
            mesures={[
              { cle: '1', libelle: 'Déploiements', valeur: '1 284', variation: 12.4, detail: 'sur 30 jours' },
              { cle: '2', libelle: 'Disponibilité', valeur: '99,98 %', variation: 0 },
              { cle: '3', libelle: 'Latence p95', valeur: '184 ms', variation: 8.1, sensInverse: inverse },
              { cle: '4', libelle: 'Coût mensuel', valeur: '412 €', variation: -6.2, sensInverse: true },
            ]}
          />
        </div>
      </Surface>
      <Note>
        Décochez la case : la latence en hausse passe au vert. C’est exactement le bogue que
        <code className="mx-1 font-mono text-white/60">sensInverse</code> évite — une hausse n’est pas toujours une
        bonne nouvelle, et peindre une dégradation en vert est pire que de ne rien peindre.
      </Note>
      <Note>
        Flèche, signe et couleur disent la même chose trois fois. En niveaux de gris, « +12,4 % » et « −6,2 % »
        restent distincts.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

const CORPUS = [
  'Éclair de chaleur sur le secteur nord',
  'Le déploiement a échoué : certificat expiré',
  'Sauvegarde vérifiée — 412 Go, empreinte conforme',
  'Éclairage du hall : maintenance prévue',
  'Aucun éclat détecté dans les journaux',
];

function DemoHighlight() {
  const [q, setQ] = useState('eclair');
  const [parMot, setParMot] = useState(true);
  return (
    <Pile>
      <Barre>
        <label className="min-w-0">
          <span className="mb-1.5 block text-[11.5px] uppercase tracking-wide text-white/40">Recherche</span>
          <input value={q} onChange={(e) => setQ(e.target.value)}
            className="w-56 rounded-lg border border-white/12 bg-black/30 px-3 py-1.5 text-[13px] text-white focus:border-violet-400/50 focus:outline-none" />
        </label>
        <Case libelle="Mot à mot" actif={parMot} onChange={setParMot} />
      </Barre>
      <Surface>
        <ul className="space-y-2.5 text-[13.5px] text-white/70">
          {CORPUS.map((t) => (
            <li key={t}><Highlight texte={t} requete={q} parMot={parMot} /></li>
          ))}
        </ul>
      </Surface>
      <Note>
        Tapez « eclair » sans accent : « Éclair » et « Éclairage » se surlignent, accent intact. On cherche sur une
        copie normalisée et on découpe le texte <em>original</em> aux mêmes positions.
      </Note>
      <Note>
        Essayez « le de » en mot à mot : deux termes voisins se surlignent sans produire de marques imbriquées — les
        zones qui se chevauchent sont fusionnées. Et rien n’est injecté en HTML : le texte est découpé en fragments,
        donc il ne peut rien s’y exécuter.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoVitrine
 * @do     demontrer_sections_marketing
 * @role   ui
 * @layer  ui
 * @human  Démos « vitrine » : sections de page marketing (hero, tarifs, témoignages, FAQ) en situation.
 */
export const DEMOS_VITRINE: Record<string, Demo> = {
  'hero-split': d({
    propos: 'Rétrécissez la fenêtre : l’aperçu passe sous le texte, jamais au-dessus.',
    Rendu: DemoHero,
    code: `<HeroSplit
  surtitre={<>Version 4 disponible</>}
  titre="Déployez sans quitter votre terminal"
  description="Une commande, et votre projet est en ligne."
  actions={<><button>Commencer</button><button>Documentation</button></>}
  preuve={<AvatarStack personnes={equipe} taille={28} />}
  apercu={<Console />}
/>`,
  }),
  'feature-steps': d({
    propos: 'Faites défiler : le visuel de droite reste et change — et disparaît sous 1024 px.',
    Rendu: DemoFeatureSteps,
    code: `<FeatureSteps etapes={[
  { cle: '1', titre: 'Connectez le dépôt',
    description: 'Une clé de déploiement, rien d\\'autre.',
    visuel: <Vignette /> },
]} />`,
  }),
  'pricing-table': d({
    propos: 'Basculez sur « Annuel » : la remise est calculée, pas écrite.',
    Rendu: DemoPricing,
    code: `<PricingTable offres={[
  { cle: 'studio', nom: 'Studio', mensuel: 24, annuel: 19, conseillee: true,
    action: <button>Choisir Studio</button>,
    points: [
      { libelle: 'Domaine personnalisé', valeur: true },
      { libelle: 'Assistance', valeur: 'sous 24 h' },
    ] },
]} />`,
  }),
  'logo-wall': d({
    propos: 'Cinq logos de longueurs très inégales, et une rangée qui reste calme.',
    Rendu: DemoLogoWall,
    code: `<LogoWall
  titre="Ils déploient avec nous"
  logos={[{ cle: '1', nom: 'Atlas', contenu: <span>ATLAS</span> }]}
/>`,
  }),
  'testimonial-wall': d({
    propos: 'Cinq citations de longueurs très différentes, sans trou ni coupure.',
    Rendu: DemoTestimonials,
    code: `<TestimonialWall temoignages={[
  { cle: '1', note: 5, auteur: 'Ana Reyes', role: 'CTO, Atlas',
    citation: 'On a supprimé deux outils et une réunion.' },
]} />`,
  }),
  'faq-search': d({
    propos: 'Tapez « remboursement » : la question trouvée ne contient pas ce mot dans son titre.',
    Rendu: DemoFaq,
    code: `<FaqSearch questions={[
  { cle: '1', categorie: 'Facturation',
    question: 'Comment obtenir un remboursement ?',
    texte: 'remboursement sous 14 jours sans justification',
    reponse: 'Sous 14 jours, sans justification.' },
]} />`,
  }),
  'stat-strip': d({
    propos: 'Décochez la case et regardez la latence passer au vert — le bogue que le composant évite.',
    Rendu: DemoStatStrip,
    code: `<StatStrip mesures={[
  { cle: '1', libelle: 'Déploiements', valeur: '1 284', variation: 12.4 },
  // une hausse de latence est une mauvaise nouvelle :
  { cle: '3', libelle: 'Latence p95', valeur: '184 ms', variation: 8.1, sensInverse: true },
]} />`,
  }),
  highlight: d({
    propos: 'Cherchez « eclair » sans accent — « Éclair » se surligne, accent intact.',
    Rendu: DemoHighlight,
    code: `<Highlight texte="Éclair de chaleur sur le secteur nord" requete="eclair" />`,
  }),
};
