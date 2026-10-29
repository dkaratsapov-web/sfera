import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter } from '../../lib/getBlocks';
import { renderQuiz } from '../../lib/getQuiz';
import { getSiteSections } from '../../lib/siteMap';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const PATH = 'karta-sayta/';

function readJSON(p) { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8')); }
function readFile(p) { return fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'); }
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const metadata = {
  title: 'Карта сайта — все страницы проектной компании «Сфера»',
  description: 'Все разделы сайта в одном списке: разрешение на строительство по типам объектов и городам, проектирование по округам Московской области, услуги и процедуры, реализованные проекты и статьи.',
  alternates: { canonical: '/' + PATH },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/' + PATH, siteName: 'СФЕРА',
    title: 'Карта сайта — «Сфера»',
    description: 'Все страницы сайта одним списком: разрешения, проектирование, услуги, проекты и статьи.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function Page() {
  const sections = getSiteSections();
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());
  const total = sections.reduce((n, s) => n + s.links.length, 0);

  const blocks = sections.map((s) => `<section class="sitemap__group">
        <h2 class="sitemap__title">${esc(s.title)} <i>${s.links.length}</i></h2>
        ${s.note ? `<p class="sitemap__note">${esc(s.note)}</p>` : ''}
        <ul class="sitemap__list">
          ${s.links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.t)}</a></li>`).join('\n          ')}
        </ul>
      </section>`).join('\n      ');

  const main = `<main>
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Карта сайта</nav>
      <h1 class="h1">Карта сайта</h1>
      <p class="section__desc">Все страницы сайта одним списком — ${total} адресов. Если ищете что-то
      конкретное, этот список быстрее меню: здесь видно сразу всё, включая страницы по отдельным
      округам и процедурам.</p>
    </div></section>

    <section class="section" style="padding-top:0"><div class="container">
      ${blocks}
    </div></section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: 'Карта сайта', url: DOMAIN + PATH,
      description: metadata.description,
      isPartOf: { '@type': 'WebSite', name: 'СФЕРА', url: DOMAIN }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Карта сайта', item: DOMAIN + PATH }
      ]
    }) + '</script>';

  return <div dangerouslySetInnerHTML={{ __html: header + '\n' + main + '\n' + footer + '\n' + system + jsonld }} />;
}
