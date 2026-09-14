import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, TYPES_CONTACT } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');

// Кластер услуг-процедур: открыт для индексации, входит в sitemap,
// доступен из шапки и из блока услуг на главной.
const GROUPS = [
  {
    title: 'До проектирования',
    sub: 'Исходные данные, без которых проект делать не на чем.',
    items: [
      { t: 'Получение ГПЗУ', href: '/uslugi/gpzu/', d: 'Что разрешено построить на участке: пятно застройки, высота, отступы, ограничения. И проверка, помещается ли в них ваш объект.' },
      { t: 'Технические условия на сети', href: '/uslugi/tehnicheskie-usloviya/', d: 'Мощности и точки подключения к электричеству, воде, канализации, теплу и газу. Все организации ведём параллельно.' },
      { t: 'ТУ на примыкание к дороге', href: '/uslugi/tu-na-primykanie/', d: 'Съезд с автомобильной дороги к объекту: условия владельца дороги, проект примыкания и согласование.' },
      { t: 'Инженерно-геодезические изыскания', href: '/uslugi/izyskaniya-geodeziya/', d: 'Топоплан с рельефом и подземными коммуникациями — основа, на которую садится здание.' },
      { t: 'Инженерно-геологические изыскания', href: '/uslugi/izyskaniya-geologiya/', d: 'Грунты и подземные воды: по ним считается фундамент и заметная часть бюджета стройки.' },
      { t: 'Инженерно-экологические изыскания', href: '/uslugi/izyskaniya-ekologiya/', d: 'Загрязнение, радиация, газогеохимия и ограничения по реестрам. Чаще всего приносит неприятные новости — лучше до сделки.' },
      { t: 'Обследование и обмерные работы', href: '/uslugi/obsledovanie-zdaniy/', d: 'Фактическое состояние и несущая способность конструкций — если строите не с нуля, а перестраиваете.' }
    ]
  },
  {
    title: 'Проектирование',
    sub: 'От концепции до чертежей, по которым строят.',
    items: [
      { t: 'Архитектурная концепция', href: '/uslugi/arhitekturnaya-koncepciya/', d: 'Что реально помещается на участок и как это выглядит. Самый дешёвый этап, на котором ещё можно менять решения.' },
      { t: 'Разработка и согласование облика (АГО)', href: '/uslugi/ago/', d: 'Фасады, материалы, развёртка по улице, вывески — и свидетельство о согласовании, если оно требуется по ГПЗУ.' },
      { t: 'Проект для получения РНС (стадия П)', href: '/uslugi/proekt-stadiya-p/', d: 'Комплект разделов, по которому выдают разрешение. Сводим цифры между разделами до подачи, а не после.' },
      { t: 'Рабочая документация (стадия Р)', href: '/uslugi/rabochaya-dokumentaciya/', d: 'Чертежи, узлы и спецификации, по которым реально строят, плюс ведомости объёмов для тендера.' },
      { t: 'Обследование существующих зданий', href: '/uslugi/obsledovanie-zdaniy/', d: 'Обмеры и оценка конструкций, когда проектные решения опираются на то, что уже построено.' }
    ]
  },
  {
    title: 'Согласования',
    sub: 'Процедуры с органами и организациями, у которых свой интерес к вашему участку.',
    items: [
      { t: 'Согласование с ФСО России', href: '/uslugi/soglasovanie-fso/', d: 'Если на территории участка действует особый режим, связанный с охраняемыми объектами.' },
      { t: 'Санитарно-эпидемиологическое заключение', href: '/uslugi/sez/', d: 'Чаще всего — когда объект образует санитарно-защитную зону и её нужно сократить до фактического воздействия.' },
      { t: 'Согласование с Росрыболовством', href: '/uslugi/soglasovanie-rybolovstvo/', d: 'Если объект влияет на водные биоресурсы: водоохранная зона или выпуск стока в водный объект.' },
      { t: 'Согласование с аэродромами', href: '/uslugi/soglasovanie-aeroport/', d: 'Приаэродромная территория: семь подзон, и ограничение далеко не всегда про высоту здания.' },
      { t: 'Согласование по культурному наследию', href: '/uslugi/soglasovanie-kulturnoe-nasledie/', d: 'Зоны охраны и защитные зоны памятников задают высоту, облик и саму возможность строительства.' }
    ]
  },
  {
    title: 'После проекта',
    sub: 'Путь от готовой документации до работающего объекта.',
    items: [
      { t: 'Экспертиза проектной документации', href: '/uslugi/ekspertiza/', d: 'Проверка обязательности, аудит комплекта до подачи и сопровождение до положительного заключения.' },
      { t: 'Получение разрешения на строительство', href: '/razreshenie-na-stroitelstvo/', d: 'Комплект документов, подача и ведение до выданного разрешения — в отдельном разделе, по типам объектов и городам.' },
      { t: 'Ввод в эксплуатацию (РнВ)', href: '/uslugi/vvod-v-ekspluataciyu/', d: 'Исполнительная документация, технический план, итоговая проверка, кадастровый учёт и регистрация права.' }
    ]
  },
  {
    title: 'Нестандартные ситуации',
    sub: 'Когда что-то уже пошло не по плану — или объект достался с историей.',
    items: [
      { t: 'Легализация самостроя', href: '/uslugi/legalizaciya-samostroya/', d: 'Узаконить построенное без разрешения — там, где это возможно. Начинаем с честной оценки перспектив.' },
      { t: 'Изменение ВРИ участка', href: '/uslugi/izmenenie-vri/', d: 'Привести вид разрешённого использования в соответствие с тем, что вы собираетесь строить.' },
      { t: 'Работа с отказами в РНС и РнВ', href: '/uslugi/otkaz-v-razreshenii/', d: 'Читаем основания по пунктам, отделяем устранимое от принципиального и ведём повторную подачу.' },
      { t: 'Реконструкция зданий', href: '/uslugi/rekonstrukciya/', d: 'Надстройка, пристройка, смена назначения. Сначала определяем, реконструкция это или капремонт.' },
      { t: 'Продление разрешения', href: '/uslugi/prodlenie-rns/', d: 'Продление срока и внесение изменений: смена застройщика, новые параметры объекта, корректировка решений.' }
    ]
  },
  {
    title: 'Другое',
    sub: 'Роли и документы, которые не укладываются в общую цепочку.',
    items: [
      { t: 'Технический заказчик', href: '/uslugi/tehnicheskiy-zakazchik/', d: 'Организация стройки со стороны собственника: исходные данные, подрядчики, документы, ввод объекта.' },
      { t: 'Разработка СТУ', href: '/uslugi/stu/', d: 'Если объект не укладывается в типовые нормы. Сначала считаем решение в нормах — часто оно дешевле.' }
    ]
  }
];

