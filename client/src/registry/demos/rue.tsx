import { useEffect, useRef, useState } from 'react';
import {
  UrbanButton, UrbanChevrons, UrbanNumber, UrbanPanel, UrbanStage, UrbanSticker, UrbanTape,
  type TeinteUrbaine,
} from '@/registry/components/urban-kit';
import { GlitchPanel, GlitchRedacted, GlitchText } from '@/registry/components/glitch-kit';
import { HudCombo, HudGauge, HudKey, HudSkillBar } from '@/registry/components/hud-kit';
import { Barre, BoutonDemo, Case, Curseur, Note, Pile, Segmente, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */
/* urban-kit                                                                   */
/* -------------------------------------------------------------------------- */

const TEINTES_URB: readonly { valeur: TeinteUrbaine }[] = [
  { valeur: 'citron' }, { valeur: 'magenta' }, { valeur: 'cyan' },
  { valeur: 'orange' }, { valeur: 'beton' }, { valeur: 'encre' },
];

function DemoUrban() {
  const [teinte, setTeinte] = useState<TeinteUrbaine>('citron');
  const [biais, setBiais] = useState(22);
  const [trait, setTrait] = useState(3);

  return (
    <Pile>
      <Barre>
        <Segmente libelle="Teinte" valeur={teinte} onChange={setTeinte} options={TEINTES_URB} />
        <Curseur libelle="Biais" valeur={biais} min={0} max={48} pas={2} suffixe="px" onChange={setBiais} />
        <Curseur libelle="Trait" valeur={trait} min={0} max={10} suffixe="px" onChange={setTrait} />
      </Barre>

      <Surface sansPadding>
        <UrbanStage className="p-5 sm:p-8">
          <UrbanTape teinte={teinte}>secteur 07 — accès réglementé</UrbanTape>

          <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.2fr]">
            <div className="flex flex-col items-start gap-4">
              <UrbanNumber valeur="07" legende="secteur" teinte={teinte} taille={110} />
              <div className="flex flex-wrap gap-3">
                <UrbanSticker teinte="magenta" angle={-6}>neuf</UrbanSticker>
                <UrbanSticker teinte="cyan" angle={4}>vérifié</UrbanSticker>
                <UrbanSticker teinte="orange" angle={-2}>urgent</UrbanSticker>
              </div>
              <UrbanChevrons teinte={teinte} className="w-full" />
            </div>

            <div className="grid gap-4">
              <UrbanPanel titre="Avis de passage" teinte="beton" biais={biais} trait={trait} contour="#f5e14c">
                <p>
                  Le contour suit la coupe sur tout le pourtour, angles compris. C’est là l’essentiel :
                  <code className="mx-1 font-mono text-[12px]">clip-path</code> rogne la bordure avec le reste, donc une
                  seule boîte perdrait son trait sur les biseaux. Il en faut deux, la première étant le trait.
                </p>
                <p className="mt-3">
                  Mettez le trait à 0 : le panneau redevient une forme sans contour — exactement ce qu’on obtient
                  naïvement.
                </p>
              </UrbanPanel>

              <UrbanPanel titre="Consigne" teinte="encre" biais={biais} trait={trait} contour="#d8d5cc">
                <p>Ne pas franchir la ligne. Signaler toute anomalie au poste 12.</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <UrbanButton teinte={teinte} taille="petit">Signaler</UrbanButton>
                  <UrbanButton teinte="beton" taille="petit" fleche={false}>Plus tard</UrbanButton>
                  <UrbanButton teinte="beton" taille="petit" fleche={false} disabled>Archivé</UrbanButton>
                </div>
              </UrbanPanel>
            </div>
          </div>
        </UrbanStage>
      </Surface>

      <Note>
        Descendez le trait à 0 et remontez-le : le contour n’apparaît que parce qu’il est une <em>couche à part</em>,
        découpée comme le fond et posée dessous. C’est le seul moyen d’avoir un panneau à coins coupés qui garde son
        trait — et ça vaut pour n’importe quelle forme en <code className="mx-1 font-mono text-white/60">clip-path</code>.
      </Note>
      <Note>
        Le contour est noir par défaut, ce qui suppose une page claire. Sur ce mur sombre il serait invisible, et la
        coupe qu’il souligne disparaîtrait avec lui — les deux panneaux le forcent donc en citron et en béton. Un
        composant ne peut pas savoir ce qu’il y a derrière lui.
      </Note>
      <Note>
        Le libellé des boutons se redresse d’une inclinaison inverse à celle de la boîte. Sans elle il pencherait de
        neuf degrés avec le reste, ce qui se lit nettement moins vite. Tout ce style tient aux capitales et à
        l’italique : les composants les réservent aux étiquettes courtes et laissent le texte courant en bas de casse,
        parce que des capitales espacées suppriment la silhouette des mots.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* glitch-kit                                                                  */
/* -------------------------------------------------------------------------- */

function DemoGlitch() {
  const [anime, setAnime] = useState(false);
  const [decalage, setDecalage] = useState(2);
  const [balayage, setBalayage] = useState(true);
  const [devoile, setDevoile] = useState(false);

  return (
    <Pile>
      <Barre>
        <Case libelle="Animer le dédoublement" actif={anime} onChange={setAnime} />
        <Case libelle="Balayage" actif={balayage} onChange={setBalayage} />
        <Curseur libelle="Décalage" valeur={decalage} min={0} max={8} suffixe="px" onChange={setDecalage} />
      </Barre>

      <GlitchPanel balayage={balayage} className="rounded-xl p-8 sm:p-12">
        <div className="text-center">
          <p className="text-[clamp(1.8rem,6vw,3.4rem)] font-extrabold uppercase italic leading-none tracking-wide">
            <GlitchText anime={anime} decalage={decalage}>Signal perdu</GlitchText>
          </p>
          <p className="mt-4 text-[13px] uppercase tracking-[0.28em] text-white/45">
            <GlitchText anime={anime} decalage={Math.max(1, decalage - 1)} couleurs={['#5cffb1', '#ff6b1f']}>
              transmission interrompue
            </GlitchText>
          </p>

          <div className="mx-auto mt-8 max-w-md text-left">
            <p className="font-mono text-[12.5px] leading-relaxed">
              <span className="text-white/40">&gt; identité : </span>
              <GlitchRedacted visible={devoile}>agent 12 — secteur 07</GlitchRedacted>
              <br />
              <span className="text-white/40">&gt; dernier contact : </span>
              <GlitchRedacted visible={devoile}>il y a 4 heures</GlitchRedacted>
            </p>
            <BoutonDemo className="mt-4" onClick={() => setDevoile((v) => !v)}>
              {devoile ? 'Masquer' : 'Déchiffrer'}
            </BoutonDemo>
          </div>
        </div>
      </GlitchPanel>

      <Note>
        Sélectionnez le titre à la souris : vous n’attrapez qu’un seul exemplaire du texte. Les copies décalées sont
        des pseudo-éléments, le texte réel est au-dessus dans sa couleur normale — la lisibilité ne dépend donc pas de
        l’effet, et un lecteur d’écran n’entend le titre qu’une fois.
      </Note>
      <Note>
        L’animation est <strong className="text-white/80">désactivée par défaut</strong>. Statique, un dédoublement est
        décoratif ; animé, c’est un clignotement à fort contraste — ce que les critères d’accessibilité limitent à
        trois par seconde pour cause de risque de crise, et une gêne connue en cas de migraine. Cochez la case : le
        cycle dure cinq à sept secondes avec deux sauts brefs, et <code className="mx-1 font-mono text-white/60">prefers-reduced-motion</code>
        le fige en gardant le décalage.
      </Note>
      <Note>
        Le texte brouillé n’est pas remplacé par du bruit : le bruit est marqué décoratif et le contenu réel reste
        annoncé. « Déchiffrer » ne fait qu’échanger l’affichage — l’information était là pour qui écoute.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* hud-kit                                                                     */
/* -------------------------------------------------------------------------- */

function DemoHud() {
  const [energie, setEnergie] = useState(68);
  const [combo, setCombo] = useState(47);
  const [enCombat, setEnCombat] = useState(false);
  const minuteur = useRef<number | null>(null);

  // Une boucle qui simule le combat : c'est le seul moyen de montrer que les
  // jauges et les anneaux tiennent quand les valeurs bougent vraiment.
  useEffect(() => {
    if (!enCombat) {
      if (minuteur.current) window.clearInterval(minuteur.current);
      return;
    }
    minuteur.current = window.setInterval(() => {
      setCombo((c) => (c > 120 ? 0 : c + Math.floor(1 + Math.abs(Math.sin(c)) * 3)));
      setEnergie((e) => (e > 96 ? 12 : e + 4));
    }, 320);
    return () => { if (minuteur.current) window.clearInterval(minuteur.current); };
  }, [enCombat]);

  return (
    <Pile>
      <Barre>
        <Case libelle="Simuler un combat" actif={enCombat} onChange={setEnCombat} />
        <Curseur libelle="Énergie" valeur={energie} min={0} max={100} onChange={setEnergie} />
        <Curseur libelle="Enchaînement" valeur={combo} min={0} max={999} onChange={setCombo} />
      </Barre>

      <Surface sansPadding>
        <div className="p-6 sm:p-10" style={{ background: 'radial-gradient(90% 80% at 50% 0%, #22222e, #131318)' }}>
          <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr]">
            <div className="grid content-start gap-5">
              <HudGauge valeur={energie} libelle="Énergie" teinte="citron" />
              <HudGauge valeur={38} libelle="Vitalité" teinte="magenta" />
              <HudGauge valeur={91} libelle="Charge spéciale" teinte="menthe" segments={false} />

              <p className="mt-1 text-[12.5px] leading-relaxed text-white/45">
                Poussez l’énergie de 3 à 97 : la pente du biseau ne change pas. Le
                <code className="mx-1 font-mono">clip-path</code> est porté par le conteneur, pas par le remplissage —
                l’incliner lui-même ferait varier l’angle avec la longueur.
              </p>
            </div>

            <div className="grid content-start gap-7">
              <HudCombo valeur={combo} />
              <HudSkillBar
                aptitudes={[
                  { cle: 'esquive', libelle: 'Esquive', touche: 'Espace', valeur: 100, teinte: 'cyan' },
                  { cle: 'riposte', libelle: 'Riposte', touche: 'E', valeur: 72, teinte: 'citron' },
                  { cle: 'ultime', libelle: 'Ultime', touche: 'Q', valeur: 34, teinte: 'magenta' },
                  { cle: 'relais', libelle: 'Relais', touche: 'R', valeur: 8, teinte: 'orange' },
                ]}
              />
              <p className="text-[12.5px] leading-relaxed text-white/45">
                Appuyez sur <HudKey>E</HudKey> — ou plutôt : remarquez que c’est un vrai
                <code className="mx-1 font-mono">&lt;kbd&gt;</code>, pas un div stylé. Une touche d’invite est du texte
                de touche, et le dire à la machine ne coûte rien.
              </p>
            </div>
          </div>
        </div>
      </Surface>

      <Note>
        Lancez la simulation : les valeurs changent trois fois par seconde. Les jauges et les anneaux exposent leur
        valeur — donc interrogeables à la demande — mais <strong className="text-white/80">rien n’est poli</strong> :
        aucune zone <code className="mx-1 font-mono text-white/60">aria-live</code>, aucune annonce automatique. Un HUD
        qui parle en continu couvre tout le reste et devient inutilisable.
      </Note>
      <Note>
        Le compteur d’enchaînement porte son libellé sur la valeur entière — « 47 coups » — et non sur le chiffre seul.
        L’anneau, lui, est un <code className="mx-1 font-mono text-white/60">conic-gradient</code> masqué en couronne :
        la valeur est dans l’angle, il n’y a aucun trait à calculer et aucun SVG à charger.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoRue
 * @do     demontrer_kits_urbains
 * @role   ui
 * @layer  ui
 * @human  Démos « rue » : kits au style urbain/brut (urban, brutalist, glitch) en situation.
 */
export const DEMOS_RUE: Record<string, Demo> = {
  'urban-kit': d({
    propos: 'Biais et épaisseur du trait au curseur — mettez le trait à 0 pour voir le contour disparaître.',
    Rendu: DemoUrban,
    code: `<UrbanStage className="p-8">
  <UrbanTape teinte="citron">secteur 07 — accès réglementé</UrbanTape>

  <UrbanNumber valeur="07" legende="secteur" taille={110} />
  <UrbanSticker teinte="magenta" angle={-6}>neuf</UrbanSticker>

  {/* biais = longueur du coin rabattu ; trait = epaisseur du contour */}
  <UrbanPanel titre="Avis de passage" teinte="beton" biais={22} trait={3}>
    <p>Le contour suit la coupe, angles compris.</p>
    <UrbanButton teinte="citron">Signaler</UrbanButton>
  </UrbanPanel>
</UrbanStage>`,
  }),

  'glitch-kit': d({
    propos: 'Le dédoublement, statique par défaut — et le texte brouillé qui reste lisible pour qui écoute.',
    Rendu: DemoGlitch,
    code: `<GlitchPanel balayage>
  <h1>
    {/* anime est FAUX par defaut : voir la note sur la photosensibilite */}
    <GlitchText decalage={2}>Signal perdu</GlitchText>
  </h1>

  {/* le bruit est decoratif, le contenu reel reste annonce */}
  <GlitchRedacted visible={devoile}>agent 12 — secteur 07</GlitchRedacted>
</GlitchPanel>`,
  }),

  'hud-kit': d({
    propos: 'Une simulation de combat : les valeurs bougent trois fois par seconde et rien ne se déforme.',
    Rendu: DemoHud,
    code: `<HudGauge valeur={energie} libelle="Énergie" teinte="citron" />
<HudCombo valeur={combo} />

<HudSkillBar aptitudes={[
  { cle: 'esquive', libelle: 'Esquive', touche: 'Espace', valeur: 100, teinte: 'cyan' },
  { cle: 'ultime', libelle: 'Ultime', touche: 'Q', valeur: 34, teinte: 'magenta' },
]} />

Appuyez sur <HudKey>E</HudKey>`,
  }),
};
