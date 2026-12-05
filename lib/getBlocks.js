import fs from 'fs';
import path from 'path';
import { marked } from 'marked';
import * as F from './fragments.js';
import { getAllArticles, articleCover } from './getArticles.js';

const file = path.join(process.cwd(), 'content', 'home.blocks.json');

export function getBlocks() {
  if (!fs.existsSync(file)) return [];
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return Array.isArray(data) ? data : (data.blocks || []);
}

export const DZEN_URL = 'https://dzen.ru/sfera_eng';

const esc = (s) => (s == null ? '' : String(s));
const boldMd = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const md = (s) => (s ? marked.parse(String(s)) : '');
const themeClass = (t) => (t === 'dark' ? ' section--dark' : t === 'mist' ? ' section--mist' : '');
const headClass = (t) => (t === 'dark' ? ' section__head--light' : '');
const anchorAttr = (b) => (b.anchor ? ` id="${esc(b.anchor)}"` : '');

function head(b, light) {
  if (!b.heading && !b.sub) return '';
  return `<div class="section__head${light ? ' section__head--light' : ''}">` +
    (b.heading ? `<h2 class="h2">${esc(b.heading)}</h2>` : '') +
    (b.sub ? `<p class="section__desc">${esc(b.sub)}</p>` : '') +
    `</div>`;
}

const HINT = (cls) => `<div class="${cls}__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>`;

/* ---------- БЛОКИ ГЛАВНОЙ (точное воспроизведение вёрстки) ---------- */

