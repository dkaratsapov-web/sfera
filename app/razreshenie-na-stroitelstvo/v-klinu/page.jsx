import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from '../../../lib/getBlocks';
import { renderQuiz } from '../../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const PATH = 'razreshenie-na-stroitelstvo/v-klinu/';

function readJSON(p) { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8')); }
function readFile(p) { return fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'); }

export const metadata = {
  title: 'Разрешение на строительство в Клину под ключ — проектирование и получение РНС · Сфера',
  description: 'Получение разрешения на строительство в городском округе Клин (Московская область): анализ участка, ГПЗУ через РПГУ МО, проектная документация, экспертиза, подача и получение РНС под ключ. Коммерческие и промышленные объекты.',
  keywords: 'разрешение на строительство в Клину, получить РНС Клин, разрешение на строительство Клинский район, проектирование Клин, РНС городской округ Клин, разрешение на строительство склада Клин, ГПЗУ Клин',
  alternates: { canonical: '/' + PATH },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/' + PATH, siteName: 'СФЕРА',
    title: 'Разрешение на строительство в Клину под ключ — Сфера',
    description: 'Проектирование и получение РНС в городском округе Клин: от анализа участка до разрешения на руки. Коммерческие и промышленные объекты.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

const FAQ = [
  { q: 'Где выдают разрешение на строительство в Клину?', a: 'В Московской области разрешение на строительство выдаётся в электронном виде через региональный портал госуслуг РПГУ (uslugi.mosreg.ru). Услугу предоставляет уполномоченный орган Московской области совместно с администрацией городского округа Клин. Мы формируем и подаём полный комплект документов за вас.' },
  { q: 'Как получить ГПЗУ на участок в Клинском районе?', a: 'Градостроительный план земельного участка (ГПЗУ) в городском округе Клин также оформляется через РПГУ Московской области. ГПЗУ — исходный документ: он содержит допустимые параметры застройки участка. Мы получаем ГПЗУ и проверяем по нему возможность размещения вашего объекта до начала проектирования.' },
  { q: 'Нужна ли экспертиза проекта для объекта в Клину?', a: 'Зависит от параметров объекта. Для ряда коммерческих и промышленных объектов государственная экспертиза обязательна — в Московской области её проводит Мособлгосэкспертиза. Для небольших объектов при соблюдении условий экспертиза может не требоваться. На консультации определим это по вашему объекту.' },
  { q: 'Сколько времени занимает получение РНС в Клину?', a: 'Само разрешение уполномоченный орган выдаёт в срок до 5 рабочих дней после подачи полного комплекта через РПГУ. Основное время уходит на подготовку — проектную документацию, ГПЗУ и согласования: обычно от 15 дней до нескольких месяцев в зависимости от типа и сложности объекта.' },
  { q: 'Работаете ли вы с участками по всему Клинскому округу?', a: 'Да. Клин расположен на трассах М-10 «Россия» и рядом с М-11 «Нева» — это активный узел под склады, логистику и производство. Мы работаем с участками по всему городскому округу Клин и соседним районам севера Подмосковья, учитывая местные Правила землепользования и застройки (ПЗЗ).' }
];

const TYPES = [
  { t: 'Склад и логистика', href: '/razreshenie-na-stroitelstvo/sklada/', img: '/assets/types/sklad.webp?v=3', g1: '#ff7a18', g2: '#ff5a1f', d: 'РНС для складских и логистических комплексов — Клин на М-10/М-11 удобен под логистику.' },
  { t: 'Производство', href: '/razreshenie-na-stroitelstvo/proizvodstva/', img: '/assets/types/proizvodstvo.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'Разрешение на строительство производственных объектов в Клинском округе.' },
  { t: 'Магазин', href: '/razreshenie-na-stroitelstvo/magazina/', img: '/assets/types/magazin.webp?v=3', g1: '#3a47ff', g2: '#7c4dff', d: 'Получим РНС для торгового здания — от анализа участка до разрешения.' },
  { t: 'Автосервис', href: '/razreshenie-na-stroitelstvo/avtoservisa/', img: '/assets/types/avtoservis.webp?v=3', g1: '#e8480f', g2: '#7c4dff', d: 'РНС для автосервисов и объектов дорожного сервиса вдоль трасс.' },
  { t: 'Административное здание', href: '/razreshenie-na-stroitelstvo/administrativnogo-zdaniya/', img: '/assets/types/admin.webp?v=3', g1: '#2b36ff', g2: '#11163a', d: 'Разрешение на строительство офисно-административных зданий.' },
  { t: 'Отель', href: '/razreshenie-na-stroitelstvo/otelya/', img: '/assets/types/otel.webp?v=3', g1: '#ff5a1f', g2: '#2b36ff', d: 'РНС для гостиниц и придорожных комплексов — проект и согласования.' }
];

function typesCards() {
  // Направления с готовой посадочной страницей ведут на неё,
  // остальные открывают форму заявки с указанием города.
  return TYPES.map((c) => {
    const media = `<div class="type-card__photo" style="--g1:${c.g1};--g2:${c.g2}"><img decoding="async" src="${c.img}" alt="Получение РНС в Клину: ${c.t}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" /></div>
            <div class="type-card__body"><h3>${c.t}</h3><p>${c.d}</p></div>
            <span class="type-card__arrow">→</span>`;
    return c.href
      ? `<a class="type-card" href="${c.href}" aria-label="${c.t} — проектирование и получение РНС">
            ${media}
          </a>`
      : `<article class="type-card" data-lead-open data-lead-title="${c.t} в Клину — получение РНС" data-lead-sub="Оставьте заявку — оценим объект и сроки получения разрешения" role="button" tabindex="0" aria-label="Заявка на РНС в Клину: ${c.t}">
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

export default function KlinPage() {
  const baseHeader = readJSON('header.json');
  const header = renderHeader({
    ...baseHeader,
    nav: [
      { label: 'Получение РНС', href: '/razreshenie-na-stroitelstvo/', cta: true },
      { label: 'Объекты', href: '#types' },
      { label: 'Как получить', href: '#howto' },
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
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/razreshenie-na-stroitelstvo/">Разрешение на строительство</a> — в Клину</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> Городской округ Клин · Московская область</span>
            <h1 class="hero__title">Разрешение на строительство <span class="accent">в Клину</span> под ключ</h1>
            <p class="hero__lead">Проектируем и получаем <b>разрешение на строительство (РНС)</b> для коммерческих и промышленных объектов в городском округе Клин — от анализа участка и ГПЗУ до подачи через РПГУ Московской области и получения разрешения на руки.</p>
            <ul class="hero__utp-dots">
              <li>Работаем по всему <b>Клинскому округу</b> и северу Подмосковья</li>
              <li>Учитываем местные <b>ПЗЗ</b> и параметры застройки</li>
              <li>Срок — от <b>15 дней</b>, сопровождение до получения РНС</li>
            </ul>
          </div>
          ${leadForm('klin-hero', 'Бесплатная консультация по РНС в Клину', 'Перезвоним за 15 минут и оценим ваш участок')}
        </div>
      </div>
    </section>

    <section class="section" id="howto"><div class="container">
      <div class="section__head"><h2 class="h2">Как получить разрешение на строительство в городском округе Клин</h2><p class="section__desc">Клин — часть Московской области, поэтому процедура идёт по региональным правилам МО.</p></div>
      <div class="why">
        <div class="why-card"><h3>Подача через РПГУ МО</h3><p>Разрешение на строительство в Клину оформляется в электронном виде через региональный портал госуслуг Московской области (uslugi.mosreg.ru). Мы формируем и подаём весь комплект за вас.</p></div>
        <div class="why-card"><h3>ГПЗУ и параметры участка</h3><p>Получаем градостроительный план участка (ГПЗУ) через РПГУ МО и сверяем допустимые параметры застройки с вашим объектом до начала проектирования.</p></div>
        <div class="why-card"><h3>Местные ПЗЗ Клина</h3><p>Учитываем Правила землепользования и застройки городского округа Клин: территориальную зону, высотность, отступы, процент застройки.</p></div>
        <div class="why-card"><h3>Экспертиза в МО</h3><p>Где требуется государственная экспертиза проекта — проходим её в Мособлгосэкспертизе, для остальных объектов подтверждаем возможность обойтись без неё.</p></div>
      </div>
      <p class="section__desc" style="margin-top:26px">Клин расположен на трассе <b>М-10 «Россия»</b> и рядом с <b>М-11 «Нева»</b> — это удобный логистический узел севера Подмосковья, поэтому здесь особенно востребованы разрешения на строительство складов, логистических и производственных объектов. Мы ведём такие проекты под ключ.</p>
    </div></section>

    <section class="section section--dark" id="types"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Для каких объектов получаем РНС в Клину</h2><p class="section__desc">Полный цикл — от анализа участка до получения разрешения на строительство.</p></div>
      <div class="types__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="types">
          ${typesCards()}
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Вашего объекта нет в списке? — <b>свяжитесь, подскажем по РНС в Клину!</b></p>
          <form class="types__form form" data-form="klin-types">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработкой персональных данных</a>.</p>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Этапы получения РНС в Клину под ключ</h2><p class="section__desc">Прозрачно и с отчётностью на каждом шаге.</p></div>
      <div class="stages">
        <div class="stage"><span class="stage__num">1</span><h3>Консультация и анализ участка</h3><p>Бесплатно проверяем участок в Клинском округе: ГПЗУ, ПЗЗ, ограничения и допустимые параметры.</p></div>
        <div class="stage"><span class="stage__num">2</span><h3>ГПЗУ через РПГУ МО</h3><p>Получаем градостроительный план участка и подтверждаем возможность размещения объекта.</p></div>
        <div class="stage"><span class="stage__num">3</span><h3>Проектная документация</h3><p>Разрабатываем СПОЗУ и все необходимые разделы проекта под нормы МО.</p></div>
        <div class="stage"><span class="stage__num">4</span><h3>Согласования и экспертиза</h3><p>Проходим согласования и экспертизу (Мособлгосэкспертиза) там, где это требуется.</p></div>
        <div class="stage"><span class="stage__num">5</span><h3>Подача через РПГУ</h3><p>Формируем и подаём полный комплект на РНС через портал госуслуг Московской области.</p></div>
        <div class="stage"><span class="stage__num">6</span><h3>Получение РНС</h3><p>Получаем разрешение и сопровождаем объект до ввода в эксплуатацию.</p></div>
      </div>
    </div></section>

    ${renderTelegram()}

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Частые вопросы о РНС в Клину</h2></div>
      <div class="faq">${faqHtml}</div>
    </div></section>

    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">Получите РНС в Клину без отказов</h2><p>Опишите объект и участок в Клинском округе — специалист бесплатно проверит участок, оценит сроки и стоимость и подскажет дальнейшие шаги.</p></div>
        <form class="final__form form" data-form="klin-final">
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" required /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Тип объекта</span><input type="text" name="object" placeholder="например, склад 2 000 м² в Клину" /></label>
          <button type="submit" class="btn btn--orange btn--block">Отправить →</button>
          <p class="form__note">Отправляя данные, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
        </form>
      </div>
    </section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', serviceType: 'Получение разрешения на строительство (РНС)', name: 'Разрешение на строительство в Клину под ключ', provider: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN }, areaServed: [{ '@type': 'City', name: 'Клин' }, { '@type': 'AdministrativeArea', name: 'Городской округ Клин' }, { '@type': 'AdministrativeArea', name: 'Московская область' }], description: 'Проектирование и получение разрешения на строительство для коммерческих и промышленных объектов в городском округе Клин: анализ участка, ГПЗУ через РПГУ МО, проектная документация, экспертиза, подача и получение РНС.', url: DOMAIN + PATH }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Разрешение на строительство', item: DOMAIN + 'razreshenie-na-stroitelstvo/' }, { '@type': 'ListItem', position: 3, name: 'в Клину', item: DOMAIN + PATH }] }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) }) + '</script>';

  const html = header + '\n' + main + '\n' + footer + '\n' + system + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
