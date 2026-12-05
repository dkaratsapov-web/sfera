import { clampTitle, clampDesc } from './seoClamp';
import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram } from './getBlocks';
import { renderQuiz } from './getQuiz';
import { getAllCases } from './getCases';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
const readFile = (p) => fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Страницы кейсов живут в /proekty/<адрес>/ и собираются из тех же файлов
   content/cases/*.md, что и карточки портфолио: контент не дублируется. */
const PREFIX = '/proekty/';

export function getCasePages() {
  return getAllCases().filter((c) => typeof c.page === 'string' && c.page.indexOf(PREFIX) === 0 && c.page.length > PREFIX.length);
}

export function caseSlug(c) {
  return c.page.slice(PREFIX.length).replace(/\/$/, '');
}

export function getCaseBySlug(slug) {
  return getCasePages().find((c) => caseSlug(c) === slug);
}

export function caseMeta(c) {
  const url = c.page;
  const title = c.metaTitle || c.title;
  const desc = c.metaDesc || c.lead;
  const img = c.preview || '/og.png?v=2';
  return {
    title,
    description: clampDesc(desc),
    alternates: { canonical: url },
    openGraph: { type: 'article', locale: 'ru_RU', url, siteName: 'СФЕРА', title, description: desc, images: [img] },
    twitter: { card: 'summary_large_image', title, description: desc, images: [img] }
  };
}

function leadForm(name, head, sub) {
  return `<form class="hero__cta-form form" data-form="${esc(name)}">
        <div class="hero__form-head"><b>${esc(head)}</b><span>${esc(sub)}</span></div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" /></label>
          <button type="submit" class="btn btn--orange">Проверить участок бесплатно</button>
        </div>
        <label class="consent"><input type="checkbox" required /><span>Я даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>`;
}

function blockHtml(b, idx) {
  if (!b) return '';
  const heading = String(b.heading || '');
  const isResult = /результат|итог/i.test(heading);
  const num = String(idx + 1).padStart(2, '0');
  let out = `<div class="case-card__top"><span class="case-card__num">${isResult ? 'Итог' : num}</span><h3>${esc(heading)}</h3></div>`;
  if (Array.isArray(b.items) && b.items.length) {
    out += `<ul class="case-check">${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  }
  if (b.text) out += `<p class="case-card__text">${esc(b.text)}</p>`;
  if (isResult) {
    out += `<div class="case-result__foot">
      <button type="button" class="btn btn--orange" data-lead-open data-lead-title="Хочу такой же результат по объекту" data-lead-sub="Пришлите кадастровый номер — проверим участок бесплатно и назовём сроки и бюджет">Хочу такой же результат →</button>
      <span>Бесплатная проверка участка по кадастру за 1 рабочий день</span>
    </div>`;
  }
  return `<div class="why-card why-card--case${isResult ? ' why-card--result' : ''}">${out}</div>`;
}

export function renderCasePage(c) {
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());
  const prefix = c.formPrefix || caseSlug(c);

  const specs = (c.specs || []).map((s) => `<li><span>${esc(s.label)}</span><b>${esc(s.value)}</b></li>`).join('');
  const dots = (c.card || []).filter((x) => x && x.value).map((x) => `<li>${esc(x.label)}: <b>${esc(x.value)}</b></li>`).join('');
  const blocks = (c.blocks || []).map((b, i) => blockHtml(b, i)).join('');
  const faq = Array.isArray(c.faq) ? c.faq : [];
  const faqHtml = faq.length
    ? `<section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Частые вопросы по этому объекту</h2></div>
      <div class="faq">${faq.map((q) => `<details class="faq__item"><summary>${esc(q.question)}<i></i></summary><div class="faq__a">${esc(q.answer)}</div></details>`).join('')}</div>
    </div></section>` : '';

  const gallery = (c.gallery || []).length
    ? `<div class="case-gallery">${c.gallery.map((src, i) => `<img decoding="async" src="${esc(src)}" alt="${esc(c.title)} — фото объекта ${i + 2}" width="1280" height="720" loading="lazy" />`).join('')}</div>`
    : '';
  const hasPhoto = !!c.preview;
  const media = hasPhoto
    ? `<div class="audit__media"><img decoding="async" src="${esc(c.preview)}" alt="${esc(c.alt || c.title)}" width="1280" height="720" fetchpriority="high" style="width:100%;height:auto;border-radius:18px" />${gallery}</div>`
    : '';

  const links = (c.links || []).map((l) => `<a class="related-card related-card--plain" href="${esc(l.href)}"><span class="related-card__text"><b>${esc(l.text)}</b><i>${esc(l.note || '')}</i></span><span class="related-card__arr" aria-hidden="true">→</span></a>`).join('');
  const linksBlock = links
    ? `<section class="section section--mist"><div class="container">
      <div class="section__head"><h2 class="h2">Если у вас похожий объект</h2><p class="section__desc">Разборы процедур, сроков и требований по этому типу объектов и территории.</p></div>
      <div class="related related--grid">${links}</div>
    </div></section>` : '';

  const main = `<main>
    <section class="hero hero--split" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/proekty/">Реализованные проекты</a> — ${esc(c.title)}</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> ${esc(c.tag)}</span>
            <h1 class="hero__title">${esc(c.h1 || c.title)}</h1>
            <p class="hero__lead">${esc(c.lead)}</p>
            <ul class="hero__utp-dots">${dots}</ul>
          </div>
          ${leadForm(prefix + '-hero', 'Бесплатная консультация по вашему объекту', 'Перезвоним за 15 минут и оценим участок и сроки')}
        </div>
      </div>
    </section>

    <section class="section section--mist" id="object"><div class="container">
      <div class="audit audit--case${hasPhoto ? '' : ' audit--nophoto'}">
        <div class="audit__info">
          <div class="section__head section__head--inline"><h2 class="h2">Параметры объекта</h2><p class="section__desc">${esc(c.title)}.</p></div>
          <ul class="case-specs">${specs}</ul>
        </div>
        ${media}
      </div>
    </div></section>

    <section class="section" id="work"><div class="container">
      <div class="section__head"><h2 class="h2">Как шла работа</h2><p class="section__desc">Что получено, в чём была сложность объекта и что сделала наша команда.</p></div>
      <div class="why why--case">${blocks}</div>
    </div></section>

    ${linksBlock}

    

    ${faqHtml}

    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">Хотите такой же результат по своему объекту?</h2><p>Опишите объект и участок — бесплатно проверим, что на нём можно построить, и назовём сроки и порядок действий.</p></div>
        <form class="final__form form" data-form="${esc(prefix)}-final">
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

  const abs = DOMAIN.replace(/\/$/, '') + c.page;
  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Article',
      headline: c.h1 || c.title, name: c.title,
      description: c.metaDesc || c.lead,
      image: DOMAIN.replace(/\/$/, '') + (c.preview || '/og.png?v=2'),
      author: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN },
      publisher: { '@type': 'Organization', name: 'СФЕРА', logo: { '@type': 'ImageObject', url: DOMAIN + 'favicon.png' } },
      datePublished: c.date || '2026-10-13', dateModified: c.date || '2026-10-13',
      inLanguage: 'ru-RU', mainEntityOfPage: { '@type': 'WebPage', '@id': abs }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Реализованные проекты', item: DOMAIN + 'proekty/' },
        { '@type': 'ListItem', position: 3, name: c.title, item: abs }
      ]
    }) + '</script>' +
    (faq.length ? '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } }))
    }) + '</script>' : '');

  return header + '\n' + main + '\n' + footer + '\n' + system + jsonld;
}
