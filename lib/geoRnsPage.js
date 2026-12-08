import { clampTitle, clampDesc } from './seoClamp';
import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from './getBlocks';
import { renderQuiz } from './getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
const readFile = (p) => fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Реальные размеры WebP из public/ — нужны в атрибутах width/height,
   иначе браузер резервирует неверную высоту и картинка «плывёт». */
function imgSize(src) {
  const fallback = { w: 900, h: 675 };
  try {
    const b = fs.readFileSync(path.join(process.cwd(), 'public', src.replace(/^\//, '')));
    if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return fallback;
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { w: (b.readUIntLE(24, 3) + 1), h: (b.readUIntLE(27, 3) + 1) };
    if (kind === 'VP8L') {
      const n = b.readUInt32LE(21);
      return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  } catch (e) { /* файла нет — отдаём значения по умолчанию */ }
  return fallback;
}

const TYPES = [
  { t: 'Магазин', href: '/razreshenie-na-stroitelstvo/magazina/', img: '/assets/types/magazin.webp?v=3', g1: '#3a47ff', g2: '#7c4dff', d: 'РНС для торговых зданий — от анализа участка до разрешения.' },
  { t: 'Склад и логистика', href: '/razreshenie-na-stroitelstvo/sklada/', img: '/assets/types/sklad.webp?v=3', g1: '#ff7a18', g2: '#ff5a1f', d: 'Разрешение на строительство складских и логистических комплексов.' },
  { t: 'Ангар', href: '/razreshenie-na-stroitelstvo/angara/', img: '/assets/types/angar.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'Определим, капитальный ли объект, и получим разрешение на ангар.' },
  { t: 'Производство', href: '/razreshenie-na-stroitelstvo/proizvodstva/', img: '/assets/types/proizvodstvo.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'РНС для производственных и производственно-складских объектов.' },
  { t: 'Цех', href: '/razreshenie-na-stroitelstvo/ceha/', img: '/assets/types/ceh.webp?v=3', g1: '#2b36ff', g2: '#11c2a7', d: 'РНС на производственный цех с технологическим разделом и СЗЗ.' },
  { t: 'Завод', href: '/razreshenie-na-stroitelstvo/zavoda/', img: '/assets/types/zavod.webp?v=3', g1: '#ff5a1f', g2: '#e8480f', d: 'Разрешение на промышленную площадку целиком или по очередям.' },
  { t: 'Автосервис', href: '/razreshenie-na-stroitelstvo/avtoservisa/', img: '/assets/types/avtoservis.webp?v=3', g1: '#e8480f', g2: '#7c4dff', d: 'РНС для автосервисов и объектов дорожного сервиса.' },
  { t: 'СТО', href: '/razreshenie-na-stroitelstvo/sto/', img: '/assets/types/sto.webp?v=3', g1: '#7c4dff', g2: '#3a47ff', d: 'Разрешение на станцию техобслуживания: въезд, СЗЗ, очистные.' },
  { t: 'Административное здание', href: '/razreshenie-na-stroitelstvo/administrativnogo-zdaniya/', img: '/assets/types/admin.webp?v=3', g1: '#2b36ff', g2: '#11163a', d: 'Разрешение на строительство офисно-административных зданий.' },
  { t: 'Отель', href: '/razreshenie-na-stroitelstvo/otelya/', img: '/assets/types/otel.webp?v=3', g1: '#ff5a1f', g2: '#2b36ff', d: 'РНС для гостиниц и отелей — проект и согласования под ключ.' },
  { t: 'Медцентр', href: '/razreshenie-na-stroitelstvo/medcentra/', img: '/assets/types/medcentr.webp?v=3', g1: '#11c2a7', g2: '#3a47ff', d: 'Разрешение на клинику и медцентр с учётом требований к лицензии.' },
  { t: 'Спорткомплекс', href: '/razreshenie-na-stroitelstvo/sportkompleksa/', img: '/assets/types/sport.webp?v=3', g1: '#3a47ff', g2: '#11c2a7', d: 'РНС на ФОК, манеж или бассейн — большие пролёты и эвакуация.' }
];


function region(c) {
  return c.region === 'tver'
    ? {
        name: 'Тверская область',
        portalText: 'разрешение на строительство оформляется через уполномоченный орган Тверской области (администрация ' + c.district + ' / региональный орган)',
        gpzuText: 'ГПЗУ оформляется через уполномоченный орган Тверской области',
        nadzor: 'региональный орган Тверской области',
        near: 'Наш офис находится в Твери — по Тверской области мы работаем «у себя дома», хорошо знаем местные регламенты и органы.'
      }
    : {
        name: 'Московская область',
        portalText: 'разрешение на строительство оформляется в электронном виде через региональный портал госуслуг Московской области (uslugi.mosreg.ru)',
        gpzuText: 'ГПЗУ оформляется через РПГУ Московской области',
        nadzor: 'Главгосстройнадзор Московской области',
        near: 'Работаем по всей Московской области, учитываем местные Правила землепользования и застройки (ПЗЗ).'
      };
}

function typesCards(c) {
  // Направления с готовой посадочной страницей ведут на неё,
  // остальные открывают форму заявки с указанием города.
  return TYPES.map((x) => {
    const media = `<div class="type-card__photo" style="--g1:${x.g1};--g2:${x.g2}"><img decoding="async" src="${x.img}" alt="Получение РНС ${esc(c.cityIn)}: ${esc(x.t)}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" /></div>
            <div class="type-card__body"><h3>${esc(x.t)}</h3><p>${esc(x.d)}</p></div>
            <span class="type-card__arrow">→</span>`;
    return x.href
      ? `<a class="type-card" href="${x.href}" aria-label="${esc(x.t)} — проектирование и получение РНС">
            ${media}
          </a>`
      : `<article class="type-card" data-lead-open data-lead-title="${esc(x.t)} ${esc(c.cityIn)} — получение РНС" data-lead-sub="Оставьте заявку — оценим объект и сроки получения разрешения" role="button" tabindex="0" aria-label="Заявка на РНС ${esc(c.cityIn)}: ${esc(x.t)}">
            ${media}
          </article>`;
  }).join('\n          ');
}

function leadForm(name, head, sub) {
  return `<form class="hero__cta-form form" data-form="${name}">
        <div class="hero__form-head"><b>${esc(head)}</b><span>${esc(sub)}</span></div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" /></label>
          <button type="submit" class="btn btn--orange">Проверить участок бесплатно</button>
        </div>
        <label class="consent"><input type="checkbox" required /><span>Я даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>`;
}

function buildFaq(c, r) {
  return [
    { q: 'Где получают разрешение на строительство ' + c.cityIn + '?', a: c.cityShort + ' входит в ' + r.name + ', поэтому ' + r.portalText + '. Надзор за капитальными объектами ведёт ' + r.nadzor + '. Мы формируем и подаём весь комплект документов за вас.' },
    { q: 'Как получить ГПЗУ на участок в ' + c.district + '?', a: 'Градостроительный план земельного участка (ГПЗУ) задаёт допустимые параметры застройки: ' + r.gpzuText + '. Мы получаем ГПЗУ и проверяем возможность размещения вашего объекта ещё до начала проектирования.' },
    { q: 'У вас есть реализованные объекты ' + c.cityIn + '?', a: 'Да. Один из наших проектов — ' + c.caseTitle.toLowerCase() + ' по адресу ' + c.caseAddr + '. ' + c.caseDoneShort },
    { q: 'Сколько времени занимает получение РНС ' + c.cityIn + '?', a: 'Само разрешение уполномоченный орган выдаёт в срок до 5 рабочих дней после подачи полного комплекта. Основное время уходит на подготовку — проектную документацию, ГПЗУ и согласования: обычно от 15 дней до нескольких месяцев в зависимости от объекта.' },
    { q: 'Что делать, если объект уже построен, а документы не в порядке?', a: 'Частый случай. Мы анализируем исходную документацию, корректируем проект под фактически возведённый объект, приводим параметры в соответствие с ГПЗУ и градрегламентом и сопровождаем взаимодействие с надзором до получения разрешения на ввод.' }
  ];
}

export function geoMeta(c) {
  return {
    title: clampTitle(c.metaTitle),
    description: clampDesc(c.metaDesc),
    alternates: { canonical: '/' + c.path },
    openGraph: { type: 'website', locale: 'ru_RU', url: '/' + c.path, siteName: 'СФЕРА', title: c.metaTitle, description: c.metaDesc, images: ['/og.png?v=2'] },
    twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
  };
}

export function renderGeoRnsPage(c) {
  const r = region(c);
  const faq = buildFaq(c, r);
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());
  const faqHtml = faq.map((q) => `<details class="faq__item"><summary>${esc(q.q)}<i></i></summary><div class="faq__a">${esc(q.a)}</div></details>`).join('');
  const caseList = c.caseSpecs.map((s, i) => `<li><span>0${i + 1}</span> ${esc(s)}</li>`).join('');
  // Дополнительные ракурсы объекта — если у кейса есть фотосъёмка.
  const caseGallery = (c.casePhotos || []).length
    ? `<div class="case-gallery">${c.casePhotos.map((src, i) => {
        const g = imgSize(src);
        return `<img decoding="async" src="${esc(src)}" alt="${esc(c.caseTitle)} — фото объекта ${i + 2}" width="${g.w}" height="${g.h}" loading="lazy" />`;
      }).join('')}</div>`
    : '';
  // Фотосъёмка объекта может ещё не приехать — тогда кейс идёт одной колонкой,
  // без пустого места справа. Появятся фото — вернётся вторая колонка.
  const hasPhoto = !!c.casePhoto;
  const photo = hasPhoto ? imgSize(c.casePhoto) : { w: 900, h: 675 };

  // Перелинковка с парной гео-страницей проектирования, если она есть в app/proektirovanie/
  const geoSlug = String(c.path || '').replace(/^razreshenie-na-stroitelstvo\//, '').replace(/\/$/, '');
  const hasProjectGeo = geoSlug && fs.existsSync(path.join(process.cwd(), 'app', 'proektirovanie', geoSlug, 'page.jsx'));
  const projectGeoLink = hasProjectGeo
    ? `<p class="section__desc" style="margin-top:16px">Нужен проект здания под ключ? Смотрите страницу <a href="/proektirovanie/${esc(geoSlug)}/">проектирование коммерческих объектов ${esc(c.cityIn)}</a> или <a href="/proektirovanie/">все округа и направления проектирования</a>.</p>`
    : `<p class="section__desc" style="margin-top:16px">Смотрите также <a href="/proektirovanie/">направления и округа проектирования коммерческих объектов</a>.</p>`;

  const main = `<main>
    <section class="hero hero--split" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/razreshenie-na-stroitelstvo/">Разрешение на строительство</a> — ${esc(c.cityIn)}</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> ${esc(c.cityShort)} · ${esc(r.name)}</span>
            <h1 class="hero__title">Разрешение на строительство <span class="accent">${esc(c.cityIn)}</span> под ключ</h1>
            <p class="hero__lead">Проектируем и получаем <b>разрешение на строительство (РНС)</b> для коммерческих и промышленных объектов ${esc(c.cityIn)} — от анализа участка и ГПЗУ до подачи и ввода в эксплуатацию. У нас есть <b>реализованный объект ${esc(c.cityIn)}</b> — покажем ниже.</p>
            <ul class="hero__utp-dots">
              <li>Реализованный проект в ${esc(c.district)}</li>
              <li>Новые объекты и <b>легализация построенного</b></li>
              <li>Срок — от <b>15 дней</b>, сопровождение до ввода</li>
            </ul>
          </div>
          ${leadForm(c.formPrefix + '-hero', 'Бесплатная консультация по РНС ' + c.cityIn, 'Перезвоним за 15 минут и оценим ваш участок')}
        </div>
      </div>
    </section>

    <section class="section section--mist" id="case"><div class="container">
      <div class="audit audit--case${hasPhoto ? '' : ' audit--nophoto'}">
        <div class="audit__info">
          <div class="section__head section__head--inline"><h2 class="h2">Наш реализованный проект ${esc(c.cityIn)}</h2><p class="section__desc">${esc(c.caseTitle)} — ${esc(c.caseAddr)}.</p></div>
          <ul class="audit__list">${caseList}</ul>
          <p class="section__desc" style="margin-top:6px"><b>Задача.</b> ${esc(c.caseTask)}</p>
          <p class="section__desc"><b>Что сделали.</b> ${esc(c.caseDone)}</p>
        </div>
        ${hasPhoto ? `<div class="audit__media"><img decoding="async" src="${esc(c.casePhoto)}" alt="${esc(c.caseTitle)} — реализованный проект компании «Сфера»" width="${photo.w}" height="${photo.h}" loading="lazy" style="width:100%;height:auto;border-radius:18px" />${caseGallery}</div>` : ''}
      </div>
    </div></section>

    <section class="section" id="howto"><div class="container">
      <div class="section__head"><h2 class="h2">Как получить разрешение на строительство в ${esc(c.district)}</h2><p class="section__desc">${esc(c.cityShort)} — часть региона ${esc(r.name)}, процедура идёт по местным правилам.</p></div>
      <div class="why">
        <div class="why-card"><h3>Подача и оформление</h3><p>${esc(r.portalText.charAt(0).toUpperCase() + r.portalText.slice(1))}. Комплект формируем и подаём за вас.</p></div>
        <div class="why-card"><h3>ГПЗУ и параметры участка</h3><p>${esc(r.gpzuText)}. Проверяем допустимые параметры застройки под ваш объект до начала проектирования.</p></div>
        <div class="why-card"><h3>Местные регламенты</h3><p>${esc(r.near)}</p></div>
        <div class="why-card"><h3>Легализация построенного</h3><p>Если объект уже возведён, а документы не в порядке — корректируем проект под факт и доводим до разрешения на ввод.</p></div>
      </div>
      ${projectGeoLink}
    </div></section>

    <section class="section section--dark" id="types"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Для каких объектов получаем РНС ${esc(c.cityIn)}</h2><p class="section__desc">Полный цикл — от анализа участка до получения разрешения и ввода.</p></div>
      <div class="types__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="types">
          ${typesCards(c)}
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Вашего объекта нет в списке? — <b>свяжитесь, подскажем по РНС ${esc(c.cityIn)}!</b></p>
          <form class="types__form form" data-form="${c.formPrefix}-types">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <label class="consent consent--full"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Этапы получения РНС ${esc(c.cityIn)} под ключ</h2><p class="section__desc">Прозрачно и с отчётностью на каждом шаге.</p></div>
      <div class="stages">
        <div class="stage"><span class="stage__num">1</span><h3>Консультация и анализ участка</h3><p>Бесплатно проверяем участок: ГПЗУ, ограничения и допустимые параметры.</p></div>
        <div class="stage"><span class="stage__num">2</span><h3>ГПЗУ и исходные данные</h3><p>${esc(r.gpzuText)}, подтверждаем возможность размещения объекта.</p></div>
        <div class="stage"><span class="stage__num">3</span><h3>Проектная документация</h3><p>Разрабатываем СПОЗУ и все необходимые разделы проекта.</p></div>
        <div class="stage"><span class="stage__num">4</span><h3>Согласования и экспертиза</h3><p>Проходим согласования и экспертизу там, где это требуется.</p></div>
        <div class="stage"><span class="stage__num">5</span><h3>Подача в надзорный орган</h3><p>Формируем и подаём полный комплект на РНС.</p></div>
        <div class="stage"><span class="stage__num">6</span><h3>Получение РНС</h3><p>Получаем разрешение и сопровождаем объект до ввода в эксплуатацию.</p></div>
      </div>
    </div></section>

    

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Частые вопросы о РНС ${esc(c.cityIn)}</h2></div>
      <div class="faq">${faqHtml}</div>
    </div></section>

    <section class="section section--mist tpl-calc-strip"><div class="container"><div class="tpl-calc-strip__inner"><div><strong>Нужен ориентир по бюджету и срокам до звонка?</strong><span>Посчитайте стоимость проектирования, изысканий и РНС или прикиньте общий бюджет объекта онлайн.</span></div><div class="tpl-calc-strip__actions"><a class="btn btn--orange" href="/kalkulyator-proektirovaniya/">Калькулятор проектирования →</a><a class="btn btn--ghost" href="/kalkulyator-byudzheta/">Калькулятор бюджета</a></div></div></div></section>
    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">Получите РНС ${esc(c.cityIn)} без отказов</h2><p>Опишите объект и участок — специалист бесплатно проверит участок, оценит сроки и стоимость и подскажет дальнейшие шаги.</p></div>
        <form class="final__form form" data-form="${c.formPrefix}-final">
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Тип объекта</span><input type="text" name="object" placeholder="например, склад 1 000 м²" /></label>
          <button type="submit" class="btn btn--orange btn--block">Получить план и расчёт →</button>
          <label class="consent"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
        </form>
      </div>
    </section>
  
    ${renderTelegram()}
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', serviceType: 'Получение разрешения на строительство (РНС)', name: 'Разрешение на строительство ' + c.cityIn + ' под ключ', provider: { '@type': 'Organization', name: 'Проектная компания «Сфера»', url: DOMAIN }, areaServed: [{ '@type': 'City', name: c.cityShort }, { '@type': 'AdministrativeArea', name: c.district }, { '@type': 'AdministrativeArea', name: r.name }], description: c.metaDesc, url: DOMAIN + c.path }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Разрешение на строительство', item: DOMAIN + 'razreshenie-na-stroitelstvo/' }, { '@type': 'ListItem', position: 3, name: c.cityIn, item: DOMAIN + c.path }] }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) }) + '</script>';

  return header + '\n' + main + '\n' + footer + '\n' + system + jsonld;
}