function hero(b) {
  const slides = [
    { src: '/assets/cases/c15/preview.webp', label: 'Деловое здание 1 210 м², Шаховская — введено в эксплуатацию' },
    { src: '/assets/cases/c8/preview.webp', label: 'Здание бытового обслуживания 656 м², Дмитровский округ — РНС получено' },
    { src: '/assets/cases/c7/preview.webp', label: 'Торговое здание 410 м², Чехов — РНС получено с первого раза' },
    { src: '/assets/cases/c14/preview.webp', label: 'Магазин 1 099 м², Рузский округ — РНС получено' }
  ];
  const slidesHtml = slides.map((s, i) =>
    `<div class="hero-bg__slide${i === 0 ? ' is-active' : ''}" data-hero-slide="${i}">
       <img src="${s.src}" alt="${esc(s.label)}" width="1600" height="900"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" />
     </div>`
  ).join('');
  const dotsHtml = slides.map((s, i) =>
    `<button type="button" class="hero-slider__dot${i === 0 ? ' is-active' : ''}" data-hero-dot="${i}" aria-label="Слайд ${i + 1}: ${esc(s.label)}"></button>`
  ).join('');
  return `<section class="hero hero--cinema" id="lead">
      <div class="hero-bg" aria-hidden="true">
        ${slidesHtml}
        <div class="hero-bg__scrim"></div>
        <div class="hero-bg__cad"></div>
        <div class="hero-bg__scan"></div>
        <svg class="hero-bg__fx" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" fill="none">
          <!-- Rotating engineering rings (left & right corners) -->
          <g class="hfx-ring hfx-ring--1" transform="translate(150 220)">
            <circle r="190" stroke="rgba(255,255,255,.14)" stroke-width="1" stroke-dasharray="10 14"/>
            <circle r="135" stroke="rgba(255,110,56,.26)" stroke-width="1.2" stroke-dasharray="40 24"/>
            <circle r="76" stroke="rgba(91,108,255,.28)" stroke-width="1"/>
          </g>
          <g class="hfx-ring hfx-ring--2" transform="translate(1460 660)">
            <circle r="230" stroke="rgba(255,255,255,.13)" stroke-width="1" stroke-dasharray="14 16"/>
            <circle r="165" stroke="rgba(255,110,56,.28)" stroke-width="1.4" stroke-dasharray="55 30"/>
            <circle r="100" stroke="rgba(91,108,255,.3)" stroke-width="1"/>
          </g>
          <!-- Glowing blueprint traces along edges -->
          <path class="hfx-trace hfx-trace--1" d="M0 190 H190 V350 H330 V540 H150 V760 H0"/>
          <path class="hfx-trace hfx-trace--2" d="M1600 170 H1390 V310 H1250 V520 H1440 V740 H1600"/>
          <path class="hfx-trace hfx-trace--3" d="M60 0 V130 H270 V260"/>
          <path class="hfx-trace hfx-trace--4" d="M1520 0 V140 H1310 V280"/>
          <!-- Pulsing CAD nodes -->
          <circle class="hfx-node" cx="190" cy="190" r="4"/>
          <circle class="hfx-node hfx-node--d1" cx="330" cy="350" r="4.5"/>
          <circle class="hfx-node hfx-node--d2" cx="150" cy="540" r="4"/>
          <circle class="hfx-node hfx-node--d1" cx="1390" cy="170" r="4.5"/>
          <circle class="hfx-node hfx-node--d2" cx="1250" cy="310" r="4"/>
          <circle class="hfx-node" cx="1440" cy="520" r="4.5"/>
        </svg>
      </div>
      <button type="button" class="hero-slider__nav hero-slider__nav--prev" data-hero-prev aria-label="Предыдущий объект">‹</button>
      <button type="button" class="hero-slider__nav hero-slider__nav--next" data-hero-next aria-label="Следующий объект">›</button>
      <div class="container hero-cinema__wrap">
        <span class="eyebrow hero-cinema__eyebrow"><i></i> ${esc(b.eyebrow)} · СРО</span>
        <h1 class="hero__title hero-cinema__title">
          ${esc(b.title_before)} <span class="accent">${esc(b.title_accent)}</span> ${esc(b.title_after)}
        </h1>
        <p class="hero-cinema__sub">${esc(b.subhead_before)} <span class="accent">${esc(b.subhead_accent)}</span> · ${esc(b.lead)}</p>
        <div class="hero-cinema__calcs">
          <a class="hero-cinema__pill" href="#kalkulyator-proektirovaniya">Калькулятор проектирования и РНС →</a>
          <a class="hero-cinema__pill hero-cinema__pill--ghost" href="/kalkulyator-byudzheta/">Калькулятор бюджета объекта →</a>
        </div>
        ${F.HERO_FORM}
        <div class="hero__mob-actions">
          <button type="button" class="btn btn--orange" data-lead-open>Проверить участок бесплатно</button>
          <a class="btn btn--ghost" href="/kalkulyator-proektirovaniya/">Рассчитать смету онлайн</a>
        </div>
        <div class="hero-cinema__cards">
          <div class="hero-kpi"><b>Бесплатно</b><span>проверка участка и посадка до договора</span></div>
          <div class="hero-kpi"><b>от 15 дней</b><span>эскиз и посадка, проект для РНС — от 40 дней</span></div>
          <div class="hero-kpi"><b>1 500+</b><span>проектов коммерческих зданий с 2014 года</span></div>
          <div class="hero-kpi"><b>до РНС и РнВ</b><span>допуски СРО и фиксированные сроки в договоре</span></div>
        </div>
        <div class="hero-slider__dots" role="tablist" aria-label="Реализованные объекты">${dotsHtml}</div>
      </div>
    </section>`;
}

function stats(b) {
  const items = (b.items || []).map((it) => {
    const digits = esc(it.value).replace(/\D/g, '');
    return `<div class="stat"><b data-count="${digits}" data-suffix="${esc(it.suffix)}">${esc(it.value)}</b><span>${esc(it.label)}</span></div>`;
  }).join('');
  return `<section class="section section--stats${themeClass(b.theme)}"${anchorAttr(b) || ' id="why"'}>
      <div class="container">
        ${head(b, b.theme === 'dark')}
        <div class="stats stats--row">${items}</div>
      </div>
    </section>`;
}

