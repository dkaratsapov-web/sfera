import fs from 'fs';
import path from 'path';
import { getAllArticles, articleCover } from '../../lib/getArticles';
import { renderHeader, renderFooter } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

export const metadata = {
  title: 'Статьи о проектировании и получении РНС — СФЕРА',
  description: 'Полезные статьи о проектировании коммерческой недвижимости и получении разрешения на строительство (РНС): инструкции по РНС, состав проектной документации, анализ участка, типы объектов, сопровождение строительства.',
  keywords: 'разрешение на строительство, получение РНС, проектирование коммерческой недвижимости, проектная документация, анализ земельного участка, типы коммерческих объектов, сопровождение строительства',
  alternates: { canonical: '/articles/' },
  openGraph: { type: 'website', locale: 'ru_RU', url: '/articles/', siteName: 'СФЕРА', title: 'Статьи о проектировании и получении РНС — СФЕРА', description: 'Инструкции по РНС, состав документации, анализ участка, типы объектов, сопровождение строительства.', images: ['/og.png?v=2'] },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

const DOMAIN = 'https://проектирование-под-ключ.рф/';

export default function ArticlesPage() {
  const arts = getAllArticles();
  const cards = arts.map((a) => {
    const c = articleCover(a);
    const img = c.cover ? '<img class="article-card__img" src="' + c.cover + '" alt="' + esc(a.title) + '" width="640" height="360" loading="lazy" decoding="async" />' : '';
    // Ключи для поиска: заголовок, описание и keywords из фронтматтера.
    // Ё приводим к Е, чтобы «учет» находил «учёт», а поиск не зависел от раскладки привычек.
    const kw = [a.title, a.description, a.keywords, a.category]
      .filter(Boolean).join(' ').toLowerCase().replace(/ё/g, 'е');
    return '<a class="article-card" data-cat="' + esc(a.category) + '" data-kw="' + esc(kw) + '" href="/articles/' + a.slug + '/">' +
      '<div class="article-card__cover" style="--g1:' + c.g1 + ';--g2:' + c.g2 + '">' + img + '<span class="article-card__cat">' + esc(a.category) + '</span></div>' +
      '<div class="article-card__body"><h2>' + esc(a.title) + '</h2><p>' + esc(a.description) + '</p><span class="article-card__more">Читать статью →</span></div>' +
      '</a>';
  }).join('');

  // Фильтры по направлениям: порядок задаём вручную, счётчики считаются сами.
  const CAT_ORDER = ['Разрешение на строительство', 'Проектирование', 'Анализ участка',
                     'Сопровождение', 'Типы объектов', 'Легализация'];
  const counts = arts.reduce((acc, a) => { acc[a.category] = (acc[a.category] || 0) + 1; return acc; }, {});
  const cats = CAT_ORDER.filter((c) => counts[c]).concat(
    Object.keys(counts).filter((c) => !CAT_ORDER.includes(c)));
  const filters =
    '<div class="art-bar">' +
    '<div class="art-filters" role="tablist" aria-label="Направления">' +
    '<button type="button" class="art-filter is-active" role="tab" aria-selected="true" data-cat="all">Все<b>' + arts.length + '</b></button>' +
    cats.map((c) => '<button type="button" class="art-filter" role="tab" aria-selected="false" data-cat="' +
      esc(c) + '">' + esc(c) + '<b>' + counts[c] + '</b></button>').join('') +
    '</div>' +
    // Поиск по заголовкам, описаниям и ключевым запросам статей — всё на клиенте,
    // сайт статический и без бэкенда.
    '<div class="art-search">' +
      '<svg class="art-search__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>' +
      '<input type="search" id="artSearch" placeholder="Поиск по статьям: ГПЗУ, экспертиза, склад…" aria-label="Поиск по статьям" autocomplete="off" />' +
      '<button type="button" class="art-search__clear" aria-label="Очистить" hidden>✕</button>' +
    '</div>' +
    '</div>';

  const main =
    '<main>' +
    '<section class="section page-head"><div class="container"><nav class="breadcrumbs"><a href="/">Главная</a> — Статьи</nav><h1 class="h2">Статьи о проектировании, участках и получении РНС</h1><p class="section__desc">Разбираем, как получить разрешение на строительство, как устроено проектирование коммерческой недвижимости, зачем нужен анализ участка и как сопровождается стройка до ввода в эксплуатацию.</p></div></section>' +
    '<section class="section" style="padding-top:0"><div class="container">' + filters +
      '<div class="articles-grid" id="articlesGrid">' + cards + '</div>' +
      '<p class="art-empty" hidden>Ничего не нашлось. Попробуйте другой запрос или снимите фильтр по направлению.</p></div></section>' +
    '<section class="section seo"><div class="container"><h2 class="seo__title">Проектирование коммерческой недвижимости и получение РНС под ключ</h2><p>«Сфера» — проектная компания полного цикла: проектирование промышленных, складских, торговых и административных объектов, разработка проектной документации, сопровождение <a href="/razreshenie-na-stroitelstvo/">получения разрешения на строительство (РНС)</a> и ввода объекта в эксплуатацию. Москва, Московская область и другие регионы. Срок проекта — от 15 дней.</p><p>Получение РНС по городам: <a href="/razreshenie-na-stroitelstvo/v-klinu/">Клин</a>, <a href="/razreshenie-na-stroitelstvo/v-istre/">Истра</a>, <a href="/razreshenie-na-stroitelstvo/v-egorievske/">Егорьевск</a>, <a href="/razreshenie-na-stroitelstvo/v-kolyubakino/">Колюбакино</a>, <a href="/razreshenie-na-stroitelstvo/v-lyubertsah/">Люберцы</a>, <a href="/razreshenie-na-stroitelstvo/v-kashine/">Кашин</a>, <a href="/razreshenie-na-stroitelstvo/v-solnechnogorske/">Солнечногорск</a>, <a href="/razreshenie-na-stroitelstvo/v-chehove/">Чехов</a>, <a href="/razreshenie-na-stroitelstvo/v-dmitrove/">Дмитров</a>.</p><ul class="seo__tags"><li>проектирование коммерческой недвижимости под ключ</li><li>получение разрешения на строительство</li><li>как получить РНС</li><li>проектирование склада</li><li>проектирование магазина</li><li>проектирование производства</li><li>проектирование автосервиса</li><li>разработка проектной документации</li><li>анализ земельного участка</li><li>согласование строительства</li><li>авторский надзор</li><li>ввод объекта в эксплуатацию</li></ul></div></section>' +
    '</main>';

  // Разметка для поиска: раздел-блог, список статей и хлебные крошки
  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Blog', '@id': DOMAIN + 'articles/',
      name: 'Статьи о проектировании и получении РНС — СФЕРА',
      description: metadata.description, url: DOMAIN + 'articles/', inLanguage: 'ru-RU',
      publisher: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN, logo: { '@type': 'ImageObject', url: DOMAIN + 'favicon.png' } }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', itemListOrder: 'https://schema.org/ItemListOrderAscending',
      numberOfItems: arts.length,
      itemListElement: arts.map((a, i) => ({
        '@type': 'ListItem', position: i + 1, url: DOMAIN + 'articles/' + a.slug + '/', name: a.metaTitle || a.title
      }))
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Статьи', item: DOMAIN + 'articles/' }
      ]
    }) + '</script>';

  const html = renderHeader(readJSON('header.json')) + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) + renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
