import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from './getBlocks';
import { renderQuiz } from './getQuiz';

/**
 * Шаблон коммерческой страницы услуги-процедуры: /uslugi/<услуга>/.
 *
 * Отличается от статьи в /articles/ по интенту. Статья отвечает на вопрос
 * «как это устроено» и живёт в информационном кластере; страница услуги
 * отвечает на «сделайте это за меня»: состав работ, что получите на руки,
 * как проходит, что нужно от заказчика, форма заявки. Пара «статья —
 * услуга» ссылается друг на друга, чтобы поисковик видел разные запросы.
 *
 * Кластер открыт для индексации и входит в sitemap (app/sitemap.js).
 * Пара «статья — услуга» разведена по интенту и по ключам: статья
 * отвечает на «что это и как проходит», услуга — на «сделайте это за
 * меня». Добавляя новую услугу, проверяйте, что её ключи не повторяют
 * ключи парной статьи, иначе страницы начнут конкурировать.
 */

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
const readFile = (p) => fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function serviceMeta(c) {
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

export function renderServicePage(c) {
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz());

  const utp = c.utp.map((x) => `<li>${x}</li>`).join('');
  const includes = c.includes.map((d, i) => `<div class="stage"><span class="stage__num">${i + 1}</span><h3>${esc(d.t)}</h3><p>${d.d}</p></div>`).join('');
  const when = c.when.map((x, i) => `<li><span>0${i + 1}</span> ${x}</li>`).join('');
  const risks = c.risks.map((r) => `<div class="why-card"><div class="why-card__ico">!</div><h3>${esc(r.t)}</h3><p>${r.d}</p></div>`).join('');
  const steps = c.steps.map((s, i) => `<div class="stage"><span class="stage__num">${i + 1}</span><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></div>`).join('');
  const resultRows = c.result.map((t) => `<li><span>${esc(t.t)}</span><b>${esc(t.d)}</b></li>`).join('');
  const faqHtml = c.faq.map((q) => `<details class="faq__item"><summary>${esc(q.q)}<i></i></summary><div class="faq__a">${esc(q.a)}</div></details>`).join('');
  const related = c.related.map((r) => `<li><a href="${esc(r.href)}">${esc(r.t)}</a> — ${r.d}</li>`).join('');

  const main = `<main>
    <section class="hero hero--split" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/uslugi/">Услуги</a> — ${esc(c.crumb)}</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> ${esc(c.eyebrow)}</span>
            <h1 class="hero__title">${c.h1}</h1>
            <p class="hero__lead">${c.lead}</p>
            <ul class="hero__utp-dots">${utp}</ul>
          </div>
          <form class="hero__cta-form form" data-form="${c.formPrefix}-hero">
            <div class="hero__form-head"><b>${esc(c.formHead)}</b><span>${esc(c.formSub)}</span></div>
            <div class="hero__form-bar">
              <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
              <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" required /></label>
              <button type="submit" class="btn btn--orange">Получить консультацию</button>
            </div>
            <label class="consent"><input type="checkbox" required checked /><span>Я даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
      </div>
    </section>

    <section class="section" id="includes"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.includesTitle)}</h2><p class="section__desc">${c.includesLead}</p></div>
      <div class="stages">${includes}</div>
    </div></section>

    <section class="section section--audit" id="when"><div class="container audit">
      <div class="audit__info">
        <h2 class="h2">${esc(c.whenTitle)}</h2>
        <p class="section__desc">${c.whenLead}</p>
        <ul class="audit__list">${when}</ul>
      </div>
      <div class="audit__media">
        <div class="types__cta-main">
          <p>${c.whenNote}</p>
          <form class="types__form form" data-form="${c.formPrefix}-when">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">${esc(c.whenBtn)}</button>
            <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
      </div>
    </div></section>

    <section class="section section--mist" id="risks"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.risksTitle)}</h2><p class="section__desc">${c.risksLead}</p></div>
      <div class="why">${risks}</div>
    </div></section>

    <section class="section section--dark" id="steps"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">${esc(c.stepsTitle)}</h2><p class="section__desc">${c.stepsLead}</p></div>
      <div class="stages">${steps}</div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>${c.stepsCta}</p>
          <form class="types__form form" data-form="${c.formPrefix}-steps">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section" id="result"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.resultTitle)}</h2><p class="section__desc">${c.resultLead}</p></div>
      <div class="audit">
        <div class="audit__info"><ul class="case-specs">${resultRows}</ul></div>
        <div class="audit__media">
          <div class="types__cta-main">
            <p>${c.priceNote}</p>
            <form class="types__form form" data-form="${c.formPrefix}-price">
              <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
              <button type="submit" class="btn btn--orange">Рассчитать стоимость</button>
              <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
            </form>
          </div>
        </div>
      </div>
    </div></section>

    <section class="section section--mist" id="related"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(c.relatedTitle)}</h2><p class="section__desc">${c.relatedLead}</p></div>
      <ul class="svc-links">${related}</ul>
    </div></section>

    ${renderTelegram()}

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Частые вопросы</h2></div>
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
          <label class="consent"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
        </form>
      </div>
    </section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Service',
      serviceType: c.serviceType, name: c.metaTitle, description: c.metaDesc,
      url: DOMAIN + c.path,
      provider: { '@type': 'Organization', name: 'Проектная компания «Сфера»', url: DOMAIN, telephone: '+7 (910) 531-95-08' },
      areaServed: [{ '@type': 'AdministrativeArea', name: 'Москва' }, { '@type': 'AdministrativeArea', name: 'Московская область' }, { '@type': 'AdministrativeArea', name: 'Тверская область' }],
      hasOfferCatalog: {
        '@type': 'OfferCatalog', name: c.includesTitle,
        itemListElement: c.includes.map((d) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: d.t } }))
      }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Услуги', item: DOMAIN + 'uslugi/' },
        { '@type': 'ListItem', position: 3, name: c.crumb, item: DOMAIN + c.path }
      ]
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'HowTo',
      name: c.stepsTitle, description: String(c.stepsLead).replace(/<[^>]+>/g, ''),
      step: c.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.t, text: s.d }))
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: c.faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } }))
    }) + '</script>';

  return header + main + system + footer + '<div class="toast" id="toast"></div>' + jsonld;
}