export const TYPES_CONTACT = `<div class="types__contact">
            <span class="types__contact-label">или свяжитесь напрямую</span>
            <a class="types__phone" href="tel:+79105319508">+7 (910) 531-95-08</a>
            <div class="types__msgs">
              <a class="msg-btn msg-btn--tg" href="https://t.me/Sferaproekt" target="_blank" rel="noopener" aria-label="Написать в Telegram"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.94 4.64 18.9 19c-.22 1.01-.83 1.26-1.68.78l-4.64-3.42-2.24 2.16c-.25.25-.46.46-.93.46l.33-4.73 8.6-7.77c.37-.33-.08-.52-.58-.19l-10.63 6.7-4.58-1.43c-1-.31-1.01-1 .21-1.48l17.9-6.9c.83-.31 1.56.19 1.29 1.48z"/></svg></a>
              <a class="msg-btn msg-btn--max" href="https://max.ru/u/f9LHodD0cOJnnRGxFYuB6jjD595V60rUP_dC4slTL9vbu1ZBiY3dTpJfwj0" target="_blank" rel="noopener" aria-label="Написать в MAX"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.5 3 2 6.9 2 11.6c0 2.5 1.3 4.7 3.3 6.2-.12 1.1-.7 2.6-1.6 3.7 1.8-.2 3.6-.9 4.9-1.8 1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z"/></svg></a>
              <a class="msg-btn msg-btn--wa" href="https://wa.me/79105319508" target="_blank" rel="noopener" aria-label="WhatsApp"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.82c0 4.54-3.69 8.23-8.23 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.47c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z"/></svg></a>
            </div>
          </div>`;

function types(b) {
  // У направлений с готовой посадочной страницей карточка — ссылка,
  // у остальных остаётся вызов формы заявки.
  const cards = (b.cards || []).map((c) => {
    const media = `<div class="type-card__photo" style="--g1:${esc(c.g1)};--g2:${esc(c.g2)}">
              <img decoding="async" src="${esc(c.img)}" alt="${esc(c.alt)}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" />
            </div>
            <div class="type-card__body">
              <h3>${esc(c.title)}</h3>
              <p>${esc(c.text)}</p>
            </div>
            <span class="type-card__arrow">→</span>`;
    return c.href
      ? `<a class="type-card" href="${esc(c.href)}" aria-label="${esc(c.title)} — проектирование под ключ">
            ${media}
          </a>`
      : `<article class="type-card" data-lead-open data-lead-title="${esc(c.title)} — проектирование под ключ" data-lead-sub="Оставьте заявку — перезвоним за 15 минут и бесплатно проконсультируем" role="button" tabindex="0" aria-label="Оставить заявку: ${esc(c.title)}">
            ${media}
          </article>`;
  }).join('');
  return `<section class="section section--dark" id="types">
      <div class="container">
        ${head(b, true)}
        ${HINT('types')}
        <div class="types">${cards}</div>
        <div class="types__cta">
          <div class="types__cta-main">
            <p>${boldMd(b.cta_text)}</p>
            <div class="types__actions">
              <button type="button" class="btn btn--orange" data-lead-open data-lead-title="Уточнить по типу объекта" data-lead-sub="Опишите задачу и участок — перезвоним за 15 минут и подскажем план действий">${esc(b.cta_button)}</button>
              <a class="btn btn--ghost btn--on-dark" href="#kalkulyator-proektirovaniya">Рассчитать стоимость →</a>
            </div>
          </div>
          ${TYPES_CONTACT}
        </div>
      </div>
    </section>`;
}

function services(b) {
  // Карточка ведёт на страницу услуги: с главной должен быть переход туда,
  // где услуга расписана, а заявку человек оставит уже оттуда.
  // Если страницы под услугу нет, карточка по-прежнему открывает форму.
  const items = (b.items || []).map((s) => {
    const inner = `<span class="service__num">${esc(s.num)}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>`;
    return s.href
      ? `<a class="service" href="${esc(s.href)}">${inner}</a>`
      : `<article class="service" data-lead-open data-lead-title="${esc(s.title)}" data-lead-sub="Оставьте заявку — перезвоним за 15 минут и бесплатно проконсультируем" role="button" tabindex="0" aria-label="Оставить заявку: ${esc(s.title)}">${inner}</article>`;
  }).join('');
  // Под сеткой — переход в раздел услуг: на главной показываем срез,
  // полный список процедур живёт на /uslugi/.
  const more = b.moreHref
    ? `<div class="services__more">
          <a class="btn btn--ghost" href="${esc(b.moreHref)}">${esc(b.moreLabel || 'Смотреть все услуги')}</a>
          ${b.moreNote ? `<span>${esc(b.moreNote)}</span>` : ''}
        </div>`
    : '';
  return `<section class="section" id="services">
      <div class="container">
        ${head(b, false)}
        ${HINT('services')}
        <div class="services">${items}</div>
        ${more}
      </div>
    </section>`;
}

