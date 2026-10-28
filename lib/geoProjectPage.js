import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from './getBlocks';
import { renderQuiz } from './getQuiz';

/**
 * Гео-страница кластера проектирования: «проектирование в <городе>».
 *
 * Зачем отдельно от geoRnsPage: тот шаблон построен вокруг реализованного
 * объекта — секция кейса, вопрос о нём в FAQ, фотографии. Кейсы закрывают
 * девять округов из сорока шести, а придумывать объекты в остальных нельзя.
 * Здесь вместо кейса идёт фактура округа (чем он живёт, что в нём строят)
 * и ссылка на ближайший настоящий объект, честно названный ближайшим.
 *
 * Страницы кластера не должны отличаться только названием города — иначе
 * это дорвеи, и поисковик понизит сайт целиком. Поэтому поля intro и facts
 * обязательны и проверяются: без своей фактуры страница не соберётся.
 */

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
const readFile = (p) => fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const TYPES = [
  { t: 'Склад и логистика', href: '/proektirovanie/sklada/', img: '/assets/types/sklad.webp?v=3', g1: '#ff7a18', g2: '#ff5a1f', d: 'Проект складского комплекса: конструктив, пожарные разделы, логистика двора.' },
  { t: 'Магазин', href: '/proektirovanie/magazina/', img: '/assets/types/magazin.webp?v=3', g1: '#3a47ff', g2: '#7c4dff', d: 'Торговое здание: посадка на участок, парковка, инженерия, эвакуация.' },
  { t: 'Производство', href: '/proektirovanie/proizvodstva/', img: '/assets/types/proizvodstvo.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'Производственный объект с технологическим разделом и санитарной зоной.' },
  { t: 'Цех', href: '/proektirovanie/ceha/', img: '/assets/types/ceh.webp?v=3', g1: '#2b36ff', g2: '#11c2a7', d: 'Цех: технология, нагрузки, вентиляция, категорирование помещений.' },
  { t: 'Ангар', href: '/proektirovanie/angara/', img: '/assets/types/angar.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'Ангар: определяем капитальность и проектируем под разрешение.' },
  { t: 'Автосервис', href: '/proektirovanie/avtoservisa/', img: '/assets/types/avtoservis.webp?v=3', g1: '#e8480f', g2: '#7c4dff', d: 'Автосервис и объект дорожного сервиса: въезды, очистные, СЗЗ.' },
  { t: 'Административное здание', href: '/proektirovanie/administrativnogo-zdaniya/', img: '/assets/types/admin.webp?v=3', g1: '#2b36ff', g2: '#11163a', d: 'Офисно-административное здание под нормы и под будущую эксплуатацию.' },
  { t: 'Отель', href: '/proektirovanie/otelya/', img: '/assets/types/otel.webp?v=3', g1: '#ff5a1f', g2: '#2b36ff', d: 'Гостиница: номерной фонд, эвакуация, инженерные системы.' },
  { t: 'Медцентр', href: '/proektirovanie/medcentra/', img: '/assets/types/medcentr.webp?v=3', g1: '#11c2a7', g2: '#3a47ff', d: 'Клиника и медцентр с учётом требований к лицензированию.' },
  { t: 'Спорткомплекс', href: '/proektirovanie/sportkompleksa/', img: '/assets/types/sport.webp?v=3', g1: '#3a47ff', g2: '#11c2a7', d: 'ФОК, манеж, бассейн: большие пролёты, эвакуация, инженерия.' },
  { t: 'СТО', href: '/proektirovanie/sto/', img: '/assets/types/sto.webp?v=3', g1: '#7c4dff', g2: '#3a47ff', d: 'Станция техобслуживания: посты, очистные, санитарная зона.' },
  { t: 'Завод', href: '/proektirovanie/zavoda/', img: '/assets/types/zavod.webp?v=3', g1: '#ff5a1f', g2: '#e8480f', d: 'Промышленная площадка целиком или по очередям строительства.' }
];

function typesCards(c) {
  return TYPES.map((x) => `<a class="type-card" href="${x.href}" aria-label="${esc(x.t)} — проектирование">
            <div class="type-card__photo" style="--g1:${x.g1};--g2:${x.g2}"><img decoding="async" src="${x.img}" alt="Проектирование ${esc(c.cityIn)}: ${esc(x.t)}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" /></div>
            <div class="type-card__body"><h3>${esc(x.t)}</h3><p>${esc(x.d)}</p></div>
            <span class="type-card__arrow">→</span>
          </a>`).join('\n          ');
}

function leadForm(name, head, sub) {
  return `<form class="hero__cta-form form" data-form="${name}">
        <div class="hero__form-head"><b>${esc(head)}</b><span>${esc(sub)}</span></div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" /></label>
          <button type="submit" class="btn btn--orange">Получить консультацию</button>
        </div>
        <label class="consent"><input type="checkbox" required checked /><span>Я даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>`;
}

function buildFaq(c) {
  const near = c.nearCase
    ? 'Ближайший к ' + c.cityShort + ' наш объект — ' + c.nearCase.title.toLowerCase() + '. '
      + 'Мы не приписываем себе объекты в городах, где их нет: смотрите раздел «Проекты», '
      + 'там по каждому объекту указаны адрес, площадь и номер разрешения.'
    : 'Мы работаем по всей Московской области. Все наши объекты с адресами, площадями и '
      + 'номерами разрешений — в разделе «Проекты»; объектов, которых не было, мы себе не приписываем.';
  return [
    { q: 'Что входит в проектирование ' + c.cityIn + '?', a: 'Состав зависит от объекта и того, нужна ли экспертиза. Базово это схема планировочной организации участка, архитектурные и конструктивные решения, разделы по инженерным системам, пожарная безопасность и проект организации строительства. До проекта собираются исходные данные: выписка на участок, ГПЗУ, технические условия, топосъёмка. Точный состав определяем после анализа участка.' },
    { q: 'Сколько стоит проект ' + c.cityIn + '?', a: 'Цена считается от площади, типа объекта и состава разделов. Назвать её по телефону без участка и задания нельзя — это будет не оценка, а угадывание. На бесплатной консультации смотрим участок и объект и даём вилку по стоимости и срокам.' },
    { q: 'Вы работаете в ' + c.district + '?', a: near },
    { q: 'Проект сразу под разрешение на строительство?', a: 'Да, мы проектируем так, чтобы комплект прошёл проверку. ' + c.cityShort + ' входит в Московскую область: ГПЗУ и разрешение оформляются через региональный портал госуслуг (uslugi.mosreg.ru), надзор за капитальными объектами ведёт Главгосстройнадзор Московской области. Отказы чаще всего не про качество проекта, а про несовпадение бумаг между собой — это мы проверяем до подачи.' },
    { q: 'Что если объект уже построен без проекта?', a: 'Частый случай в Подмосковье. Мы анализируем, что есть, разрабатываем проект под фактически возведённое здание, приводим параметры в соответствие с ГПЗУ и градостроительным регламентом и сопровождаем до разрешения на ввод.' }
  ];
}

export function geoProjectMeta(c) {
  return {
    title: c.metaTitle,
    description: c.metaDesc,
    keywords: c.metaKw,
    alternates: { canonical: '/' + c.path },
    openGraph: { type: 'website', locale: 'ru_RU', url: '/' + c.path, siteName: 'СФЕРА', title: c.metaTitle, description: c.metaDesc, images: ['/og.png?v=2'] },
    twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
  };
}

export function renderGeoProjectPage(c) {
  // Без своей фактуры страница не отличается от соседней ничем, кроме
  // названия города. Такие страницы поисковик считает дорвеями, поэтому
  // лучше уронить сборку, чем выложить сорок одинаковых.
  if (!c.intro || !c.facts || c.facts.length < 3) {
    throw new Error('geoProjectPage: для ' + c.path + ' не заполнены intro и facts — страница была бы пустой копией');
  }

  const faq = buildFaq(c);
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());
  const faqHtml = faq.map((q) => `<details class="faq__item"><summary>${esc(q.q)}<i></i></summary><div class="faq__a">${esc(q.a)}</div></details>`).join('');
  const factsHtml = c.facts.map((f, i) => `<li><span>0${i + 1}</span> ${esc(f)}</li>`).join('');

  const nearHtml = c.nearCase
    ? `<p class="section__desc" style="margin-top:10px"><b>Ближайший наш объект.</b> ${esc(c.nearCase.title)} — ${esc(c.nearCase.what)} <a href="${esc(c.nearCase.href)}">Смотреть кейс →</a></p>`
    : '';

  const main = `<main>
    <section class="hero hero--split" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/proektirovanie/">Проектирование</a> — ${esc(c.cityIn)}</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> ${esc(c.cityShort)} · Московская область</span>
            <h1 class="hero__title">Проектирование <span class="accent">${esc(c.cityIn)}</span> под ключ</h1>
            <p class="hero__lead">Разрабатываем проектную документацию для коммерческих и промышленных объектов ${esc(c.cityIn)} — от сбора исходных данных и ГПЗУ до комплекта, с которым выдают разрешение на строительство.</p>
            <ul class="hero__utp-dots">
              <li>Проект сразу <b>под разрешение</b>, а не «для красоты»</li>
              <li>Берём на себя <b>исходные данные и согласования</b></li>
              <li>Работаем и с <b>уже построенным</b> без документов</li>
            </ul>
          </div>
          ${leadForm(c.formPrefix + '-hero', 'Бесплатная консультация по проекту ' + c.cityIn, 'Перезвоним за 15 минут и посмотрим ваш участок')}
        </div>
      </div>
    </section>

    <section class="section section--mist" id="okrug"><div class="container">
      <div class="audit audit--case audit--nophoto">
        <div class="audit__info">
          <div class="section__head section__head--inline"><h2 class="h2">Что проектируют в ${esc(c.district)}</h2><p class="section__desc">${esc(c.intro)}</p></div>
          <ul class="audit__list">${factsHtml}</ul>
          ${nearHtml}
        </div>
      </div>
    </div></section>

    <section class="section" id="sostav"><div class="container">
      <div class="section__head"><h2 class="h2">Что входит в проект</h2><p class="section__desc">Состав зависит от объекта и от того, нужна ли экспертиза. Определяем его после анализа участка.</p></div>
      <div class="why">
        <div class="why-card"><h3>Исходные данные</h3><p>Выписка на участок, ГПЗУ через РПГУ Московской области, технические условия на подключение, топографическая съёмка. Без них проект начинать нельзя — он не ляжет на участок.</p></div>
        <div class="why-card"><h3>Планировка и архитектура</h3><p>Схема планировочной организации участка с посадкой здания, отступами и подъездами. Архитектурные решения: планировки, фасады, узлы.</p></div>
        <div class="why-card"><h3>Конструктив и инженерия</h3><p>Конструктивные решения под нагрузки объекта, разделы по отоплению, вентиляции, водоснабжению, канализации и электроснабжению.</p></div>
        <div class="why-card"><h3>Разделы под проверку</h3><p>Пожарная безопасность, проект организации строительства, при необходимости — технологические решения и санитарно-защитная зона. Именно их чаще всего не хватает в чужих комплектах.</p></div>
      </div>
    </div></section>

    <section class="section section--dark" id="types"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Какие объекты проектируем ${esc(c.cityIn)}</h2><p class="section__desc">По каждому типу — своя страница с составом документации и особенностями.</p></div>
      <div class="types__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="types">
          ${typesCards(c)}
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Вашего объекта нет в списке? — <b>напишите, подскажем по проекту ${esc(c.cityIn)}!</b></p>
          <form class="types__form form" data-form="${c.formPrefix}-types">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Как идёт работа</h2><p class="section__desc">Каждый этап заканчивается документом, а не обещанием.</p></div>
      <div class="stages">
        <div class="stage"><span class="stage__num">1</span><h3>Консультация и участок</h3><p>Бесплатно смотрим участок: вид разрешённого использования, предельные параметры, ограничения.</p></div>
        <div class="stage"><span class="stage__num">2</span><h3>Исходные данные</h3><p>Получаем ГПЗУ, технические условия, организуем съёмку и изыскания.</p></div>
        <div class="stage"><span class="stage__num">3</span><h3>Концепция и посадка</h3><p>Проверяем, помещается ли объект в параметры, и согласуем с вами планировку.</p></div>
        <div class="stage"><span class="stage__num">4</span><h3>Проектная документация</h3><p>Разрабатываем разделы проекта в том составе, который нужен для подачи.</p></div>
        <div class="stage"><span class="stage__num">5</span><h3>Проверка комплекта</h3><p>Сверяем документы между собой: ГПЗУ, схему участка, выписку, проект. Расхождения — главная причина отказов.</p></div>
        <div class="stage"><span class="stage__num">6</span><h3>Подача и сопровождение</h3><p>Подаём на разрешение и ведём объект до ввода в эксплуатацию.</p></div>
      </div>
    </div></section>

    ${renderTelegram()}

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Частые вопросы о проектировании ${esc(c.cityIn)}</h2></div>
      <div class="faq">${faqHtml}</div>
    </div></section>

    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">Посчитаем проект ${esc(c.cityIn)}</h2><p>Опишите объект и участок — специалист бесплатно проверит параметры, назовёт состав разделов, сроки и вилку по стоимости.</p></div>
        <form class="final__form form" data-form="${c.formPrefix}-final">
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Тип объекта</span><input type="text" name="object" placeholder="например, склад 1 500 м²" /></label>
          <button type="submit" class="btn btn--orange btn--block">Отправить →</button>
          <label class="consent"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
        </form>
      </div>
    </section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', serviceType: 'Проектирование коммерческих и промышленных объектов', name: 'Проектирование ' + c.cityIn + ' под ключ', provider: { '@type': 'Organization', name: 'Проектная компания «Сфера»', url: DOMAIN }, areaServed: [{ '@type': 'City', name: c.cityShort }, { '@type': 'AdministrativeArea', name: c.district }, { '@type': 'AdministrativeArea', name: 'Московская область' }], description: c.metaDesc, url: DOMAIN + c.path }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Проектирование', item: DOMAIN + 'proektirovanie/' }, { '@type': 'ListItem', position: 3, name: c.cityIn, item: DOMAIN + c.path }] }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) }) + '</script>';

  return header + '\n' + main + '\n' + footer + '\n' + system + jsonld;
}
