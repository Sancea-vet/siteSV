/**
 * SanceaVet — sitemap.xml.
 *
 * Les pages publiques du site. Il listait aussi les articles du blog
 * (data/posts.json) : le blog est retiré le 19/12/2026, ses adresses
 * redirigent vers l'accueil (_redirects) et ne figurent plus ici.
 */

const SITE = 'https://sanceavet.fr';

const STATIC_PAGES = [
  { loc: '/', priority: '1.0', changefreq: 'weekly' },
  { loc: '/rendez-vous', priority: '0.9', changefreq: 'monthly' },
  { loc: '/equipe/adrien-le-leuch', priority: '0.8', changefreq: 'monthly' },
  { loc: '/equipe/maxime-bousses', priority: '0.8', changefreq: 'monthly' },
  { loc: '/equipe/lucie-lengelle', priority: '0.8', changefreq: 'monthly' },
  { loc: '/equipe/alexis-racine', priority: '0.8', changefreq: 'monthly' },
  { loc: '/equipe/anais-robin', priority: '0.8', changefreq: 'monthly' },
  { loc: '/referencement-veterinaire', priority: '0.7', changefreq: 'monthly' },
  { loc: '/mentions-legales', priority: '0.3', changefreq: 'yearly' },
  { loc: '/politique-confidentialite', priority: '0.3', changefreq: 'yearly' },
  { loc: '/conditions-generales-fonctionnement', priority: '0.3', changefreq: 'yearly' },
];

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function onRequest() {
  const entries = STATIC_PAGES.map((page) =>
    `  <url>\n` +
      `    <loc>${esc(SITE + page.loc)}</loc>\n` +
      `    <changefreq>${page.changefreq}</changefreq>\n` +
      `    <priority>${page.priority}</priority>\n` +
      `  </url>`
  );

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries.join('\n') +
    `\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