function portfolio(b) {
  return `<section class="section section--mist" id="projects">
      <div class="container">
        ${head(b, false)}
        ${HINT('projects')}
        <div class="projects">
          <!-- CASES:AUTO -->
        </div>
        <p class="projects-all"><a href="/proekty/">Все реализованные проекты и кейсы →</a></p>
      </div>
    </section>`;
}

function telegram(b) {
  const items = (b.items || []).map((it, i) =>
    `<div class="tg__item">
            <span class="tg__ico">${F.TG_ICONS[i] || F.TG_ICONS[0]}</span>
            <div>
              <h3>${esc(it.title)}</h3>
              <p>${esc(it.text)}</p>
            </div>
          </div>`).join('');
  return `<section class="section" id="telegram">
      <div class="container tg">
        <div class="tg__features">${items}</div>
        ${F.TG_CHANNELS}
      </div>
    </section>`;
}

function audit(b) {
  const list = (b.list || []).map((l) => `<li><span>${esc(l.num)}</span> ${esc(l.text)}</li>`).join('');
  return `<section class="section section--audit" id="audit">
      <div class="container audit">
        <div class="audit__info">
          <h2 class="h2">${esc(b.heading)}</h2>
          <p class="section__desc">${esc(b.sub)}</p>
          <ul class="audit__list">${list}</ul>
        </div>
        ${F.AUDIT_FORM}
      </div>
    </section>`;
}

function about(b) {
  const paras = (b.paras || []).map((p) => `<p>${esc(p)}</p>`).join('');
  const arr = (b.badges || []);
  // Документы показываем открытыми превью-карточками; клик открывает изображение во всплывающем окне.
  const docIco = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v5h5"/><path d="M7 3h7l5 5v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/></svg>';
  const docs = arr.filter((x) => x && typeof x === 'object' && (x.file || x.placeholder)).map((x) => {
    const label = esc(x.label), file = x.file ? esc(x.file) : '', preview = x.preview ? esc(x.preview) : '', full = x.full ? esc(x.full) : preview;
    const thumb = preview
      ? `<span class="doc-card__thumb"><img src="${preview}" alt="${label}" width="400" height="560" loading="lazy" decoding="async" /></span>`
      : `<span class="doc-card__thumb doc-card__thumb--empty">${docIco}</span>`;
    if (!file) {
      return `<div class="doc-card doc-card--ph">${thumb}<span class="doc-card__cap">${label}<i class="doc-card__soon">Скоро добавим</i></span></div>`;
    }
    const target = full || file;
    return `<a class="doc-card" href="${target}" data-doc="${target}" data-doc-img="${full}" data-doc-title="${label}" rel="noopener">${thumb}<span class="doc-card__cap">${label}<i>Посмотреть ↗</i></span></a>`;
  }).join('');
  // Метки без файла оставляем маленькими бейджами под текстом.
  const badges = arr.filter((x) => !(x && typeof x === 'object' && (x.file || x.placeholder))).map((x) => {
    const label = (x && typeof x === 'object') ? esc(x.label) : esc(x);
    return `<span class="badge">${label}</span>`;
  }).join('');
  const hasDocs = docs.length > 0;
  const geo = `<section class="section geo" id="geo">
      <div class="container">
        <div class="geo__head">
          <span class="geo__eyebrow">Объекты 2026 на карте</span>
          <h2 class="h2">География объектов</h2>
          <p class="geo__sub">Каждая точка — реальный объект 2026 года по его адресу (Москва, Московская, Тверская и другие области). Нажмите на точку — увидите тип объекта и точный адрес.</p>
        </div>
        <div class="geo__stats">
          <div class="geo__stat"><b>41</b><span>объект в 2026</span></div>
          <div class="geo__stat"><b>4</b><span>региона присутствия (ЦФО)</span></div>
          <div class="geo__stat"><b>11</b><span>типов объектов</span></div>
        </div>
        <div class="geo__mapwrap">
          <div id="projectsMap" class="geo__map" role="region" aria-label="Карта реализованных объектов «Сферы» по Москве, области и Тверской области"></div>
          <span class="geo__hint">Нажмите на точку</span>
        </div>
      </div>
    </section>`;
  return `${geo}
    <section class="section" id="about">
      <div class="container about${hasDocs ? '' : ' about--solo'}">
        <div class="about__text">
          <h2 class="h2">${esc(b.heading)}</h2>
          ${paras}
          ${badges ? `<div class="about__badges">${badges}</div>` : ''}
          <a class="btn btn--orange about__reestr" href="/assets/docs/obekty-2026.html" target="_blank" rel="noopener">Смотреть объекты 2026 →</a>
        </div>
        ${hasDocs ? `<div class="about__docs">${docs}</div>` : ''}
      </div>
    </section>`;
}

