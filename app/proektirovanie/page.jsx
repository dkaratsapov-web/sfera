import { clampTitle, clampDesc } from '../../lib/seoClamp';
import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd, orgJsonLd, TYPES_CONTACT } from '../../lib/getBlocks';
import { getGeoPages } from '../../lib/geoProjectPage';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

// Направления проектирования. У готовых страниц указан href, остальные пока
// ведут на форму заявки — по мере готовности просто добавляем ссылку.
const TYPES = [
  { t: 'Магазин', href: '/proektirovanie/magazina/', img: '/assets/types/magazin.webp?v=3', g1: '#3a47ff', g2: '#7c4dff', d: 'Торговые здания и павильоны: планировка зала, зона разгрузки, витрины, пожарные и санитарные требования.' },
  { t: 'Склад и логистика', href: '/proektirovanie/sklada/', img: '/assets/types/sklad.webp?v=3', g1: '#ff7a18', g2: '#ff5a1f', d: 'Складские и логистические комплексы: стеллажное хранение, пожаротушение, доки и подъездные пути.' },
  { t: 'Ангар', href: '/proektirovanie/angara/', img: '/assets/types/angar.webp?v=1', g1: '#5b6cff', g2: '#2b36ff', d: 'Быстровозводимые здания под хранение техники, зерна и материалов: каркас или арка, снеговые нагрузки, фундаменты.' },
  { t: 'Быстровозводимое здание', href: '/proektirovanie/bystrovozvodimyh-zdaniy/', img: '/assets/types/angar.webp?v=1', g1: '#2b36ff', g2: '#11163a', d: 'Здания из металлоконструкций (ЛМК/ЛСТК) и сэндвич-панелей: оптимизация КМ, фундаменты, огнезащита и РНС.' },
  { t: 'Производство', href: '/proektirovanie/proizvodstva/', img: '/assets/types/proizvodstvo.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'Промышленное проектирование предприятий и цехов: технологический раздел, нагрузки от оборудования, СЗЗ.' },
  { t: 'Цех', href: '/proektirovanie/ceha/', img: '/assets/types/ceh.webp?v=1', g1: '#ff5a1f', g2: '#e8480f', d: 'Производственные цеха под конкретный процесс: планировка оборудования, высота под кран, вентиляция и категорирование.' },
  { t: 'Завод', href: '/proektirovanie/zavoda/', img: '/assets/types/zavod.webp?v=1', g1: '#11c2a7', g2: '#11163a', d: 'Промышленные площадки целиком: генплан, корпуса и склады, инженерная инфраструктура, СЗЗ и очередность строительства.' },
  { t: 'Автосервис', href: '/proektirovanie/avtoservisa/', img: '/assets/types/avtoservis.webp?v=3', g1: '#e8480f', g2: '#7c4dff', d: 'Автосервисы, автосалоны и объекты дорожного сервиса: посты, подъёмники, очистные сооружения.' },
  { t: 'Автомойка и МСО', href: '/proektirovanie/avtomoyki/', img: '/assets/types/avtoservis.webp?v=3', g1: '#3a47ff', g2: '#11c2a7', d: 'Автомойки и мойки самообслуживания: оборотное водоснабжение, ЛОС, СЗЗ, накопитель и примыкание к дороге.' },
  { t: 'СТО', href: '/proektirovanie/sto/', img: '/assets/types/sto.webp?v=1', g1: '#e8480f', g2: '#7c4dff', d: 'Станции техобслуживания: расчёт числа постов, подъёмники и канавы, вентиляция с отсосом, очистные сооружения.' },
  { t: 'Административное здание', href: '/proektirovanie/administrativnogo-zdaniya/', img: '/assets/types/admin.webp?v=3', g1: '#2b36ff', g2: '#11163a', d: 'Офисно-административные центры: гибкие планировки, инженерия, входные группы и парковка.' },
  { t: 'Отель', href: '/proektirovanie/otelya/', img: '/assets/types/otel.webp?v=3', g1: '#ff5a1f', g2: '#2b36ff', d: 'Гостиницы и отели: номерной фонд, зоны обслуживания, требования пожарной безопасности и доступности.' },
  { t: 'Медцентр', href: '/proektirovanie/medcentra/', img: '/assets/types/medcentr.webp?v=1', g1: '#11c2a7', g2: '#2b36ff', d: 'Клиники и медцентры: планировка под лицензируемые работы, разделение потоков, вентиляция по кабинетам.' },
  { t: 'Спорткомплекс', href: '/proektirovanie/sportkompleksa/', img: '/assets/types/sport.webp?v=1', g1: '#3a47ff', g2: '#11163a', d: 'ФОКи, залы и бассейны: габариты под виды спорта, большие пролёты, раздевалки по пропускной способности.' },
];

export const metadata = {
  title: clampTitle('Проектирование коммерческих объектов под ключ — Сфера'),
  description: clampDesc('Проектирование коммерческой недвижимости под ключ по направлениям: магазины, склады, производственные здания, автосервисы, административные центры и отели. Полный цикл — от анализа участка до получения разрешения на строительство. Срок — от 15 дней.'),
  alternates: { canonical: '/proektirovanie/' },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/proektirovanie/', siteName: 'СФЕРА',
    title: 'Проектирование коммерческих объектов под ключ — Сфера',
    description: 'Направления проектирования: магазины, склады, производства, автосервисы, административные здания и отели. Полный цикл до получения РНС.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function DesignHubPage() {
  // Ссылки на гео-страницы: без входящих ссылок они годами ждут обхода.
  const geoLinks = getGeoPages()
    .map((g) => `<a href="/proektirovanie/${g.slug}/">${g.city}</a>`)
    .join(' · ');

  const cards = TYPES.map((x) => {
    const media = `<div class="type-card__photo" style="--g1:${x.g1};--g2:${x.g2}"><img decoding="async" src="${x.img}" alt="Проектирование: ${esc(x.t)}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" /></div>
        <div class="type-card__body"><h2>${esc(x.t)}</h2><p>${esc(x.d)}</p></div>
        <span class="type-card__arrow">→</span>`;
    return x.href
      ? `<a class="type-card" href="${x.href}" aria-label="Проектирование: ${esc(x.t)}">${media}</a>`
      : `<article class="type-card" data-lead-open data-lead-title="${esc(x.t)} — проектирование под ключ" data-lead-sub="Оставьте заявку — перезвоним за 15 минут и бесплатно проконсультируем" role="button" tabindex="0" aria-label="Оставить заявку: ${esc(x.t)}">${media}</article>`;
  }).join('');

  const main = `<main>
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Проектирование</nav>
      <h1 class="h2">Проектирование коммерческих объектов под ключ</h1>
      <p class="section__desc">Полный цикл по каждому направлению: анализ участка и ГПЗУ, изыскания, технические условия, проектная и рабочая документация, согласования и <a href="/razreshenie-na-stroitelstvo/">получение разрешения на строительство</a>. Выберите тип объекта — расскажем, что входит в проект, сколько это занимает и от чего зависит стоимость.</p>
    </div></section>

    <section class="section" style="padding-top:0"><div class="container">
      <div class="types">${cards}</div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Вашего объекта нет в списке? — <b>расскажите о нём, подберём решение</b></p>
          <form class="types__form form" data-form="design-hub">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Проверить участок и рассчитать проект</button>
            <label class="consent consent--full"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section section--mist"><div class="container">
      <div class="section__head"><h2 class="h2">Проектируем по округам Московской области</h2><p class="section__desc">У каждого округа своя специфика: где-то решает приаэродромная территория, где-то грунты, где-то нормативная парковка. На странице округа — что проверить на участке до проектирования.</p></div>
      <p class="section__desc">${geoLinks}</p>
    </div></section>

    <section class="section seo"><div class="container">
      <h2 class="seo__title">Что входит в проектирование под ключ</h2>
      <p>«Сфера» ведёт объект от идеи до ввода в эксплуатацию: проверяем участок и ВРИ, получаем <a href="/articles/gpzu-gradostroitelnyy-plan/">ГПЗУ</a>, организуем <a href="/articles/inzhenernye-izyskaniya/">инженерные изыскания</a> и <a href="/articles/tehnicheskie-usloviya-na-podklyuchenie/">технические условия</a>, разрабатываем проектную и рабочую документацию, проходим <a href="/articles/ekspertiza-proektnoy-dokumentacii/">экспертизу</a> и согласования, получаем разрешение и сопровождаем стройку до <a href="/articles/razreshenie-na-vvod-v-ekspluataciyu/">ввода объекта в эксплуатацию</a>.</p>
      <p>Реализованные объекты — в разделе <a href="/proekty/">проекты и кейсы</a>. Как устроен процесс, разбираем в <a href="/articles/">полезных статьях</a>.</p>
    </div></section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': DOMAIN + 'proektirovanie/',
      name: metadata.title, description: metadata.description, url: DOMAIN + 'proektirovanie/', inLanguage: 'ru-RU'
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', numberOfItems: TYPES.length,
      itemListElement: TYPES.map((x, i) => ({
        '@type': 'ListItem', position: i + 1, name: 'Проектирование: ' + x.t,
        url: DOMAIN.replace(/\/$/, '') + (x.href || '/proektirovanie/')
      }))
    }) + '</script>' +
    orgJsonLd() +
    breadcrumbJsonLd([{ name: 'Главная', path: '/' }, { name: 'Проектирование', path: '/proektirovanie/' }]);

  const html = renderHeader(readJSON('header.json')) + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) +
    renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
