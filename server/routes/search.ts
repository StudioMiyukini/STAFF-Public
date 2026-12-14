/*
 * @id     cmscore.routes_search
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « search ».
 */
import { Router } from 'express';
import { sqlRaw } from '../db/client';
import { readFeatureFlags } from './settings';
import { TEXT_SEARCH_CONFIG } from '../env';
import { nowText } from '../lib/visibility';

// ─────────────────────────────────────────────────────────────────────────────
// Recherche plein texte — PostgreSQL natif (tsvector / tsquery).
//
// Aucune table d'index a maintenir : la recherche interroge directement le contenu
// publie. C'est la difference majeure avec l'ancienne implementation SQLite (FTS5),
// qui devait reconstruire un index a chaque changement de contenu et pouvait donc
// servir des resultats perimes.
//
// Pertinence :
//  - le titre est pondere « A », l'extrait « B », le corps « D » (ts_rank) ;
//  - le dernier mot saisi est traite comme un prefixe (« comptab » trouve
//    « comptabilite »), ce qui rend la recherche utilisable pendant la frappe ;
//  - ts_headline produit l'extrait surligne, avec des marqueurs de controle
//    remplaces par <mark> apres echappement HTML.
//
// Les index GIN correspondants sont crees par db/client.ts quand l'extension
// pg_trgm est disponible ; sans eux la recherche fonctionne, simplement plus lentement.
// ─────────────────────────────────────────────────────────────────────────────

const router = Router();

// Marqueurs de surlignage : octets de controle, impossibles a produire depuis le
// contenu (ils sont retires du texte indexe), donc aucune collision possible.
const HL_OPEN = String.fromCharCode(2);
const HL_CLOSE = String.fromCharCode(3);

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Construit une tsquery : mots combines en ET, le dernier en prefixe.
 * On passe par to_tsquery avec une chaine assainie plutot que par websearch_to_tsquery,
 * qui ne sait pas exprimer la recherche par prefixe.
 */
function buildTsQuery(q: string): string {
  const tokens = q.toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map(t => t.trim())
    .filter(Boolean)
    .slice(0, 8); // borne : une requete de 200 mots ne doit pas couter 200 fois plus cher
  if (!tokens.length) return '';
  return tokens.map((t, i) => (i === tokens.length - 1 ? `${t}:*` : t)).join(' & ');
}

/** Rend un extrait surligne (HTML sur) a partir de la sortie de ts_headline. */
function renderSnippet(snip: string, fallback: string): string {
  const raw = snip && snip.trim() ? snip : fallback;
  return escHtml(raw).split(HL_OPEN).join('<mark>').split(HL_CLOSE).join('</mark>');
}

// `$3` vaut 1 quand le blog est actif : la branche « articles » est alors incluse.
// Le HTML est retire a la volee (regexp_replace) pour ne pas indexer les balises.
const SEARCH_SQL = `
WITH q AS (SELECT to_tsquery($1, $2) AS query),
docs AS (
  SELECT CASE WHEN slug = 'accueil' THEN '/' ELSE '/' || slug END AS url,
         'Page' AS kind, title, excerpt,
         regexp_replace(COALESCE(content, ''), '<[^>]+>', ' ', 'g') AS body
    FROM pages
   WHERE published = 1 AND deleted_at = '' AND (publish_at = '' OR publish_at <= $4)
  UNION ALL
  SELECT '/blog/' || slug, 'Article', title, excerpt,
         regexp_replace(COALESCE(content, ''), '<[^>]+>', ' ', 'g')
    FROM posts
   WHERE published = 1 AND deleted_at = '' AND (publish_at = '' OR publish_at <= $4)
     AND $3 = 1
),
scored AS (
  SELECT d.*,
         setweight(to_tsvector($1, d.title), 'A')
      || setweight(to_tsvector($1, COALESCE(d.excerpt, '')), 'B')
      || setweight(to_tsvector($1, d.body), 'D') AS doc
    FROM docs d
)
SELECT url, kind, title, excerpt,
       ts_headline($1, body, (SELECT query FROM q),
         'StartSel=' || chr(2) || ', StopSel=' || chr(3) || ', MaxWords=30, MinWords=12, ShortWord=2, MaxFragments=1') AS snip,
       ts_rank(ARRAY[0.1, 0.2, 0.6, 1.0], doc, (SELECT query FROM q)) AS rank
  FROM scored
 WHERE doc @@ (SELECT query FROM q)
 ORDER BY rank DESC
 LIMIT 60
`;

interface Row { url: string; kind: string; title: string; excerpt: string; snip: string }

router.get('/api/public/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  if (q.length < 2) { res.json({ items: [], total: 0, page: 1, pageSize }); return; }

  const tsquery = buildTsQuery(q);
  if (!tsquery) { res.json({ items: [], total: 0, page, pageSize }); return; }

  let rows: Row[] = [];
  try {
    const blog = readFeatureFlags().blog ? 1 : 0;
    rows = (await sqlRaw(SEARCH_SQL, [TEXT_SEARCH_CONFIG, tsquery, blog, nowText()])).rows as Row[];
  } catch (err) {
    // Une tsquery malformee ou une configuration linguistique absente ne doit pas
    // renvoyer une 500 au visiteur : on repond « aucun resultat ».
    console.warn('[cms-core] recherche indisponible :', (err as Error).message);
    rows = [];
  }

  const items = rows.map(r => {
    const plain = r.snip ? r.snip.split(HL_OPEN).join('').split(HL_CLOSE).join('') : '';
    return {
      type: r.kind,
      title: r.title,
      excerpt: (plain || r.excerpt || '').slice(0, 220),
      snippet: renderSnippet(r.snip, r.excerpt || ''),
      url: r.url,
    };
  });

  res.json({ items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize });
});

export default router;
