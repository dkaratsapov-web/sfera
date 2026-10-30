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
      <div class="sitemap__find">
        <input type="search" id="smQ" placeholder="Найти страницу — например, «склад» или «Дмитров»"
               autocomplete="off" aria-label="Поиск по страницам сайта" />
        <span class="sitemap__found" id="smN" hidden></span>
      </div>
      <p class="sitemap__none" id="smNone" hidden>Ничего не нашлось. Попробуйте одно слово —
      например, «ГПЗУ», «склад» или название округа.</p>
      ${blocks}
    </div></section>
  </main>`;

  /* Поиск по списку: 162 строки глазами не просмотреть, а меню на сайте
     до отдельного округа или процедуры не ведёт. Фильтр простой, по
     подстроке — для списка такой длины этого достаточно, и он работает
     на статике, без запросов. */
  const finder = `<script>
(function () {
  var q = document.getElementById('smQ');
  if (!q) return;
  var groups = [].slice.call(document.querySelectorAll('.sitemap__group'));
  var items = groups.map(function (g) {
    return {
      box: g,
      title: (g.querySelector('.sitemap__title') || {}).textContent || '',
      count: g.querySelector('.sitemap__title i'),
      links: [].slice.call(g.querySelectorAll('.sitemap__list li')).map(function (li) {
        return { li: li, text: (li.textContent || '').toLowerCase().replace(/ё/g, 'е') };
      })
    };
  });
  var num = document.getElementById('smN');
  var none = document.getElementById('smNone');

  function run() {
    var v = q.value.trim().toLowerCase().replace(/ё/g, 'е');
    var found = 0;
    items.forEach(function (g) {
      var vis = 0;
      // Совпадение в названии раздела показывает его целиком: человек
      // ищет «услуги» и ждёт список услуг, а не пустой заголовок.
      var byTitle = v && g.title.toLowerCase().replace(/ё/g, 'е').indexOf(v) >= 0;
      g.links.forEach(function (l) {
        var ok = !v || byTitle || l.text.indexOf(v) >= 0;
        l.li.hidden = !ok;
        if (ok) vis++;
      });
      g.box.hidden = v && !vis;
      if (g.count) g.count.textContent = v ? vis : g.links.length;
      found += vis;
    });
    if (num) {
      num.hidden = !v;
      num.textContent = v ? (found + ' ' + (found % 10 === 1 && found % 100 !== 11 ? 'страница'
        : (found % 10 >= 2 && found % 10 <= 4 && (found % 100 < 10 || found % 100 >= 20)
           ? 'страницы' : 'страниц'))) : '';
    }
    if (none) none.hidden = !(v && !found);
  }

  q.addEventListener('input', run);
  // Escape очищает поле: иначе из отфильтрованного списка не выбраться,
  // не стирая запрос вручную.
  q.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { q.value = ''; run(); }
  });
})();
<\/script>`;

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

  return <div dangerouslySetInnerHTML={{ __html: header + '\n' + main + '\n' + footer + '\n' + system + jsonld + finder }} />;
}
