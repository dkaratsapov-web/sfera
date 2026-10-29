import fs from 'fs';
import path from 'path';
import { USLUGI_GROUPS as GROUPS } from '../../lib/uslugiGroups';
import { renderHeader, renderFooter, TYPES_CONTACT } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');


export const metadata = {
  title: 'Услуги проектной компании «Сфера» — процедуры от ГПЗУ до ввода в эксплуатацию',
  description: 'Отдельные услуги по объектам капитального строительства: получение ГПЗУ и технических условий, инженерные изыскания, обследование зданий, экспертиза, СТУ, продление разрешения, ввод в эксплуатацию, легализация самостроя, технический заказчик.',
  keywords: 'услуги проектной компании, получение ГПЗУ, технические условия, инженерные изыскания, согласование облика, рабочая документация, экспертиза проектной документации, ввод в эксплуатацию, легализация самостроя, технический заказчик',
  alternates: { canonical: '/uslugi/' },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/uslugi/', siteName: 'СФЕРА',
    title: 'Услуги проектной компании «Сфера»',
    description: 'Процедуры по объектам капитального строительства: от исходных данных до ввода в эксплуатацию.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function ServicesHubPage() {
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));

  // Группа услуг — цепочка: все процедуры в один ряд, между ними стрелка.
  // Порядок внутри группы не случайный, это последовательность шагов,
  // поэтому стрелки анимируются волной слева направо — направление читается
  // без подписи. На узком экране ряд превращается в прокрутку.
  const ARROW = '<svg viewBox="0 0 24 16" width="24" height="16" fill="none" aria-hidden="true">'
    + '<path d="M1 8h20M15 2l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const groups = GROUPS.map((g) => {
    const chain = g.items.map((x, i) => {
      const card = `<a class="chain__item" href="${x.href}">
          <span class="chain__num">${i + 1}</span>
          <h3>${esc(x.t)}</h3>
          <p>${esc(x.d)}</p>
        </a>`;
      const arrow = i < g.items.length - 1
        ? `<span class="chain__arrow" style="--i:${i}" aria-hidden="true">${ARROW}</span>`
        : '';
      return card + arrow;
    }).join('');
    return `
    <section class="section${GROUPS.indexOf(g) % 2 ? ' section--mist' : ''}"><div class="container">
      <div class="section__head"><h2 class="h2">${esc(g.title)}</h2><p class="section__desc">${esc(g.sub)}</p></div>
      <div class="chain__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="chain" data-chain>${chain}</div>
    </div></section>`;
  }).join('');

  const main = `<main>
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Услуги</nav>
      <h1 class="h2">Услуги: процедуры по объектам капитального строительства</h1>
      <p class="section__desc">Полный цикл мы ведём в разделах <a href="/proektirovanie/">проектирования</a> и <a href="/razreshenie-na-stroitelstvo/">получения разрешения на строительство</a>. Здесь — отдельные процедуры, которые можно заказать сами по себе: когда проект уже есть, когда нужен один недостающий документ или когда объект достался с проблемами.</p>
      <form class="hero__cta-form form uslugi-head-form" data-form="uslugi-head">
        <div class="hero__form-head">
          <b>Не знаете, какая процедура нужна?</b>
          <span>Опишите объект — перезвоним за 15 минут и скажем, что нужно именно вам и в каком порядке</span>
        </div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" /></label>
          <button type="submit" class="btn btn--orange">Получить консультацию</button>
        </div>
        <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>
    </div></section>
    ${groups}
    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light">
        <h2 class="h2">Не понимаете, какая процедура вам нужна?</h2>
        <p class="section__desc">Расскажите про объект — разберём ситуацию и скажем, что нужно именно вам, в каком порядке и с какими сроками. Бесплатно.</p>
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Один звонок — <b>и понятный план по вашему объекту</b></p>
          <form class="types__form form" data-form="uslugi-hub">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Получить консультацию</button>
            <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>
  </main>`;

  const items = GROUPS.reduce((acc, g) => acc.concat(g.items), []);
  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: 'Услуги проектной компании «Сфера»', url: DOMAIN + 'uslugi/',
      description: 'Процедуры по объектам капитального строительства: исходные данные, проектирование, согласования, разрешения и нестандартные ситуации.'
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList',
      itemListElement: items.map((x, i) => ({
        '@type': 'ListItem', position: i + 1, name: x.t, url: DOMAIN + x.href.replace(/^\//, '')
      }))
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN },
        { '@type': 'ListItem', position: 2, name: 'Услуги', item: DOMAIN + 'uslugi/' }
      ]
    }) + '</script>';

  return <div dangerouslySetInnerHTML={{ __html: header + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) + footer + '<div class="toast" id="toast"></div>' + jsonld }} />;
}
