/*
 * @id     cmscore.lib_reading_time
 * @do     estimer_temps_lecture
 * @role   donnee
 * @layer  outil
 * @human  Estime le temps de lecture d'un contenu HTML (≈ 200 mots/minute), pour l'afficher sur les articles.
 */
export function readingTime(html: string, wordsPerMinute = 200): number {
  const text = String(html || '').replace(/<[^>]+>/g, ' ');
  const words = (text.match(/\S+/g) || []).length;
  return Math.max(1, Math.round(words / wordsPerMinute));
}
