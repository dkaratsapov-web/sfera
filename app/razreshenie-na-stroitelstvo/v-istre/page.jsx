import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from '../../../lib/getBlocks';
import { renderQuiz } from '../../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const PATH = 'razreshenie-na-stroitelstvo/v-istre/';

function readJSON(p) { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8')); }
function readFile(p) { return fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'); }

export const metadata = {
  title: 'Разрешение на строительство в Истре под ключ — проектирование и получение РНС · Сфера',
  description: 'Получение разрешения на строительство в округе Истра (Московская область): анализ участка, ГПЗУ через РПГУ МО, проектная документация, ввод в эксплуатацию. Реализованный объект в Истре — магазин 647,6 м². Коммерческие и промышленные объекты под ключ.',
  keywords: 'разрешение на строительство в Истре, получить РНС Истра, разрешение на строительство округ Истра, проектирование Истра, РНС Истра Московская область, разрешение на строительство магазина Истра, ГПЗУ Истра',
  alternates: { canonical: '/' + PATH },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/' + PATH, siteName: 'СФЕРА',
    title: 'Разрешение на строительство в Истре под ключ — Сфера',
    description: 'Проектирование и получение РНС в округе Истра: от анализа участка до ввода в эксплуатацию. Реализованный объект — магазин 647,6 м².',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

const FAQ = [
  { q: 'Где получают разрешение на строительство в Истре?', a: 'Округ Истра входит в Московскую область, поэтому разрешение на строительство оформляется в электронном виде через региональный портал госуслуг РПГУ (uslugi.mosreg.ru). Для капитальных объектов надзор ведёт Главгосстройнадзор Московской области. Мы формируем и подаём весь комплект документов за вас.' },
  { q: 'Как получить ГПЗУ на участок в округе Истра?', a: 'Градостроительный план земельного участка (ГПЗУ) в округе Истра оформляется через РПГУ Московской области. ГПЗУ задаёт допустимые параметры застройки — мы получаем его и проверяем возможность размещения вашего объекта ещё до начала проектирования.' },
  { q: 'У вас есть реализованные объекты в Истре?', a: 'Да. Один из наших объектов — магазин площадью 647,6 м² в сельском поселении Ядроминское округа Истра. Участок был приобретён с проектной документацией, не соответствовавшей фактически построенному зданию; мы переработали проект под факт, привели параметры в соответствие с ГПЗУ, получили разрешение на строительство и разрешение на ввод, объект введён в эксплуатацию без замечаний.' },
  { q: 'Что делать, если объект уже построен, а документы не в порядке?', a: 'Это частый случай в Подмосковье. Мы анализируем исходную документацию, корректируем проект под фактически возведённый объект, приводим параметры в соответствие с ГПЗУ и градрегламентом и сопровождаем взаимодействие с надзорными органами до получения разрешения на ввод. Именно так мы легализовали объект в Истре.' },
  { q: 'Сколько времени занимает получение РНС в Истре?', a: 'Само разрешение уполномоченный орган выдаёт в срок до 5 рабочих дней после подачи полного комплекта через РПГУ. Основное время уходит на подготовку — проектную документацию, ГПЗУ и согласования: обычно от 15 дней до нескольких месяцев в зависимости от объекта и его текущего статуса.' }
];

const TYPES = [
  { t: 'Магазин', href: '/razreshenie-na-stroitelstvo/magazina/', img: '/assets/types/magazin.webp?v=3', g1: '#3a47ff', g2: '#7c4dff', d: 'РНС для торговых зданий — у нас реализованный магазин в округе Истра.' },
  { t: 'Склад и логистика', href: '/razreshenie-na-stroitelstvo/sklada/', img: '/assets/types/sklad.webp?v=3', g1: '#ff7a18', g2: '#ff5a1f', d: 'Разрешение на строительство складских и логистических комплексов.' },
  { t: 'Производство', href: '/razreshenie-na-stroitelstvo/proizvodstva/', img: '/assets/types/proizvodstvo.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'РНС для производственных объектов в округе Истра.' },
  { t: 'Автосервис', href: '/razreshenie-na-stroitelstvo/avtoservisa/', img: '/assets/types/avtoservis.webp?v=3', g1: '#e8480f', g2: '#7c4dff', d: 'РНС для автосервисов и объектов дорожного сервиса.' },
  { t: 'Административное здание', href: '/razreshenie-na-stroitelstvo/administrativnogo-zdaniya/', img: '/assets/types/admin.webp?v=3', g1: '#2b36ff', g2: '#11163a', d: 'Разрешение на строительство офисно-административных зданий.' },
  { t: 'Отель', href: '/razreshenie-na-stroitelstvo/otelya/', img: '/assets/types/otel.webp?v=3', g1: '#ff5a1f', g2: '#2b36ff', d: 'РНС для гостиниц и отелей — проект и согласования под ключ.' }
];

function typesCards() {
  // Направления с готовой посадочной страницей ведут на неё,
  // остальные открывают форму заявки с указанием города.
  return TYPES.map((c) => {
    const media = `<div class="type-card__photo" style="--g1:${c.g1};--g2:${c.g2}"><img decoding="async" src="${c.img}" alt="Получение РНС в Истре: ${c.t}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" /></div>
            <div class="type-card__body"><h3>${c.t}</h3><p>${c.d}</p></div>
            <span class="type-card__arrow">→</span>`;
    return c.href
      ? `<a class="type-card" href="${c.href}" aria-label="${c.t} — проектирование и получение РНС">
            ${media}
          </a>`
      : `<article class="type-card" data-lead-open data-lead-title="${c.t} в Истре — получение РНС" data-lead-sub="Оставьте заявку — оценим объект и сроки получения разрешения" role="button" tabindex="0" aria-label="Заявка на РНС в Истре: ${c.t}">
            ${media}
          </article>`;
  }).join('\n          ');
}

function leadForm(name, head, sub) {
  return `<form class="hero__cta-form form" data-form="${name}">
        <div class="hero__form-head"><b>${head}</b><span>${sub}</span></div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" required /></label>
          <button type="submit" class="btn btn--orange">Получить консультацию</button>
        </div>
        <label class="consent"><input type="checkbox" required checked /><span>Я даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>`;
}

export default function IstraPage() {
  const baseHeader = readJSON('header.json');
  const header = renderHeader({
    ...baseHeader,
    nav: [
      { label: 'Получение РНС', href: '/razreshenie-na-stroitelstvo/', cta: true },
      { label: 'Наш проект', href: '#case' },
      { label: 'Объекты', href: '#types' },
      { label: 'Вопросы', href: '#faq' },
      { label: 'Контакты', href: '#contact' },
      { label: 'Статьи', href: '/articles/', more: true }
    ]
  });
  const footer = renderFooter(readJSON('footer.json'));
  let system = readFile('system.html');
  system = system.replace('<!-- QUIZ:AUTO -->', renderQuiz());

  const faqHtml = FAQ.map((q) =>
    `<details class="faq__item"><summary>${q.q}<i></i></summary><div class="faq__a">${q.a}</div></details>`).join('');

  const main = `<main>
    <section class="hero hero--split" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/razreshenie-na-stroitelstvo/">Разрешение на строительство</a> — в Истре</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> Округ Истра · Московская область</span>
            <h1 class="hero__title">Разрешение на строительство <span class="accent">в Истре</span> под ключ</h1>
            <p class="hero__lead">Проектируем и получаем <b>разрешение на строительство (РНС)</b> для коммерческих объектов в округе Истра — от анализа участка и ГПЗУ до подачи через РПГУ Московской области и ввода в эксплуатацию. У нас есть <b>реализованный объект в Истре</b> — покажем ниже.</p>
            <ul class="hero__utp-dots">
              <li>Реализованный проект в <b>округе Истра</b></li>
              <li>Работаем с новыми объектами и <b>легализацией построенного</b></li>
              <li>Срок — от <b>15 дней</b>, сопровождение до ввода</li>
            </ul>
          </div>
          ${leadForm('istra-hero', 'Бесплатная консультация по РНС в Истре', 'Перезвоним за 15 минут и оценим ваш участок')}
        </div>
      </div>
    </section>

    <section class="section section--mist" id="case"><div class="container">
      <div class="section__head"><h2 class="h2">Наш реализованный проект в Истре</h2><p class="section__desc">Магазин в сельском поселении Ядроминское, округ Истра — от корректировки проекта до ввода в эксплуатацию.</p></div>
      <div class="audit">
        <div class="audit__info">
          <ul class="audit__list">
            <li><span>01</span> Объект: магазин (ОКС), нежилое здание</li>
            <li><span>02</span> Площадь: 647,6 м², 1 этаж</li>
            <li><span>03</span> Расположение: МО, округ Истра, с.п. Ядроминское</li>
            <li><span>04</span> Надзор: Главгосстройнадзор Московской области</li>
          </ul>
          <p class="section__desc" style="margin-top:6px"><b>Задача.</b> Участок был приобретён с готовой проектной документацией, которая не соответствовала фактически построенному зданию.</p>
          <p class="section__desc"><b>Что сделали.</b> Проанализировали исходную документацию, переработали проект под фактическое исполнение, привели параметры в соответствие с ГПЗУ и сопроводили взаимодействие с надзором. <b>Результат:</b> получены разрешение на строительство и разрешение на ввод, объект введён в эксплуатацию без замечаний — заказчик получил полностью легализованный коммерческий объект.</p>
        </div>
        <div class="audit__media"><img decoding="async" src="/assets/cases/c1/g1.webp" alt="Магазин в Истре — реализованный проект бюро «Сфера»" width="900" height="630" loading="lazy" style="width:100%;height:auto;border-radius:18px" /><div class="case-gallery"><img decoding="async" src="/assets/cases/c1/preview.webp" alt="Магазин в Истре — фото объекта 2" width="900" height="630" loading="lazy" /></div></div>
      </div>
    </div></section>

    <section class="section" id="howto"><div class="container">
      <div class="section__head"><h2 class="h2">Как получить разрешение на строительство в округе Истра</h2><p class="section__desc">Истра — часть Московской области, процедура идёт по региональным правилам МО.</p></div>
      <div class="why">
        <div class="why-card"><h3>Подача через РПГУ МО</h3><p>Разрешение на строительство в Истре оформляется в электронном виде через портал госуслуг Московской области (uslugi.mosreg.ru). Комплект формируем и подаём за вас.</p></div>
        <div class="why-card"><h3>ГПЗУ и параметры участка</h3><p>Получаем ГПЗУ через РПГУ МО и сверяем допустимые параметры застройки с вашим объектом до начала проектирования.</p></div>
        <div class="why-card"><h3>Местные ПЗЗ округа Истра</h3><p>Учитываем Правила землепользования и застройки округа Истра: территориальную зону, высотность, отступы, процент застройки.</p></div>
        <div class="why-card"><h3>Легализация построенного</h3><p>Если объект уже возведён, а документы не в порядке — корректируем проект под факт и доводим до разрешения на ввод, как в нашем проекте в Истре.</p></div>
      </div>
    </div></section>

    <section class="section section--dark" id="types"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Для каких объектов получаем РНС в Истре</h2><p class="section__desc">Полный цикл — от анализа участка до получения разрешения и ввода в эксплуатацию.</p></div>
      <div class="types__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="types">
          ${typesCards()}
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Вашего объекта нет в списке? — <b>свяжитесь, подскажем по РНС в Истре!</b></p>
          <form class="types__form form" data-form="istra-types">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработкой персональных данных</a>.</p>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    ${renderTelegram()}

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Частые вопросы о РНС в Истре</h2></div>
      <div class="faq">${faqHtml}</div>
    </div></section>

    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">Получите РНС в Истре без отказов</h2><p>Опишите объект и участок в округе Истра — специалист бесплатно проверит участок, оценит сроки и стоимость и подскажет дальнейшие шаги.</p></div>
        <form class="final__form form" data-form="istra-final">
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" required /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Тип объекта</span><input type="text" name="object" placeholder="например, магазин 600 м² в Истре" /></label>
          <button type="submit" class="btn btn--orange btn--block">Отправить →</button>
          <p class="form__note">Отправляя данные, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
        </form>
      </div>
    </section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', serviceType: 'Получение разрешения на строительство (РНС)', name: 'Разрешение на строительство в Истре под ключ', provider: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN }, areaServed: [{ '@type': 'City', name: 'Истра' }, { '@type': 'AdministrativeArea', name: 'Городской округ Истра' }, { '@type': 'AdministrativeArea', name: 'Московская область' }], description: 'Проектирование и получение разрешения на строительство для коммерческих объектов в округе Истра: анализ участка, ГПЗУ через РПГУ МО, проектная документация, ввод в эксплуатацию. Реализованный объект — магазин 647,6 м².', url: DOMAIN + PATH }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Разрешение на строительство', item: DOMAIN + 'razreshenie-na-stroitelstvo/' }, { '@type': 'ListItem', position: 3, name: 'в Истре', item: DOMAIN + PATH }] }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) }) + '</script>';

  const html = header + '\n' + main + '\n' + footer + '\n' + system + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
