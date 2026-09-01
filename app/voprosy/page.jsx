import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd, orgJsonLd, TYPES_CONTACT } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));
const faqData = () => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'voprosy.json'), 'utf8'));

// В ответах допустимы ссылки, поэтому в HTML они идут как есть,
// а в разметку FAQPage уходит чистый текст без тегов.
const plain = (s) => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export const metadata = {
  title: 'Вопросы и ответы о проектировании и разрешении на строительство — «Сфера»',
  description: '30 частых вопросов о проектировании коммерческих объектов и получении разрешения на строительство: с чего начать, что нужно от заказчика, сколько стоит и сколько занимает, кто подаёт документы, что делать при отказе и как идёт работа. Отвечает проектная компания «Сфера».',
  keywords: 'вопросы о разрешении на строительство, часто задаваемые вопросы проектирование, сколько стоит проект здания, сколько занимает получение РНС, что нужно для проектирования, отказ в разрешении на строительство, проектирование коммерческой недвижимости вопросы',
  alternates: { canonical: '/voprosy/' },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/voprosy/', siteName: 'СФЕРА',
    title: 'Вопросы и ответы — проектная компания «Сфера»',
    description: 'Частые вопросы о проектировании и получении разрешения на строительство: сроки, стоимость, документы, порядок работы.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function VoprosyPage() {
  const d = faqData();
  const all = d.groups.reduce((a, g) => a.concat(g.items), []);

  const nav = d.groups.map((g) =>
    `<a class="geo-city" href="#${esc(g.id)}">${esc(g.title)}<b style="margin-left:9px;opacity:.5">${g.items.length}</b></a>`).join('');

  const groups = d.groups.map((g) => `
      <div class="faq-group" id="${esc(g.id)}">
        <h2 class="h2 faq-group__t">${esc(g.title)}</h2>
        <div class="faq">${g.items.map((i) =>
          `<details class="faq__item"><summary>${esc(i.q)}<i></i></summary><div class="faq__a">${i.a}</div></details>`).join('')}</div>
      </div>`).join('');

  const main = `<main>
    <section class="section page-head faq-page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Вопросы и ответы</nav>
      <h1 class="h2">${esc(d.title)}</h1>
      <p class="section__desc">${esc(d.lead)}</p>
      <div class="geo-cities" style="margin-top:22px">${nav}</div>
    </div></section>

    <section class="section faq-groups"><div class="container">${groups}</div></section>

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Не нашли свой вопрос?</h2><p class="section__desc">Опишите объект и участок — ответим по вашей ситуации, а не общими словами. Консультация бесплатная.</p></div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Оставьте номер — <b>перезвоним за 15 минут</b> и разберём вашу задачу</p>
          <form class="types__form form" data-form="voprosy">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Задать вопрос</button>
            <label class="consent consent--full"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section section--mist"><div class="container">
      <div class="section__head"><h2 class="h2">Где разобрано подробнее</h2><p class="section__desc">Короткий ответ не заменяет разбора процедуры. По каждой теме на сайте есть отдельная статья или раздел.</p></div>
      <div class="why">
        <div class="w-card"><h3>Участок и документы</h3><p><a href="/articles/analiz-zemelnogo-uchastka/">Анализ участка</a>, <a href="/articles/gpzu-gradostroitelnyy-plan/">ГПЗУ</a>, <a href="/articles/inzhenernye-izyskaniya/">инженерные изыскания</a>, <a href="/articles/tehnicheskie-usloviya-na-podklyuchenie/">технические условия</a>.</p></div>
        <div class="w-card"><h3>Проектирование</h3><p><a href="/articles/proektirovanie-kommercheskoy-nedvizhimosti/">Этапы и состав документации</a>, <a href="/articles/tipy-kommercheskih-obektov/">типы объектов</a>, <a href="/articles/pozharnye-trebovaniya-k-zdaniyu/">пожарные требования</a>, <a href="/articles/ekspertiza-proektnoy-dokumentacii/">экспертиза</a>.</p></div>
        <div class="w-card"><h3>Разрешение на строительство</h3><p><a href="/razreshenie-na-stroitelstvo/">Получение РНС под ключ</a>, <a href="/articles/kak-poluchit-razreshenie-na-stroitelstvo/">пошаговая инструкция</a>, <a href="/articles/prodlenie-razresheniya-na-stroitelstvo/">продление и изменения</a>, <a href="/articles/rekonstrukciya-ili-kapremont/">реконструкция</a>.</p></div>
        <div class="w-card"><h3>Стройка и ввод</h3><p><a href="/articles/posle-polucheniya-rns/">После получения разрешения</a>, <a href="/articles/soprovozhdenie-stroitelstva/">сопровождение строительства</a>, <a href="/articles/razreshenie-na-vvod-v-ekspluataciyu/">ввод в эксплуатацию</a>, <a href="/articles/legalizaciya-samostroya/">легализация самостроя</a>.</p></div>
      </div>
      <p class="projects-all"><a href="/articles/">Все статьи о проектировании и РНС →</a></p>
    </div></section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      '@id': DOMAIN + 'voprosy/#faq', url: DOMAIN + 'voprosy/',
      name: 'Вопросы и ответы о проектировании и получении разрешения на строительство',
      inLanguage: 'ru-RU',
      isPartOf: { '@type': 'WebSite', name: 'СФЕРА', url: DOMAIN },
      about: { '@id': DOMAIN + '#organization' },
      mainEntity: all.map((i) => ({
        '@type': 'Question', name: plain(i.q),
        acceptedAnswer: { '@type': 'Answer', text: plain(i.a) }
      }))
    }) + '</script>' +
    orgJsonLd() +
    breadcrumbJsonLd([{ name: 'Главная', path: '/' }, { name: 'Вопросы и ответы', path: '/voprosy/' }]);

  const html = renderHeader(readJSON('header.json')) + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) +
    renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