function stages(b) {
  // Горизонтальный таймлайн: линия прогресса заполняется по мере прокрутки,
  // узлы загораются один за другим (класс is-on ставит main.js).
  // Карточки чередуются над и под линией — на мобильном лента разворачивается
  // в вертикальный список, линия уходит влево.
  const list = b.items || [];
  const items = list.map((s, i) =>
    `<article class="flow__step flow__step--${i % 2 ? 'down' : 'up'}" style="--i:${i}">
            <div class="flow__card">
              <h3>${esc(s.title)}</h3>
              <p>${esc(s.text)}</p>
            </div>
            <div class="flow__node" aria-hidden="true">
              <span class="flow__ico">${F.STAGE_ICONS[i] || F.STAGE_ICONS[0]}</span>
              <span class="flow__num">${esc(String(s.num || i + 1)).padStart(2, '0')}</span>
            </div>
          </article>`).join('\n          ');
  return `<section class="section section--dark" id="stages">
      <div class="container">
        ${head(b, true)}
        <div class="flow" data-flow style="--steps:${list.length}">
          <div class="flow__rail" aria-hidden="true"><span class="flow__rail-fill"></span></div>
          ${items}
        </div>
      </div>
    </section>`;
}

function team(b) {
  return `<section class="section section--mist" id="team">
      <div class="container">
        <div class="section__head"><h2 class="h2">${esc(b.heading)}</h2></div>
        <div class="team">
          <div class="team__photo"><img decoding="async" src="${esc(b.img)}" alt="Команда «Сфера»" width="${esc(b.img_w)}" height="${esc(b.img_h)}" loading="lazy" /></div>
        </div>
      </div>
    </section>`;
}

function faq(b) {
  const items = (b.items || []).map((q) =>
    `<details class="faq__item"><summary>${esc(q.q)}<i></i></summary><div class="faq__a">${esc(q.a)}</div></details>`).join('');
  return `<section class="section" id="faq">
      <div class="container">
        <div class="section__head"><h2 class="h2">${esc(b.heading)}</h2></div>
        <div class="faq">${items}</div>
        <p class="projects-all"><a href="/voprosy/">Все вопросы и ответы — 30 штук →</a></p>
      </div>
    </section>`;
}

