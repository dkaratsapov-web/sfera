import fs from 'fs';
import path from 'path';
import { marked } from 'marked';
import * as F from './fragments.js';

const file = path.join(process.cwd(), 'content', 'home.blocks.json');

export function getBlocks() {
  if (!fs.existsSync(file)) return [];
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return Array.isArray(data) ? data : (data.blocks || []);
}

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
  const utp = (b.utp || []).map((x) => `<li>${boldMd(x)}</li>`).join('');
  return `<section class="hero" id="lead">
      ${F.HERO_BG}
      <div class="container">
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> ${esc(b.eyebrow)}</span>
            <h1 class="hero__title">
              ${esc(b.title_before)} <span class="accent">${esc(b.title_accent)}</span> ${esc(b.title_after)}
            </h1>
            <p class="hero__subhead">${esc(b.subhead_before)} <span class="accent">${esc(b.subhead_accent)}</span></p>
            <p class="hero__lead">${esc(b.lead)}</p>
            <ul class="hero__utp-dots">${utp}</ul>
          </div>
          ${F.HERO_MOCKUP}
        </div>
        ${F.HERO_FORM}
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

function types(b) {
  const cards = (b.cards || []).map((c) =>
    `<article class="type-card" data-lead-open data-lead-title="${esc(c.title)} — проектирование под ключ" data-lead-sub="Оставьте заявку — перезвоним за 15 минут и бесплатно проконсультируем" role="button" tabindex="0" aria-label="Оставить заявку: ${esc(c.title)}">
            <div class="type-card__photo" style="--g1:${esc(c.g1)};--g2:${esc(c.g2)}">
              <img decoding="async" src="${esc(c.img)}" alt="${esc(c.alt)}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" />
            </div>
            <div class="type-card__body">
              <h3>${esc(c.title)}</h3>
              <p>${esc(c.text)}</p>
            </div>
            <span class="type-card__arrow">→</span>
          </article>`).join('');
  return `<section class="section section--dark" id="types">
      <div class="container">
        ${head(b, true)}
        ${HINT('types')}
        <div class="types">${cards}</div>
        <div class="types__cta">
          <p>${boldMd(b.cta_text)}</p>
          <form class="types__form form" data-form="types">
            <label class="field"><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">${esc(b.cta_button)}</button>
          </form>
        </div>
      </div>
    </section>`;
}

function services(b) {
  const items = (b.items || []).map((s) =>
    `<a class="service" href="#lead"><span class="service__num">${esc(s.num)}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></a>`).join('');
  return `<section class="section" id="services">
      <div class="container">
        ${head(b, false)}
        ${HINT('services')}
        <div class="services">${items}</div>
        ${F.SERVICES_FORM}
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
        ${F.TG_QR}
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
  const badges = (b.badges || []).map((x) => {
    const label = (x && typeof x === 'object') ? esc(x.label) : esc(x);
    const file = (x && typeof x === 'object') ? esc(x.file) : '';
    const ico = '<svg class="badge__ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v5h5"/><path d="M7 3h7l5 5v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/></svg>';
    return file
      ? `<a class="badge badge--doc" href="${file}" target="_blank" rel="noopener">${ico}${label}</a>`
      : `<span class="badge">${label}</span>`;
  }).join('');
  return `<section class="section" id="about">
      <div class="container about">
        <div class="about__text">
          <h2 class="h2">${esc(b.heading)}</h2>
          ${paras}
          <div class="about__badges">${badges}</div>
        </div>
        ${F.ABOUT_MAP}
      </div>
    </section>`;
}

function stages(b) {
  const items = (b.items || []).map((s) =>
    `<div class="stage"><span class="stage__num">${esc(s.num)}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`).join('');
  return `<section class="section section--dark" id="stages">
      <div class="container">
        ${head(b, true)}
        ${HINT('stages')}
        <div class="stages">${items}</div>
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
  const img = b.image ? `<div class="about__visual"><img decoding="async" src="${esc(b.image)}" alt="${esc(b.alt) || esc(b.heading)}" loading="lazy" /></div>` : '';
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

const RENDERERS = {
  hero, stats, types, services, portfolio, telegram, audit, about, stages, team, faq, final,
  text, text_image: textImage, features, cta,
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

/* ---------- ШАПКА / ПОДВАЛ ---------- */

export function renderHeader(h) {
  const nav = (h.nav || []).map((n) => {
    const cls = n.cta ? ' class="nav__cta"' : (n.more ? ' class="nav__more"' : '');
    return `<a href="${esc(n.href)}"${cls}>${esc(n.label)}</a>`;
  }).join('\n        ');
  return `<header class="header" id="top">
    <div class="container header__inner">
      <a href="/#top" class="logo" aria-label="Сфера — на главную">
        ${F.LOGO_HEADER}
        <span class="logo__text">${esc(h.logo_text)}</span>
      </a>
      <nav class="nav" id="nav">
        ${nav}
      </nav>
      <a href="/articles/" class="header__articles">${esc(h.articles_label)}</a>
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
        <a href="/#top" class="logo logo--light">
          ${F.LOGO_FOOTER}
          <span class="logo__text">${esc(f.logo_text)}</span>
        </a>
        <p>${esc(f.about_text)}</p>
      </div>
      <div class="footer__col">
        <h4>${esc(f.nav_title)}</h4>
        ${nav}
      </div>
      <div class="footer__col">
        <h4>${esc(f.contacts_title)}</h4>
        <a href="${esc(f.phone_href)}">${esc(f.phone)}</a>
        <a href="${esc(f.email_href)}">${esc(f.email)}</a>
        ${extra}
      </div>
      <div class="footer__col">
        <h4>${esc(f.req_title)}</h4>
        ${req}
      </div>
    </div>
    <div class="container footer__credit">
      <span class="footer__credit-label">Разработка сайта и маркетинг</span>
      <a class="footer__site-btn" href="https://www.xn-----6kcaabbmngo7aadrlotojgvup6c4e.xn--p1ai/" target="_blank" rel="noopener">
        <span class="footer__site-btn-dot" aria-hidden="true"></span>
        <span>Карацапов&nbsp;Даниил</span>
        <b>Маркетинг</b>
        <i aria-hidden="true">→</i>
      </a>
    </div>
    <div class="container footer__bottom">
      <span>${esc(f.copyright)}</span>
      <a href="#">${esc(f.privacy_label)}</a>
    </div>
  </footer>`;
}
