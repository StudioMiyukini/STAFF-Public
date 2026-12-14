/*
 * @id     cmscore.pages_media
 * @do     media_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Media ».
 */
import { MediaGrid } from '@/components/MediaPicker';

export function MediaPage() {
  return (
    <>
      <div className="topbar-row">
        <div><h1>Médias</h1><p>Importe et gère les images réutilisables (galeries, carrousels, logo, contenu…).</p></div>
      </div>
      <div className="card">
        <MediaGrid allowDelete allowAlt />
      </div>
      <p className="hint">
        Astuce : depuis n'importe quel champ image du builder ou du thème, clique « 📁 Bibliothèque » pour choisir un fichier importé ici.
      </p>
      <p className="hint">
        Le bouton <strong>ALT</strong> renseigne le texte alternatif d'une image — lu par les lecteurs
        d'écran et pris en compte par les moteurs de recherche. Un bouton en rouge signale une image
        qui n'en a pas encore.
      </p>
    </>
  );
}