function final(b) {
  return `<section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text">
          <h2 class="h2">${esc(b.heading)}</h2>
          <p>${esc(b.text)}</p>
          <div class="final__msg">
            <span class="final__msg-label">Или напишите нам в мессенджер:</span>
            <div class="final__msg-row">
              <a class="msg-btn msg-btn--wa" href="https://wa.me/79105319508" target="_blank" rel="noopener" aria-label="Написать в WhatsApp"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.82c0 4.54-3.69 8.23-8.23 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.47c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z"/></svg></a>
              <a class="msg-btn msg-btn--tg" href="https://t.me/ProektSfera" target="_blank" rel="noopener" aria-label="Написать в Telegram"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.94 4.64 18.9 19c-.22 1.01-.83 1.26-1.68.78l-4.64-3.42-2.24 2.16c-.25.25-.46.46-.93.46l.33-4.73 8.6-7.77c.37-.33-.08-.52-.58-.19l-10.63 6.7-4.58-1.43c-1-.31-1.01-1 .21-1.48l17.9-6.9c.83-.31 1.56.19 1.29 1.48z"/></svg></a>
              <a class="msg-btn msg-btn--max" href="https://max.ru/u/f9LHodD0cOJnnRGxFYuB6jjD595V60rUP_dC4slTL9vbu1ZBiY3dTpJfwj0" target="_blank" rel="noopener" aria-label="Написать в MAX"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.5 3 2 6.9 2 11.6c0 2.5 1.3 4.7 3.3 6.2-.12 1.1-.7 2.6-1.6 3.7 1.8-.2 3.6-.9 4.9-1.8 1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z"/></svg></a>
            </div>
            <a class="final__phone" href="tel:+79105319508">+7 (910) 531-95-08</a>
          </div>
        </div>
        ${F.FINAL_FORM}
      </div>
    </section>`;
}

/* ---------- ГЕНЕРИЧЕСКИЕ ТИПЫ (для НОВЫХ блоков) ---------- */

function text(b) {
  return `<section class="section${themeClass(b.theme)}"${anchorAttr(b)}>
      <div class="container">
        ${head(b, b.theme === 'dark')}
        <div class="block-prose">${md(b.body)}</div>
      </div>
    </section>`;
}

function textImage(b) {
  const img = b.image ? `<div class="about__visual"><img decoding="async" src="${esc(b.image)}" alt="${esc(b.alt) || esc(b.heading)}" width="1200" height="800" loading="lazy" /></div>` : '';
  return `<section class="section${themeClass(b.theme)}"${anchorAttr(b)}>
      <div class="container about">
        <div class="about__text">${b.heading ? `<h2 class="h2">${esc(b.heading)}</h2>` : ''}${md(b.body)}</div>
        ${img}
      </div>
    </section>`;
}

function features(b) {
  const items = (b.items || []).map((it, i) =>
    `<div class="stage"><span class="stage__num">${i + 1}</span><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></div>`).join('');
  return `<section class="section${themeClass(b.theme)}"${anchorAttr(b)}>
      <div class="container">
        ${head(b, b.theme === 'dark')}
        <div class="stages">${items}</div>
      </div>
    </section>`;
}

function cta(b) {
  const btn = b.button_label ? `<button type="button" class="btn btn--orange btn--block" data-lead-open>${esc(b.button_label)}</button>` : '';
  return `<section class="section section--final"${anchorAttr(b)}>
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text">${b.heading ? `<h2 class="h2">${esc(b.heading)}</h2>` : ''}${b.text ? `<p>${esc(b.text)}</p>` : ''}</div>
        ${btn}
      </div>
    </section>`;
}

// Блок «Полезные статьи» на главной: перелинковка с экспертной базой.
// Можно задать конкретные slug'и в поле "slugs", иначе берутся первые по order.
function articlesBlock(b) {
  const all = getAllArticles();
  const picked = Array.isArray(b.slugs) && b.slugs.length
    ? b.slugs.map((s) => all.find((a) => a.slug === s)).filter(Boolean)
    : all.slice(0, b.limit || 3);
  const cards = picked.map((a) => {
    const c = articleCover(a);
    const img = c.cover
      ? `<img class="article-card__img" src="${c.cover}" alt="${esc(a.title)}" width="640" height="360" loading="lazy" decoding="async" />`
      : '';
    return `<a class="article-card" href="/articles/${a.slug}/">
        <div class="article-card__cover" style="--g1:${c.g1};--g2:${c.g2}">${img}<span class="article-card__cat">${esc(a.category)}</span></div>
        <div class="article-card__body"><h3>${esc(a.title)}</h3><p>${esc(a.description)}</p><span class="article-card__more">Читать статью →</span></div>
      </a>`;
  }).join('');
  return `<section class="section${themeClass(b.theme)}"${anchorAttr(b)}>
      <div class="container">
        ${head(b, b.theme === 'dark')}
        <div class="articles-grid${picked.length === 5 ? ' articles-grid--5' : ''}">${cards}</div>
        <p class="articles-all"><a href="/articles/">${esc(b.link_label || 'Все статьи о проектировании и РНС')} →</a></p>
      </div>
    </section>`;
}

