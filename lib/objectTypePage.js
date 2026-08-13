import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from './getBlocks';
import { renderQuiz } from './getQuiz';

/**
 * Шаблон посадочной страницы под тип объекта (магазин, склад, производство…).
 * Данные страницы задаются конфигом — см. app/proektirovanie/<тип>/page.jsx.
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

export function objectTypeMeta(c) {
  return {
    title: c.metaTitle,
    description: c.metaDesc,
    keywords: c.metaKw,
    alternates: { canonical: '/' + c.path },
    openGraph: {
      type: 'website', locale: 'ru_RU', url: '/' + c.path, siteName: 'СФЕРА',
      title: c.metaTitle, description: c.metaDesc, images: [c.ogImage || '/og.png?v=2']
    },
    twitter: { card: 'summary_large_image', images: [c.ogImage || '/og.png?v=2'] }
  };
}

export function renderObjectTypePage(c) {
  const header = renderHeader({
    ...readJSON('header.json'),
    nav: [
      { label: 'Получение РНС', href: '/razreshenie-na-stroitelstvo/', cta: true },
      { label: 'Что входит', href: '#scope' },
      { label: 'Наши объекты', href: '#cases' },
      { label: 'Вопросы', href: '#faq' },
      { label: 'Контакты', href: '#contact' },
      { label: 'Статьи', href: '/articles/', more: true }
    ]
  });
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());

  const utp = c.utp.map((x) => `<li>${x}</li>`).join('');
  const scope = c.scope.map((s) => `<div class="why-card"><div class="why-card__ico">${s.n}</div><h3>${esc(s.t)}</h3><p>${s.d}</p></div>`).join('');
  const features = c.features.map((f) => `<div class="stage"><span class="stage__num">${f.n}</span><h3>${esc(f.t)}</h3><p>${esc(f.d)}</p></div>`).join('');
  const cases = c.cases.map((x) => `<a class="project" href="${esc(x.href)}">
            <div class="project__img" style="--g1:#ff7a18;--g2:#ff5a1f"><img decoding="async" src="${esc(x.img)}" alt="${esc(x.title)} — проект бюро «Сфера»" loading="lazy" /></div>
            <div class="project__body">
              <span class="project__tag">${esc(x.tag)}</span>
              <h3>${esc(x.title)}</h3>
              <ul>${x.specs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
              <span class="project__more">Смотреть кейс →</span>
            </div>
          </a>`).join('\n          ');
  const stages = c.stages.map((s, i) => `<div class="stage"><span class="stage__num">${i + 1}</span><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></div>`).join('');
  const priceRows = c.price.map((p) => `<li><span>${esc(p.t)}</span><b>${esc(p.d)}</b></li>`).join('');
  const faqHtml = c.faq.map((q) => `<details class="faq__item"><summary>${esc(q.q)}<i></i></summary><div class="faq__a">${esc(q.a)}</div></details>`).join('');

  const main = `<main>
    <section class="hero hero--split" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/proektirovanie/">Проектирование</a> — ${esc(c.crumb)}</nav>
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

    <section class="section" id="scope"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.scopeTitle)}</h2><p class="section__desc">${c.scopeLead}</p></div>
      <div class="why">${scope}</div>
    </div></section>

    <section class="section section--dark" id="features"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">${esc(c.featuresTitle)}</h2><p class="section__desc">${c.featuresLead}</p></div>
      <div class="stages">${features}</div>
    </div></section>

    <section class="section section--mist" id="cases"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.casesTitle)}</h2><p class="section__desc">${c.casesLead}</p></div>
      <div class="projects__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="projects">
          ${cases}
      </div>
      <p class="projects-all"><a href="/proekty/">Все реализованные проекты и кейсы →</a></p>
    </div></section>

    <section class="section" id="price"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.priceTitle)}</h2><p class="section__desc">${c.priceLead}</p></div>
      <div class="audit">
        <div class="audit__info"><ul class="case-specs">${priceRows}</ul></div>
        <div class="audit__media">
          <div class="types__cta-main">
            <p>${c.priceNote}</p>
            <form class="types__form form" data-form="${c.formPrefix}-price">
              <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
              <button type="submit" class="btn btn--orange">Рассчитать проект</button>
              <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработкой персональных данных</a>.</p>
            </form>
          </div>
        </div>
      </div>
    </div></section>

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">${esc(c.stagesTitle)}</h2><p class="section__desc">Прозрачно и с отчётностью на каждом шаге.</p></div>
      <div class="stages">${stages}</div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>${c.stagesCta}</p>
          <form class="types__form form" data-form="${c.formPrefix}-stages">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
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
          <label class="field"><span>Параметры объекта</span><input type="text" name="object" placeholder="${esc(c.finalPlaceholder)}" /></label>
          <button type="submit" class="btn btn--orange btn--block">Отправить →</button>
          <p class="form__note">Отправляя данные, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
        </form>
      </div>
    </section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Service', serviceType: c.serviceType,
      name: c.metaTitle, description: c.metaDesc, url: DOMAIN + c.path,
      provider: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN, telephone: '+7 (910) 531-95-08' },
      areaServed: [{ '@type': 'AdministrativeArea', name: 'Москва' }, { '@type': 'AdministrativeArea', name: 'Московская область' }, { '@type': 'AdministrativeArea', name: 'Тверская область' }],
      hasOfferCatalog: {
        '@type': 'OfferCatalog', name: c.scopeTitle,
        itemListElement: c.scope.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.t } }))
      }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Проектирование', item: DOMAIN + 'proektirovanie/' },
        { '@type': 'ListItem', position: 3, name: c.crumb, item: DOMAIN + c.path }
      ]
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: c.faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } }))
    }) + '</script>';

  return header + main + system + footer + '<div class="toast" id="toast"></div>' + jsonld;
}
