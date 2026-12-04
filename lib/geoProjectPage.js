import { clampTitle, clampDesc } from './seoClamp';
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from './getBlocks';
import { renderQuiz } from './getQuiz';

/**
 * Гео-страницы кластера проектирования.
 *
 * Главное отличие от РНС-шаблона: там страница строится вокруг кейса, а
 * кейсы закрывают девять округов из сорока шести. Здесь страница строится
 * вокруг специфики округа — что в нём строят и что на его участках чаще
 * всего мешает. Это и польза читателю, и единственный честный способ
 * сделать сорок страниц, которые не повторяют друг друга.
 *
 * Поэтому у каждого округа свой заголовок с направлением, свой список
 * типов объектов, свой блок «что проверить на участке» и свои вопросы.
 * Общего остаётся минимум: формы и этапы работы.
 *
 * Контент — в content/geo/<slug>.md, отдельно от вёрстки.
 */

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
const readFile = (p) => fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Разметка внутри абзацев контента: жирный и ссылки. Списки и заголовки
   в этих текстах не нужны — структуру задают секции. */
function inline(t) {
  return esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[(.+?)\]\((\/[^)]*)\)/g, '<a href="$2">$1</a>');
}

const TYPE_LIB = {
  sklada: { t: 'Склад и логистика', img: 'sklad', g1: '#ff7a18', g2: '#ff5a1f' },
  magazina: { t: 'Магазин', img: 'magazin', g1: '#3a47ff', g2: '#7c4dff' },
  proizvodstva: { t: 'Производство', img: 'proizvodstvo', g1: '#11c2a7', g2: '#2b36ff' },
  ceha: { t: 'Цех', img: 'ceh', g1: '#2b36ff', g2: '#11c2a7' },
  zavoda: { t: 'Завод', img: 'zavod', g1: '#ff5a1f', g2: '#e8480f' },
  angara: { t: 'Ангар', img: 'angar', g1: '#11c2a7', g2: '#2b36ff' },
  avtoservisa: { t: 'Автосервис', img: 'avtoservis', g1: '#e8480f', g2: '#7c4dff' },
  sto: { t: 'СТО', img: 'sto', g1: '#7c4dff', g2: '#3a47ff' },
  'administrativnogo-zdaniya': { t: 'Административное здание', img: 'admin', g1: '#2b36ff', g2: '#11163a' },
  otelya: { t: 'Отель', img: 'otel', g1: '#ff5a1f', g2: '#2b36ff' },
  medcentra: { t: 'Медцентр', img: 'medcentr', g1: '#11c2a7', g2: '#3a47ff' },
  sportkompleksa: { t: 'Спорткомплекс', img: 'sport', g1: '#3a47ff', g2: '#11c2a7' }
};

export function getGeoPages() {
  const dir = path.join(process.cwd(), 'content', 'geo');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
    return { ...data, body: content.trim(), file: f };
  });
}

export function getGeoPage(slug) {
  const p = getGeoPages().find((x) => x.slug === slug);
  if (!p) throw new Error('geo: нет контента для ' + slug + ' (ожидался content/geo/' + slug + '.md)');
  return p;
}