/* Блок канала в Дзене: слева — о чём канал, справа — карточка-переход. */
function dzenBlock(b) {
  const url = esc(b.url || DZEN_URL);
  const items = (b.items || []).map((t) =>
    `<li><i aria-hidden="true">${F.DZEN_MARK}</i><span>${boldMd(t)}</span></li>`).join('');
  const tags = (b.tags || []).map((t) => `<span>${esc(t)}</span>`).join('');
  return `<section class="section${themeClass(b.theme)}"${anchorAttr(b)}>
      <div class="container dzen">
        <div class="dzen__text">
          ${head(b, b.theme === 'dark')}
          <ul class="dzen__list">${items}</ul>
        </div>
        <a class="dzen__card" href="${url}" target="_blank" rel="noopener" aria-label="${esc(b.cta || 'Читать канал в Дзене')}">
          <span class="dzen__glow" aria-hidden="true"></span>
          <span class="dzen__watermark" aria-hidden="true">${F.DZEN_MARK}</span>
          <span class="dzen__brand"><i aria-hidden="true">${F.DZEN_MARK}</i>${esc(b.label || 'Дзен')}</span>
          <b class="dzen__name">${esc(b.channel || 'Сфера')}</b>
          <span class="dzen__desc">${esc(b.card_text || '')}</span>
          ${tags ? `<span class="dzen__tags">${tags}</span>` : ''}
          <span class="dzen__btn">${esc(b.cta || 'Читать канал в Дзене')} <i aria-hidden="true">→</i></span>
        </a>
      </div>
    </section>`;
}

const RENDERERS = {
  hero, stats, types, services, portfolio, telegram, audit, about, stages, team, faq, final,
  text, text_image: textImage, features, cta, articles: articlesBlock, dzen: dzenBlock,
  html: (b) => esc(b.html)
};

function renderBlock(b) {
  if (!b || !b.type) return '';
  const fn = RENDERERS[b.type];
  return fn ? fn(b) : esc(b.html || '');
}

export function renderBlocks() {
  return getBlocks().map(renderBlock).join('\n\n');
}

export function renderTelegram() {
  const b = getBlocks().find((x) => x && x.type === 'telegram');
  return b ? telegram(b) : '';
}

/* Разметка организации и сайта. Живёт в content/parts/system.html, но часть
   страниц этот блок не подключает — для них отдаём её отдельно. */
export function orgJsonLd() {
  const html = fs.readFileSync(path.join(process.cwd(), 'content', 'parts', 'system.html'), 'utf8');
  const found = html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || [];
  return found.filter((x) => /"Organization"|"WebSite"/.test(x)).join('');
}

/* ---------- РАЗМЕТКА ХЛЕБНЫХ КРОШЕК ----------
   Яндекс использует её для «навигационной цепочки» в сниппете,
   поэтому она нужна на всех страницах глубже главной. */
export function breadcrumbJsonLd(items) {
  const DOMAIN = 'https://проектирование-под-ключ.рф';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem', position: i + 1, name: it.name, item: DOMAIN + it.path
    }))
  };
  return '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
}

/* ---------- ШАПКА / ПОДВАЛ ---------- */

