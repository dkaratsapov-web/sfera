import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from './getBlocks';
import { renderQuiz } from './getQuiz';

/**
 * Шаблон страницы «Разрешение на строительство <типа объекта>».
 *
 * Отличается от lib/objectTypePage.js по задаче: там — состав проекта и как
 * мы проектируем, здесь — процедура получения РНС для конкретного типа:
 * комплект документов, что проверяет орган, из-за чего отказывают, сроки.
 * Пара страниц (проектирование / РНС) ссылается друг на друга, чтобы
 * поисковик видел разные запросы, а не два ответа на один.
 */

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
const readFile = (p) => fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function leadForm(name, head, sub) {
  return `<form class="hero__cta-form form" data-form="${name}">
        <div class="hero__form-head"><b>${esc(head)}</b><span>${esc(sub)}</span></div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" required /></label>
          <button type="submit" class="btn btn--orange">Получить консультацию</button>
        </div>
        <label class="consent"><input type="checkbox" required checked /><span>Я даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>`;
}

export function rnsTypeMeta(c) {
  return {
    title: c.metaTitle,
    description: c.metaDesc,
    keywords: c.metaKw,
    alternates: { canonical: '/' + c.path },
    openGraph: {
      type: 'website', locale: 'ru_RU', url: '/' + c.path, siteName: 'СФЕРА',
      title: c.metaTitle, description: c.metaDesc, images: ['/og.png?v=2']
    },
    twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
  };
}

