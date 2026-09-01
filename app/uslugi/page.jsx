import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, TYPES_CONTACT } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');

// Кластер услуг-процедур. Пока закрыт от индексации и не входит в sitemap —
// страницы согласуются с клиентом по прямым ссылкам. Открывается снятием
// robots: { index: false } здесь и в lib/servicePage.js плюс добавлением
// адресов в app/sitemap.js и пункта меню в content/parts/header.json.
const GROUPS = [
  {
    title: 'До проектирования',
    sub: 'Исходные данные, без которых проект делать не на чем.',
    items: [
      { t: 'Получение ГПЗУ', href: '/uslugi/gpzu/', d: 'Что разрешено построить на участке: пятно застройки, высота, отступы, ограничения. И проверка, помещается ли в них ваш объект.' },
      { t: 'Технические условия', href: '/uslugi/tehnicheskie-usloviya/', d: 'Мощности и точки подключения к электричеству, воде, канализации, теплу и газу. Все организации ведём параллельно.' },
      { t: 'Инженерные изыскания', href: '/uslugi/inzhenernye-izyskaniya/', d: 'Геодезия, геология, экология: отчёты, по которым считаются фундаменты и проходит экспертиза.' },
      { t: 'Обследование зданий', href: '/uslugi/obsledovanie-zdaniy/', d: 'Фактическое состояние и несущая способность конструкций — если строите не с нуля, а перестраиваете.' }
    ]
  },
  {
    title: 'Согласования и разрешения',
    sub: 'Процедуры между готовым проектом и правом строить.',
    items: [
      { t: 'Экспертиза проектной документации', href: '/uslugi/ekspertiza/', d: 'Проверка обязательности, аудит комплекта до подачи и сопровождение до положительного заключения.' },
      { t: 'Разработка СТУ', href: '/uslugi/stu/', d: 'Если объект не укладывается в типовые нормы. Сначала считаем решение в нормах — часто оно дешевле.' },
      { t: 'Продление разрешения', href: '/uslugi/prodlenie-rns/', d: 'Продление срока и внесение изменений: смена застройщика, новые параметры объекта, корректировка решений.' },
      { t: 'Ввод в эксплуатацию', href: '/uslugi/vvod-v-ekspluataciyu/', d: 'Исполнительная документация, технический план, итоговая проверка, кадастровый учёт и регистрация права.' }
    ]
  },
  {
    title: 'Проблемные ситуации и управление',
    sub: 'Когда стройка уже идёт — или уже прошла не так.',
    items: [
      { t: 'Легализация самостроя', href: '/uslugi/legalizaciya-samostroya/', d: 'Узаконить построенное без разрешения — там, где это возможно. Начинаем с честной оценки перспектив.' },
      { t: 'Технический заказчик', href: '/uslugi/tehnicheskiy-zakazchik/', d: 'Организация стройки со стороны собственника: исходные данные, подрядчики, документы, ввод объекта.' }
    ]
  }
];

export const metadata = {
  title: 'Услуги проектной компании «Сфера» — процедуры от ГПЗУ до ввода в эксплуатацию',
  description: 'Отдельные услуги по объектам капитального строительства: получение ГПЗУ и технических условий, инженерные изыскания, обследование зданий, экспертиза, СТУ, продление разрешения, ввод в эксплуатацию, легализация самостроя, технический заказчик.',
  keywords: 'услуги проектной компании, получение ГПЗУ, технические условия, инженерные изыскания, экспертиза проектной документации, ввод в эксплуатацию, легализация самостроя, технический заказчик',
  alternates: { canonical: '/uslugi/' },
  robots: { index: false, follow: false },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/uslugi/', siteName: 'СФЕРА',
    title: 'Услуги проектной компании «Сфера»',
    description: 'Процедуры по объектам капитального строительства: от исходных данных до ввода в эксплуатацию.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function ServicesHubPage() {
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));

  const groups = GROUPS.map((g) => `
    <section class="section${g === GROUPS[1] ? ' section--mist' : ''}"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(g.title)}</h2><p class="section__desc">${esc(g.sub)}</p></div>
      <div class="stages">${g.items.map((x, i) => `<a class="stage" href="${x.href}" style="text-decoration:none;color:inherit">
        <span class="stage__num">${i + 1}</span><h3>${esc(x.t)} →</h3><p>${esc(x.d)}</p>
      </a>`).join('')}</div>
    </div></section>`).join('');

  const main = `<main>
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Услуги</nav>
      <h1 class="h2">Услуги: процедуры по объектам капитального строительства</h1>
      <p class="section__desc">Полный цикл мы ведём в разделах <a href="/proektirovanie/">проектирования</a> и <a href="/razreshenie-na-stroitelstvo/">получения разрешения на строительство</a>. Здесь — отдельные процедуры, которые можно заказать сами по себе: когда проект уже есть, когда нужен один недостающий документ или когда объект достался с проблемами.</p>
    </div></section>
    ${groups}
    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light">
        <h2 class="h2">Не понимаете, какая процедура вам нужна?</h2>
        <p class="section__desc">Расскажите про объект — разберём ситуацию и скажем, что нужно именно вам, в каком порядке и с какими сроками. Бесплатно.</p>
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Один звонок — <b>и понятный план по вашему объекту</b></p>
          <form class="types__form form" data-form="uslugi-hub">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Получить консультацию</button>
            <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>
  </main>`;

  const items = GROUPS.reduce((acc, g) => acc.concat(g.items), []);
  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: 'Услуги проектной компании «Сфера»', url: DOMAIN + 'uslugi/',
      description: 'Отдельные процедуры по объектам капитального строительства: от исходных данных до ввода в эксплуатацию.'
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList',
      itemListElement: items.map((x, i) => ({
        '@type': 'ListItem', position: i + 1, name: x.t, url: DOMAIN + x.href.replace(/^\//, '')
      }))
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Услуги', item: DOMAIN + 'uslugi/' }
      ]
    }) + '</script>';

  return <div dangerouslySetInnerHTML={{ __html: header + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) + footer + '<div class="toast" id="toast"></div>' + jsonld }} />;
}