export function renderHeader(h) {
  const hasArticles = (h.nav || []).some((n) => n && n.href === '/articles/');
  const nav = (h.nav || []).map((n) => {
    const cls = n.cta ? ' class="nav__cta"' : (n.more ? ' class="nav__more"' : '');
    return `<a href="${esc(n.href)}"${cls}>${esc(n.label)}</a>`;
  }).join('\n        ');
  return `<header class="header" id="top">
    <div class="container header__inner">
      <a href="/" class="logo" aria-label="Сфера — на главную">
        <img src="/assets/logo.png?v=2" alt="Сфера — проектирование коммерческой недвижимости" class="logo__img" width="1640" height="360" />
      </a>
      <nav class="nav" id="nav">
        ${nav}
        ${hasArticles ? '' : `<a href="/articles/" class="nav__more">${esc(h.articles_label)}</a>`}
        <a href="/kalkulyator-proektirovaniya/" class="nav__more nav__calc">Калькулятор проектирования</a>
        <a href="/kalkulyator-byudzheta/" class="nav__more nav__calc">Калькулятор бюджета</a>
        <a href="${DZEN_URL}" class="nav__more nav__dzen" target="_blank" rel="noopener">Наш канал в Дзене</a>
        <a href="${esc(h.phone_href)}" class="nav__more nav__phone">${esc(h.phone)}</a>
        <button type="button" class="btn btn--orange nav__more nav__lead-btn" data-lead-open>${esc(h.cta_label)}</button>
      </nav>
      <a href="/articles/" class="header__articles">${esc(h.articles_label)}</a>
      <a href="/kalkulyator-proektirovaniya/" class="header__calc" title="Калькулятор стоимости проектирования и РНС">
        <i aria-hidden="true"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="2" width="14" height="16" rx="2.5"/><path d="M6.5 5.5h7M6.5 9.5h2M11.5 9.5h2M6.5 13h2M11.5 13h2"/></svg></i><span>Калькулятор</span>
      </a>
      <a href="${DZEN_URL}" class="header__dzen" target="_blank" rel="noopener" title="Канал компании «Сфера» в Дзене">
        <i aria-hidden="true">${F.DZEN_MARK}</i><span>Дзен</span>
      </a>
      <div class="header__contacts">
        <a href="${esc(h.phone_href)}" class="header__phone">${esc(h.phone)}</a>
        <span class="header__hours">${esc(h.hours)}</span>
      </div>
      <button type="button" class="btn btn--primary header__cta" data-lead-open>${esc(h.cta_label)}</button>
      ${F.BURGER}
    </div>
  </header>`;
}

export function renderFooter(f) {
  const nav = (f.nav || []).map((n) =>
    `<a href="${esc(n.href)}"${n.quiz ? ' data-quiz-open' : ''}>${esc(n.label)}</a>`).join('\n        ');
  const extra = (f.contacts_extra || []).map((x) => `<span>${esc(x)}</span>`).join('\n        ');
  const req = (f.req || []).map((x) => `<span>${esc(x)}</span>`).join('\n        ');
  return `<footer class="footer">
    <div class="container footer__inner">
      <div class="footer__col footer__col--brand">
        <a href="/" class="logo logo--light">
          <img src="/assets/logo.png?v=2" alt="Сфера" class="logo__img" width="1640" height="360" />
        </a>
        <p>${esc(f.about_text)}</p>
        <a class="footer__map" href="/karta-sayta/">Карта сайта</a>
      </div>
      <div class="footer__col">
        <p class="footer__col-title">${esc(f.nav_title)}</p>
        ${nav}
      </div>
      <div class="footer__col">
        <p class="footer__col-title">${esc(f.contacts_title)}</p>
        <a href="${esc(f.phone_href)}">${esc(f.phone)}</a>
        <a href="${esc(f.email_href)}">${esc(f.email)}</a>
        ${extra}
      </div>
      <div class="footer__col footer__col--req">
        <p class="footer__col-title">${esc(f.req_title)}</p>
        <div class="footer__reqs">${req}</div>
      </div>
    </div>
    <div class="container footer__credit">
      <span class="footer__credit-label">Разработка сайта и маркетинг</span>
      <a class="footer__site-btn" href="https://karatsapov.ru/" target="_blank" rel="noopener">
        <span class="footer__site-btn-dot" aria-hidden="true"></span>
        <span>Карацапов&nbsp;Даниил</span>
        <b>Маркетинг</b>
        <i aria-hidden="true">→</i>
      </a>
    </div>
    <div class="container footer__bottom">
      <span>${esc(f.copyright)}</span>
      <span class="footer__legal">
        <a href="/politika-konfidencialnosti/">${esc(f.privacy_label)}</a>
        <a href="/soglasie-na-obrabotku-personalnyh-dannyh/">Согласие на обработку ПДн</a>
      </span>
    </div>
  </footer>`;
}