export function renderRnsTypePage(c) {
  const header = renderHeader({
    ...readJSON('header.json'),
    nav: [
      { label: 'Все объекты', href: '/razreshenie-na-stroitelstvo/', cta: true },
      { label: 'Документы', href: '#docs' },
      { label: 'Отказы', href: '#refusals' },
      { label: 'Сроки', href: '#terms' },
      { label: 'Вопросы', href: '#faq' },
      { label: 'Статьи', href: '/articles/', more: true }
    ]
  });
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());

  const utp = c.utp.map((x) => `<li>${x}</li>`).join('');
  const docs = c.docs.map((d, i) => `<div class="stage"><span class="stage__num">${i + 1}</span><h3>${esc(d.t)}</h3><p>${d.d}</p></div>`).join('');
  const checks = c.checks.map((x) => `<li><span>0${c.checks.indexOf(x) + 1}</span> ${x}</li>`).join('');
  const reasons = c.reasons.map((r) => `<div class="why-card"><div class="why-card__ico">!</div><h3>${esc(r.t)}</h3><p>${r.d}</p></div>`).join('');
  const cases = c.cases.map((x) => `<a class="project" href="${esc(x.href)}">
            <div class="project__img" style="--g1:#ff7a18;--g2:#ff5a1f"><img decoding="async" src="${esc(x.img)}" alt="${esc(x.title)} — объект бюро «Сфера»" loading="lazy" /></div>
            <div class="project__body">
              <span class="project__tag">${esc(x.tag)}</span>
              <h3>${esc(x.title)}</h3>
              <ul>${x.specs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
              <span class="project__more">Смотреть кейс →</span>
            </div>
          </a>`).join('\n          ');
  const steps = c.steps.map((s, i) => `<div class="stage"><span class="stage__num">${i + 1}</span><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></div>`).join('');
  const termRows = c.terms.map((t) => `<li><span>${esc(t.t)}</span><b>${esc(t.d)}</b></li>`).join('');
  const faqHtml = c.faq.map((q) => `<details class="faq__item"><summary>${esc(q.q)}<i></i></summary><div class="faq__a">${esc(q.a)}</div></details>`).join('');

  const main = `<main>
    <section class="hero hero--split" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/razreshenie-na-stroitelstvo/">Разрешение на строительство</a> — ${esc(c.crumb)}</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> ${esc(c.eyebrow)}</span>
            <h1 class="hero__title">${c.h1}</h1>
            <p class="hero__lead">${c.lead}</p>
            <ul class="hero__utp-dots">${utp}</ul>
          </div>
          ${leadForm(c.formPrefix + '-hero', c.formHead, c.formSub)}
        </div>
      </div>
    </section>

    <section class="section" id="docs"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.docsTitle)}</h2><p class="section__desc">${c.docsLead}</p></div>
      <div class="stages">${docs}</div>
    </div></section>

    <section class="section section--audit" id="checks"><div class="container audit">
      <div class="audit__info">
        <h2 class="h2">${esc(c.checksTitle)}</h2>
        <p class="section__desc">${c.checksLead}</p>
        <ul class="audit__list">${checks}</ul>
      </div>
      <div class="audit__media">
        <div class="types__cta-main">
          <p>${c.checksNote}</p>
          <form class="types__form form" data-form="${c.formPrefix}-checks">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Проверить участок</button>
            <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработкой персональных данных</a>.</p>
          </form>
        </div>
      </div>
    </div></section>

    <section class="section section--mist" id="refusals"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.reasonsTitle)}</h2><p class="section__desc">${c.reasonsLead}</p></div>
      <div class="why">${reasons}</div>
    </div></section>

    <section class="section section--dark" id="order"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">${esc(c.stepsTitle)}</h2><p class="section__desc">${c.stepsLead}</p></div>
      <div class="stages">${steps}</div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>${c.stepsCta}</p>
          <form class="types__form form" data-form="${c.formPrefix}-steps">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section" id="terms"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.termsTitle)}</h2><p class="section__desc">${c.termsLead}</p></div>
      <div class="audit">
        <div class="audit__info"><ul class="case-specs">${termRows}</ul></div>
        <div class="audit__media">
          <div class="types__cta-main">
            <p>${c.termsNote}</p>
            <form class="types__form form" data-form="${c.formPrefix}-terms">
              <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
              <button type="submit" class="btn btn--orange">Узнать срок по объекту</button>
              <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
            </form>
          </div>
        </div>
      </div>
    </div></section>

    <section class="section section--mist" id="cases"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.casesTitle)}</h2><p class="section__desc">${c.casesLead}</p></div>
      <div class="projects__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="projects">
          ${cases}
      </div>
      <p class="projects-all"><a href="/proekty/">Все реализованные проекты и кейсы →</a></p>
    </div></section>

    ${renderTelegram()}

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.faqTitle)}</h2></div>
      <div class="faq">${faqHtml}</div>
    </div></section>

    <section class="section seo"><div class="container">
      <h2 class="seo__title">${esc(c.seoTitle)}</h2>
      ${c.seoText.map((p) => `<p>${p}</p>`).join('')}
      <ul class="seo__tags">${c.seoTags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    </div></section>

    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">${esc(c.finalTitle)}</h2><p>${c.finalLead}</p></div>
        <form class="final__form form" data-form="${c.formPrefix}-final">
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" required /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Объект и участок</span><input type="text" name="object" placeholder="${esc(c.finalPlaceholder)}" /></label>
          <button type="submit" class="btn btn--orange btn--block">Отправить →</button>
          <p class="form__note">Отправляя данные, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
        </form>
      </div>
    </section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Service',
      serviceType: c.serviceType, name: c.metaTitle, description: c.metaDesc,
      url: DOMAIN + c.path,
      provider: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN, telephone: '+7 (910) 531-95-08' },
      areaServed: [{ '@type': 'AdministrativeArea', name: 'Москва' }, { '@type': 'AdministrativeArea', name: 'Московская область' }, { '@type': 'AdministrativeArea', name: 'Тверская область' }],
      hasOfferCatalog: {
        '@type': 'OfferCatalog', name: c.docsTitle,
        itemListElement: c.docs.map((d) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: d.t } }))
      }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Разрешение на строительство', item: DOMAIN + 'razreshenie-na-stroitelstvo/' },
        { '@type': 'ListItem', position: 3, name: c.crumb, item: DOMAIN + c.path }
      ]
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'HowTo',
      name: c.stepsTitle, description: c.stepsLead.replace(/<[^>]+>/g, ''),
      step: c.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.t, text: s.d }))
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: c.faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } }))
    }) + '</script>';

  return header + main + system + footer + '<div class="toast" id="toast"></div>' + jsonld;
}
