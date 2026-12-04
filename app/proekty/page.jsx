import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd, orgJsonLd } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';
import { renderCasesHTML, getAllCases } from '../../lib/getCases';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

export const metadata = {
  title: 'Кейсы «Сферы»: полученные РНС и ввод объектов в МО — СФЕРА',
  description: 'Кейсы проектной компании «Сфера»: магазины, склады, здания бытового обслуживания, объекты дорожного сервиса и производственно-складские здания в Московской и Тверской областях — от проектной документации до разрешения на строительство и ввода в эксплуатацию.',
  keywords: 'реализованные проекты, кейсы проектирования, примеры разрешений на строительство, проект магазина реализованный, производственно-складское здание проект, объект дорожного сервиса, ввод объекта в эксплуатацию кейс',
  alternates: { canonical: '/proekty/' },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/proekty/', siteName: 'СФЕРА',
    title: 'Реализованные проекты и кейсы — СФЕРА',
    description: 'Объекты, по которым мы прошли весь путь: от проектной документации до разрешения на строительство и ввода в эксплуатацию.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function ProjectsPage() {
  const cases = getAllCases();

  const main = `<main>
    <section class="section page-head projects-page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Реализованные проекты</nav>
      <h1 class="h2">Реализованные проекты и кейсы</h1>
      <p class="section__desc">Объекты, по которым «Сфера» прошла весь путь: анализ участка, проектная документация, согласования, <a href="/razreshenie-na-stroitelstvo/">получение разрешения на строительство</a> и сопровождение до ввода в эксплуатацию. По каждому проекту — состав работ, параметры здания и результат.</p>
    </div></section>

    <section class="section" style="padding-top:0"><div class="container">
      <h2 class="sr-only">Список реализованных проектов</h2>
      <div class="projects projects--page">
        ${renderCasesHTML()}
      </div>
    </div></section>

    <section class="section section--mist"><div class="container">
      <div class="section__head"><h2 class="h2">Что стоит за каждым кейсом</h2><p class="section__desc">Ведём коммерческие объекты от анализа участка до РНС, а также подключаемся на сложных этапах — при отказах, реконструкции и вводе в эксплуатацию.</p></div>
      <div class="why">
        <div class="why-card"><div class="why-card__ico">1</div><h3>Проверка участка до старта</h3><p>Сверяем задумку с ВРИ, ПЗЗ и параметрами <a href="/articles/gpzu-gradostroitelnyy-plan/">ГПЗУ</a> — до того, как вложены деньги в проект.</p></div>
        <div class="why-card"><div class="why-card__ico">2</div><h3>Проектная документация</h3><p>Разрабатываем разделы под конкретный объект и его технологию, а не по типовому шаблону.</p></div>
        <div class="why-card"><div class="why-card__ico">3</div><h3>Согласования и подача</h3><p>Собираем комплект, проходим <a href="/articles/ekspertiza-proektnoy-dokumentacii/">экспертизу</a> там, где она обязательна, и подаём документы сами.</p></div>
        <div class="why-card"><div class="why-card__ico">4</div><h3>Сопровождение до ввода</h3><p>Ведём объект до <a href="/articles/razreshenie-na-vvod-v-ekspluataciyu/">разрешения на ввод в эксплуатацию</a> и постановки на учёт.</p></div>
      </div>
    </div></section>

    <section class="section"><div class="container">
      <div class="section__head"><h2 class="h2">География и типы объектов</h2></div>
      <p class="seo-note">В портфолио — торговые здания, объекты бытового обслуживания и дорожного сервиса, склады, производственно-складские и сельскохозяйственные объекты площадью от 240 до 1 331 м² в Московской и Тверской областях. Часть объектов доведена до ввода в эксплуатацию, часть — до полученного разрешения на строительство. Работаем и с новыми объектами, и со сложными ситуациями: корректировкой проекта под фактически построенное здание и <a href="/articles/legalizaciya-samostroya/">легализацией самостроя</a>.</p>
      <p class="seo-note">Получение разрешения на строительство по городам: <a href="/razreshenie-na-stroitelstvo/v-klinu/">Клин</a>, <a href="/razreshenie-na-stroitelstvo/v-istre/">Истра</a>, <a href="/razreshenie-na-stroitelstvo/v-egorievske/">Егорьевск</a>, <a href="/razreshenie-na-stroitelstvo/v-kolyubakino/">Колюбакино</a>, <a href="/razreshenie-na-stroitelstvo/v-lyubertsah/">Люберцы</a>, <a href="/razreshenie-na-stroitelstvo/v-kashine/">Кашин</a>, <a href="/razreshenie-na-stroitelstvo/v-solnechnogorske/">Солнечногорск</a>, <a href="/razreshenie-na-stroitelstvo/v-chehove/">Чехов</a>, <a href="/razreshenie-na-stroitelstvo/v-dmitrove/">Дмитров</a>. Отдельные объекты реализованы в Сергиево-Посадском и Рузском муниципальных округах, а также в сельских поселениях округов Истра и Солнечногорск. Разбираем процедуры подробно в <a href="/articles/">полезных статьях</a>, а короткие ответы на частые вопросы собраны в разделе <a href="/voprosy/">вопросов и ответов</a>.</p>
      <div class="article-cta"><div><b>Хотите такой же результат по своему объекту?</b><span>Бесплатно проверим участок и скажем, что на нём можно построить и за какой срок.</span></div><button type="button" class="btn btn--orange" data-lead-open>Разобрать похожий объект</button></div>
    </div></section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': DOMAIN + 'proekty/',
      name: 'Реализованные проекты и кейсы — СФЕРА', description: metadata.description,
      url: DOMAIN + 'proekty/', inLanguage: 'ru-RU',
      isPartOf: { '@type': 'WebSite', name: 'СФЕРА', url: DOMAIN }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', numberOfItems: cases.length,
      itemListElement: cases.map((c, i) => ({
        '@type': 'ListItem', position: i + 1, name: c.title,
        url: DOMAIN.replace(/\/$/, '') + (c.page || '/proekty/#case-' + c.slug)
      }))
    }) + '</script>' +
    orgJsonLd() +
    breadcrumbJsonLd([{ name: 'Главная', path: '/' }, { name: 'Реализованные проекты', path: '/proekty/' }]);

  const html = renderHeader(readJSON('header.json')) + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) +
    renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