function typesCards(c) {
  const list = (c.types || []).map((k) => ({ k, ...TYPE_LIB[k] })).filter((x) => x.t);
  return list.map((x) => {
    const d = (c.typeNotes && c.typeNotes[x.k]) || '';
    return `<a class="type-card" href="/proektirovanie/${x.k}/" aria-label="${esc(x.t)} — проектирование">
            <div class="type-card__photo" style="--g1:${x.g1};--g2:${x.g2}"><img decoding="async" src="/assets/types/${x.img}.webp?v=3" alt="Проектирование ${esc(c.cityIn)}: ${esc(x.t)}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" /></div>
            <div class="type-card__body"><h3>${esc(x.t)}</h3><p>${esc(d)}</p></div>
            <span class="type-card__arrow">→</span>
          </a>`;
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

export function geoProjectMeta(c) {
  return {
    title: clampTitle(c.metaTitle),
    description: clampDesc(c.metaDesc),
    alternates: { canonical: '/proektirovanie/' + c.slug + '/' },
    openGraph: { type: 'website', locale: 'ru_RU', url: '/proektirovanie/' + c.slug + '/', siteName: 'СФЕРА', title: c.metaTitle, description: c.metaDesc, images: ['/og.png?v=2'] },
    twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
  };
}

export function renderGeoProjectPage(c) {
  // Страница без своей фактуры — копия соседней с заменённым городом.
  // Такие страницы поисковик считает дорвеями и понижает весь сайт,
  // поэтому лучше уронить сборку, чем выложить пустышку.
  const need = ['h1', 'lead', 'focus', 'types', 'check', 'tasks', 'faq'];
  const miss = need.filter((k) => !c[k] || (Array.isArray(c[k]) && !c[k].length));
  if (miss.length) throw new Error('geo ' + c.slug + ': не заполнено — ' + miss.join(', '));
  if (c.check.length < 3) throw new Error('geo ' + c.slug + ': в блоке «что проверить» меньше трёх своих пунктов');
  if (!c.body || c.body.length < 300) throw new Error('geo ' + c.slug + ': вводный текст короче 300 знаков');

  const path_ = 'proektirovanie/' + c.slug + '/';
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());

  const bodyHtml = c.body.split(/\n{2,}/).map((p) => `<p class="section__desc">${inline(p.trim())}</p>`).join('');
  const checkHtml = c.check.map((x) => `<div class="why-card"><h3>${esc(x.title)}</h3><p>${inline(x.text)}</p></div>`).join('');
  const tasksHtml = c.tasks.map((t, i) => `<li><span>0${i + 1}</span> ${inline(t)}</li>`).join('');
  const faqHtml = c.faq.map((q) => `<details class="faq__item"><summary>${esc(q.q)}<i></i></summary><div class="faq__a">${inline(q.a)}</div></details>`).join('');

  const nearHtml = c.nearCase
    ? `<p class="section__desc" style="margin-top:10px"><b>Ближайший наш объект.</b> ${inline(c.nearCase.what)} <a href="${esc(c.nearCase.href)}">Смотреть кейс →</a></p>`
    : '';

  /* Класс geo — чтобы оформление гео-страниц не задело остальной сайт:
     .hero, .section, .stages и .why общие для всех шаблонов. */
  const main = `<main class="geo">
    <section class="hero hero--split geo-hero" id="lead">
      <div class="geo-hero__ph" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/proektirovanie/">Проектирование</a> — ${esc(c.cityIn)}</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> ${esc(c.city)} · ${esc(c.focus)}</span>
            <h1 class="hero__title">${inline(c.h1)}</h1>
            <p class="hero__lead">${inline(c.lead)}</p>
            <ul class="hero__utp-dots">
              ${(c.bullets || []).map((b) => '<li>' + inline(b) + '</li>').join('\n              ')}
            </ul>
          </div>
          ${leadForm(c.formPrefix + '-hero', 'Бесплатная консультация по проекту ' + c.cityIn, 'Перезвоним за 15 минут и посмотрим ваш участок')}
        </div>
      </div>
    </section>

    <section class="section section--mist" id="okrug"><div class="container">
      <div class="audit audit--case audit--nophoto">
        <div class="audit__info">
          <div class="section__head section__head--inline"><h2 class="h2">${esc(c.aboutTitle)}</h2></div>
          <!-- Текст и список стоят рядом, а не друг под другом: колонка
               в 900 px оставляла справа пустое поле во всю высоту блока,
               а растянуть абзацы на всю ширину нельзя — строки станут
               длиннее, чем читается глазом. -->
          <div class="geo-about">
            <div class="geo-about__text">${bodyHtml}</div>
            <aside class="geo-about__side">
              <ul class="audit__list">${tasksHtml}</ul>
              ${nearHtml}
            </aside>
          </div>
        </div>
      </div>
    </div></section>

    <section class="section" id="check"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.checkTitle)}</h2><p class="section__desc">Это видно по ГПЗУ и выписке до начала проектирования. Проверка занимает несколько дней и экономит месяцы.</p></div>
      <div class="why">${checkHtml}</div>
    </div></section>

    <section class="section section--dark" id="types"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">${esc(c.typesTitle)}</h2><p class="section__desc">По каждому типу — отдельная страница с составом документации и подводными камнями.</p></div>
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
            <label class="consent consent--full"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Как идёт работа</h2><p class="section__desc">${esc(c.stagesNote)}</p></div>
      <div class="stages">
        <div class="stage"><span class="stage__num">1</span><h3>Участок</h3><p>Смотрим вид разрешённого использования, предельные параметры и ограничения — бесплатно, до договора.</p></div>
        <div class="stage"><span class="stage__num">2</span><h3>Исходные данные</h3><p>ГПЗУ через РПГУ Московской области, технические условия, топосъёмка, при необходимости изыскания.</p></div>
        <div class="stage"><span class="stage__num">3</span><h3>Посадка объекта</h3><p>Проверяем, помещается ли здание в параметры, и согласуем с вами планировку и подъезды.</p></div>
        <div class="stage"><span class="stage__num">4</span><h3>Разделы проекта</h3><p>Разрабатываем документацию в составе, который нужен для подачи именно по вашему объекту.</p></div>
        <div class="stage"><span class="stage__num">5</span><h3>Сверка комплекта</h3><p>Сверяем документы между собой: ГПЗУ, схему участка, выписку, проект. Расхождения — главная причина отказов.</p></div>
        <div class="stage"><span class="stage__num">6</span><h3>Подача и ввод</h3><p>Подаём на разрешение и сопровождаем объект до ввода в эксплуатацию.</p></div>
      </div>
    </div></section>

    

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Вопросы о проектировании ${esc(c.cityIn)}</h2></div>
      <div class="faq">${faqHtml}</div>
      <p class="note" style="margin-top:14px">Все наши объекты — с адресом, площадью и номером
        разрешения в разделе <a href="/proekty/">«Проекты»</a>. Объектов, которых не было,
        мы себе не приписываем.</p>
      ${(c.neighbours || []).length ? `<p class="note" style="margin-top:10px">Проектируем и в соседних округах: ${c.neighbours.map((n) => `<a href="/proektirovanie/${esc(n.slug)}/">${esc(n.name)}</a>`).join(' · ')}.</p>` : ''}
    </div></section>

    <section class="section section--mist tpl-calc-strip"><div class="container"><div class="tpl-calc-strip__inner"><div><strong>Нужен ориентир по бюджету и срокам до звонка?</strong><span>Посчитайте стоимость проектирования, изысканий и РНС или прикиньте общий бюджет объекта онлайн.</span></div><div class="tpl-calc-strip__actions"><a class="btn btn--orange" href="/kalkulyator-proektirovaniya/">Калькулятор проектирования →</a><a class="btn btn--ghost" href="/kalkulyator-byudzheta/">Калькулятор бюджета</a></div></div></div></section>
    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">Посчитаем проект ${esc(c.cityIn)}</h2><p>${inline(c.finalNote)}</p></div>
        <form class="final__form form" data-form="${c.formPrefix}-final">
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Тип объекта</span><input type="text" name="object" placeholder="${esc(c.objectHint)}" /></label>
          <button type="submit" class="btn btn--orange btn--block">Получить план и расчёт →</button>
          <label class="consent"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
        </form>
      </div>
    </section>
  
    ${renderTelegram()}
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', serviceType: c.focus, name: c.h1.replace(/\*\*/g, ''), provider: { '@type': 'Organization', name: 'Проектная компания «Сфера»', url: DOMAIN }, areaServed: [{ '@type': 'City', name: c.city }, { '@type': 'AdministrativeArea', name: c.district }, { '@type': 'AdministrativeArea', name: 'Московская область' }], description: c.metaDesc, url: DOMAIN + path_ }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Проектирование', item: DOMAIN + 'proektirovanie/' }, { '@type': 'ListItem', position: 3, name: c.cityIn, item: DOMAIN + path_ }] }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: c.faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a.replace(/\*\*/g, '') } })) }) + '</script>';

  return header + '\n' + main + '\n' + footer + '\n' + system + jsonld;
}