export const metadata = {
  title: 'Услуги проектной компании «Сфера» — процедуры от ГПЗУ до ввода в эксплуатацию',
  description: 'Отдельные услуги по объектам капитального строительства: получение ГПЗУ и технических условий, инженерные изыскания, обследование зданий, экспертиза, СТУ, продление разрешения, ввод в эксплуатацию, легализация самостроя, технический заказчик.',
  keywords: 'услуги проектной компании, получение ГПЗУ, технические условия, инженерные изыскания, согласование облика, рабочая документация, экспертиза проектной документации, ввод в эксплуатацию, легализация самостроя, технический заказчик',
  alternates: { canonical: '/uslugi/' },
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

  // Группа услуг — цепочка: все процедуры в один ряд, между ними стрелка.
  // Порядок внутри группы не случайный, это последовательность шагов,
  // поэтому стрелки анимируются волной слева направо — направление читается
  // без подписи. На узком экране ряд превращается в прокрутку.
  const ARROW = '<svg viewBox="0 0 24 16" width="24" height="16" fill="none" aria-hidden="true">'
    + '<path d="M1 8h20M15 2l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const groups = GROUPS.map((g) => {
    const chain = g.items.map((x, i) => {
      const card = `<a class="chain__item" href="${x.href}">
          <span class="chain__num">${i + 1}</span>
          <h3>${esc(x.t)} <i aria-hidden="true">→</i></h3>
          <p>${esc(x.d)}</p>
        </a>`;
      const arrow = i < g.items.length - 1
        ? `<span class="chain__arrow" style="--i:${i}" aria-hidden="true">${ARROW}</span>`
        : '';
      return card + arrow;
    }).join('');
    return `
    <section class="section${GROUPS.indexOf(g) % 2 ? ' section--mist' : ''}"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(g.title)}</h2><p class="section__desc">${esc(g.sub)}</p></div>
      <div class="chain__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="chain" data-chain>${chain}</div>
    </div></section>`;
  }).join('');

  const main = `<main>
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Услуги</nav>
      <h1 class="h2">Услуги: процедуры по объектам капитального строительства</h1>
      <p class="section__desc">Полный цикл мы ведём в разделах <a href="/proektirovanie/">проектирования</a> и <a href="/razreshenie-na-stroitelstvo/">получения разрешения на строительство</a>. Здесь — отдельные процедуры, которые можно заказать сами по себе: когда проект уже есть, когда нужен один недостающий документ или когда объект достался с проблемами.</p>
      <form class="hero__cta-form form uslugi-head-form" data-form="uslugi-head">
        <div class="hero__form-head">
          <b>Не знаете, какая процедура нужна?</b>
          <span>Опишите объект — перезвоним за 15 минут и скажем, что нужно именно вам и в каком порядке</span>
        </div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" /></label>
          <button type="submit" class="btn btn--orange">Получить консультацию</button>
        </div>
        <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>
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
      description: 'Процедуры по объектам капитального строительства: исходные данные, проектирование, согласования, разрешения и нестандартные ситуации.'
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
