import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { MagneticButton } from '@/registry/components/magnetic-button';
import { TextReveal } from '@/registry/components/text-reveal';
import { TiltCard } from '@/registry/components/tilt-card';
import { StickyStack } from '@/registry/components/sticky-stack';
import { AnnouncementBar } from '@/registry/components/announcement-bar';
import { Barre, BoutonDemo, Case, Curseur, Note, Pile, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */

function DemoMagnetic() {
  const [force, setForce] = useState(0.35);
  const [rayon, setRayon] = useState(90);
  return (
    <Pile>
      <Barre>
        <Curseur libelle="Force" valeur={force} min={0} max={1} pas={0.05} onChange={setForce} />
        <Curseur libelle="Rayon" valeur={rayon} min={20} max={200} pas={10} suffixe="px" onChange={setRayon} />
      </Barre>
      <Surface>
        <div className="grid place-items-center gap-6 py-16">
          <MagneticButton force={force} rayon={rayon}>
            Commencer <ArrowRight className="size-4" />
          </MagneticButton>
          <p className="max-w-sm text-center text-[13px] text-white/45">
            Approchez le curseur sans cliquer.
          </p>
        </div>
      </Surface>
      <Note>
        Poussez la force à 1 et le rayon à 200 : le bouton s’échappe de sa zone cliquable et devient difficile à
        atteindre. C’est précisément ce que le plafond évite aux réglages par défaut — le défaut le plus pénible de ce
        motif.
      </Note>
      <Note>
        Le libellé suit un peu moins que la boîte. Ce léger retard donne la sensation de matière plutôt que de
        déplacement rigide, et ne coûte qu’une seconde variable. Rien ne passe par l’état React : bouger la souris ne
        provoque aucun rendu.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoTextReveal() {
  const [cle, setCle] = useState(0);
  const [decalage, setDecalage] = useState(55);
  return (
    <Pile>
      <Barre>
        <Curseur libelle="Décalage" valeur={decalage} min={0} max={200} pas={5} suffixe="ms" onChange={setDecalage} />
        <BoutonDemo onClick={() => setCle((k) => k + 1)}>Rejouer</BoutonDemo>
      </Barre>
      <Surface>
        <p key={cle} className="text-[clamp(1.4rem,4vw,2.4rem)] font-extrabold leading-tight tracking-tight text-white">
          <TextReveal decalage={decalage} texte="Chaque mot arrive à son tour, et le texte reste un texte." />
        </p>
      </Surface>
      <Note>
        Sélectionnez la phrase et copiez-la : vous obtenez une phrase, pas une suite de fragments. La chaîne d’origine
        reste dans le flux accessible ; les versions qui découpent lettre par lettre produisent un texte qu’aucune
        synthèse vocale ne lit correctement.
      </Note>
      <Note>
        Poussez le décalage à 200 ms : l’échelonnement ne s’allonge pas indéfiniment. Il est plafonné à une durée
        totale — sinon une phrase de trente mots met plusieurs secondes à finir d’apparaître.
      </Note>
      <Note>
        Le texte part <strong className="text-white/80">visible</strong> et ne se masque qu’après le montage. Sans
        cette précaution, il resterait invisible chez qui n’exécute pas le script.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoTilt() {
  const [angle, setAngle] = useState(6);
  const [reflet, setReflet] = useState(true);
  return (
    <Pile>
      <Barre>
        <Curseur libelle="Angle" valeur={angle} min={0} max={18} onChange={setAngle} suffixe="°" />
        <Case libelle="Reflet" actif={reflet} onChange={setReflet} />
      </Barre>
      <Surface>
        <div className="grid gap-5 sm:grid-cols-3">
          {[
            { t: 'Sauvegarde', d: 'Vérifiée chaque nuit, restaurée chaque mois.' },
            { t: 'Supervision', d: 'Les journaux sont consultables pendant la construction.' },
            { t: 'Déploiement', d: 'Une commande, et le retour arrière en est une autre.' },
          ].map((c) => (
            <TiltCard key={c.t} angle={angle} reflet={reflet}>
              <div className="p-5">
                <h4 className="text-[14px] font-semibold text-white">{c.t}</h4>
                <p className="mt-2 text-[13px] leading-relaxed text-white/55">{c.d}</p>
              </div>
            </TiltCard>
          ))}
        </div>
      </Surface>
      <Note>
        Poussez l’angle à 18° : le texte devient pénible et les bords crénelés. Six degrés suffisent au relief — c’est
        le réglage par défaut, et l’un des rares cas où « moins » est objectivement mieux.
      </Note>
      <Note>
        La perspective est portée par le parent, l’inclinaison par l’enfant. Sur le même élément, la perspective se
        recalculerait à chaque image et la carte se déformerait au lieu de tourner — l’erreur qui fait croire l’effet
        cassé.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

function DemoStickyStack() {
  const [decalage, setDecalage] = useState(18);
  return (
    <Pile>
      <Barre>
        <Curseur libelle="Décalage" valeur={decalage} min={0} max={48} pas={2} suffixe="px" onChange={setDecalage} />
      </Barre>
      <StickyStack
        decalage={decalage}
        depart={90}
        cartes={[
          { cle: '1', contenu: <CarteEmpilee n="01" titre="Écrire" texte="Le code arrive chez vous. Vous le lisez, vous le modifiez, il vous appartient." teinte="from-violet-500/25" /> },
          { cle: '2', contenu: <CarteEmpilee n="02" titre="Vérifier" texte="Chaque affirmation de la documentation est mesurée sur le site en production." teinte="from-cyan-500/25" /> },
          { cle: '3', contenu: <CarteEmpilee n="03" titre="Publier" texte="Un fichier JSON servi en statique. Pas de service à maintenir, pas de clé d’API." teinte="from-emerald-500/25" /> },
        ]}
      />
      <Note>
        Faites défiler : chaque carte se colle, la suivante glisse par-dessus, et le bord de celles du dessous reste
        visible. Tout cela est du CSS — <code className="mx-1 font-mono text-white/60">position: sticky</code> avec un
        <code className="mx-1 font-mono text-white/60">top</code> croissant. Aucun écouteur de défilement.
      </Note>
      <Note>
        Le piège, si vous reprenez ce motif : un <code className="mx-1 font-mono text-white/60">overflow: hidden</code>
        sur n’importe quel ancêtre — posé le plus souvent pour arrondir des coins — annule silencieusement tous les
        <code className="mx-1 font-mono text-white/60">sticky</code> à l’intérieur. C’est la première chose à vérifier
        quand « ça ne colle pas ».
      </Note>
    </Pile>
  );
}

function CarteEmpilee({ n, titre, texte, teinte }: { n: string; titre: string; texte: string; teinte: string }) {
  return (
    <div className={`flex h-full flex-col justify-between bg-gradient-to-br ${teinte} to-transparent p-8`}>
      <p className="font-mono text-[12px] text-white/40">{n}</p>
      <div>
        <h4 className="text-[clamp(1.3rem,3vw,1.9rem)] font-bold tracking-tight text-white">{titre}</h4>
        <p className="mt-3 max-w-[42ch] text-[14px] leading-relaxed text-white/60">{texte}</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function DemoAnnouncement() {
  const [version, setVersion] = useState(1);
  return (
    <Pile>
      <Barre>
        <BoutonDemo onClick={() => setVersion((v) => v + 1)}>Publier une nouvelle annonce</BoutonDemo>
        <span className="text-[12.5px] text-white/40">annonce n° {version}</span>
      </Barre>
      <Surface sansPadding>
        <AnnouncementBar id={`demo-${version}`} ton="accent" action={<a href="#demo/announcement-bar" className="underline underline-offset-2">En savoir plus</a>}>
          La version 4 est disponible — migration en une commande.
        </AnnouncementBar>
        <div className="p-6 text-[13.5px] leading-relaxed text-white/55">
          Le bandeau <em>pousse</em> ce contenu vers le bas au lieu de le recouvrir. Un bandeau en
          <code className="mx-1 font-mono text-white/70">position: fixed</code> masque le haut de la page et casse les
          ancres.
        </div>
      </Surface>
      <Note>
        Fermez le bandeau, puis rechargez la page : il ne revient pas. Cliquez ensuite sur « Publier une nouvelle
        annonce » : il revient, parce que la clé de mémorisation inclut l’identifiant. Une nouvelle annonce
        réapparaît, l’ancienne non — c’est toute la subtilité.
      </Note>
      <Note>
        Pas de <code className="mx-1 font-mono text-white/60">role="alert"</code> : le bandeau n’interrompt pas la
        lecture en cours. Une annonce d’urgence pour une promotion, c’est du bruit — et le jour où un message compte
        vraiment, plus personne ne l’écoute.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoMouvement
 * @do     demontrer_animations
 * @role   ui
 * @layer  ui
 * @human  Démos « mouvement » : composants animés (marquee, révélation, compteur, aimant) en situation.
 */
export const DEMOS_MOUVEMENT: Record<string, Demo> = {
  'magnetic-button': d({
    propos: 'Force et rayon au curseur — poussez-les au maximum pour voir pourquoi le plafond existe.',
    Rendu: DemoMagnetic,
    code: `<MagneticButton force={0.35} rayon={90}>
  Commencer <ArrowRight />
</MagneticButton>`,
  }),
  'text-reveal': d({
    propos: 'Rejouable, décalage réglable — et la phrase reste copiable en un seul morceau.',
    Rendu: DemoTextReveal,
    code: `<h1>
  <TextReveal texte="Chaque mot arrive à son tour." decalage={55} />
</h1>`,
  }),
  'tilt-card': d({
    propos: 'Trois cartes, angle réglable jusqu’à 18° — pour voir où ça devient illisible.',
    Rendu: DemoTilt,
    code: `<TiltCard angle={6} reflet>
  <div className="p-5">
    <h4>Sauvegarde</h4>
    <p>Vérifiée chaque nuit.</p>
  </div>
</TiltCard>`,
  }),
  'sticky-stack': d({
    propos: 'Faites défiler — trois cartes qui s’empilent, sans une ligne de JavaScript.',
    Rendu: DemoStickyStack,
    code: `<StickyStack
  depart={96} decalage={18}
  cartes={[
    { cle: '1', contenu: <Carte n="01" titre="Écrire" /> },
    { cle: '2', contenu: <Carte n="02" titre="Vérifier" /> },
  ]}
/>`,
  }),
  'announcement-bar': d({
    propos: 'Fermez, rechargez : il ne revient pas. Publiez-en une nouvelle : il revient.',
    Rendu: DemoAnnouncement,
    code: `{/* l'identifiant fait la cle de memorisation :
    une NOUVELLE annonce reapparait, l'ancienne non */}
<AnnouncementBar id="v4-sortie" ton="accent"
  action={<a href="/journal">En savoir plus</a>}>
  La version 4 est disponible.
</AnnouncementBar>`,
  }),
};
