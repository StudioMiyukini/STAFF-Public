/*
 * @id     cmscore.lib_json_script
 * @do     serialiser_json_pour_script
 * @role   securite
 * @layer  outil
 * @human  Sérialise une donnée en JSON sûr à injecter dans un <script> (JSON-LD) : aucun caractère ne permet d'en sortir.
 */

const ESCAPES: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/**
 * JSON.stringify puis échappement Unicode de < > & U+2028 U+2029.
 * Le résultat reste du JSON valide (JSON.parse rend la donnée d'origine),
 * mais ne contient plus de séquence `</script` ni `<!--`.
 */
export function jsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (c) => ESCAPES[c]);
}
