import { clampTitle, clampDesc } from '../../lib/seoClamp';
import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, renderTelegram, TYPES_CONTACT } from '../../lib/getBlocks';
import { renderQuiz } from '../../lib/getQuiz';
import { renderCasesHTML } from '../../lib/getCases';

const RNS_MOCKUP = `<div class="rns-mock" aria-hidden="true">
            <div class="rns-doc">
              <div class="rns-doc__scan"></div>
              <span class="rns-doc__badge">Госстройнадзор · РФ</span>
              <p class="rns-doc__title">Разрешение<br/>на строительство</p>
              <div class="rns-doc__no">№ RU50-08-33310-2026</div>
              <div class="rns-doc__rows">
                <div class="rns-doc__row" style="--d:.6s"><span style="width:44px"></span><i></i></div>
                <div class="rns-doc__row" style="--d:.74s"><span style="width:60px"></span><i></i></div>
                <div class="rns-doc__row" style="--d:.88s"><span style="width:34px"></span><i></i></div>
                <div class="rns-doc__row" style="--d:1.02s"><span style="width:52px"></span><i></i></div>
                <div class="rns-doc__row" style="--d:1.16s"><span style="width:40px"></span><i></i></div>
              </div>
              <div class="rns-doc__foot">
                <div class="rns-doc__sign"><span></span><small>Гл. госстройнадзора</small></div>
                <div class="rns-stamp">
                  <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45"/><circle cx="50" cy="50" r="36"/><path class="rns-stamp__check" d="M34 51 l11 12 l22 -26"/></svg>
                </div>
              </div>
            </div>
            <span class="rns-chip rns-chip--1"><i>✓</i> Без отказов</span>
            <span class="rns-chip rns-chip--2"><i>📄</i> Официально</span>
            <span class="rns-chip rns-chip--3"><i>★</i> под ключ</span>
          </div>`;

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const PATH = 'razreshenie-na-stroitelstvo/';

function readJSON(p) {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
}
function readFile(p) {
  return fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
}

export const metadata = {
  title: clampTitle('Получение РНС на коммерческие объекты в Москве и МО — СФЕРА'),
  description: clampDesc('Поможем получить разрешение на строительство (РНС) для коммерческих и промышленных объектов под ключ: анализ участка, проектная документация, согласования, подача и получение РНС. Срок от 15 дней, без отказов.'),
  alternates: { canonical: '/' + PATH },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/' + PATH, siteName: 'СФЕРА',
    title: 'Получение разрешения на строительство (РНС) под ключ — СФЕРА',
    description: 'Разрешение на строительство под ключ: анализ участка, проектная документация, согласования, получение РНС. Срок от 15 дней.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

const FAQ = [
  { q: 'Нужно ли разрешение на строительство для коммерческого объекта?', a: 'Да, для большинства капитальных коммерческих объектов (магазины, склады, производства, административные здания) разрешение на строительство обязательно — это требование статьи 51 Градостроительного кодекса РФ. Исключения есть для некапитальных строений. На бесплатной консультации определим, требуется ли РНС для вашего объекта.' },
  { q: 'Сколько времени занимает получение РНС?', a: 'Само разрешение надзорный орган выдаёт в срок до 5 рабочих дней после подачи полного комплекта. Основное время уходит на подготовку — проектную документацию и согласования: обычно от 15 дней до нескольких месяцев в зависимости от сложности и типа объекта.' },
  { q: 'Какие документы нужны для получения разрешения?', a: 'Правоустанавливающие документы на участок, ГПЗУ, схема планировочной организации земельного участка (СПОЗУ), проектная документация со всеми разделами, при необходимости — результаты инженерных изысканий и положительное заключение экспертизы. Точный перечень готовим под ваш объект.' },
  { q: 'Можно ли получить РНС без проектной документации?', a: 'Нет. Проектная документация — обязательная часть пакета для получения РНС на капитальный объект. Мы закрываем весь путь: от эскиза и проектной документации до подачи и получения разрешения.' },
  { q: 'Что делать, если уже получили отказ?', a: 'Разберём причину отказа (чаще всего это несоответствие параметрам ГПЗУ, ошибки в документации или ограничения участка), скорректируем документацию и подадим повторно. В большинстве случаев отказ устраним.' },
  { q: 'Работаете ли вы за пределами Москвы и области?', a: 'Да. Основные проекты — Москва и Московская область, но мы работаем и с объектами в других регионах. Обсудим вашу ситуацию на бесплатной консультации.' }
];

const TYPES = [
  { t: 'Магазин', href: '/razreshenie-na-stroitelstvo/magazina/', img: '/assets/types/magazin.webp?v=3', g1: '#3a47ff', g2: '#7c4dff', d: 'Получим РНС для торгового здания — от анализа участка до разрешения.' },
  { t: 'Склад', href: '/razreshenie-na-stroitelstvo/sklada/', img: '/assets/types/sklad.webp?v=3', g1: '#ff7a18', g2: '#ff5a1f', d: 'РНС для складов и логистических комплексов с учётом норм хранения.' },
  { t: 'Ангар', href: '/razreshenie-na-stroitelstvo/angara/', img: '/assets/types/angar.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'Определим, капитальный ли объект, и получим разрешение на ангар.' },
  { t: 'Производство', href: '/razreshenie-na-stroitelstvo/proizvodstva/', img: '/assets/types/proizvodstvo.webp?v=3', g1: '#11c2a7', g2: '#2b36ff', d: 'Разрешение на строительство производственных объектов любой сложности.' },
  { t: 'Цех', href: '/razreshenie-na-stroitelstvo/ceha/', img: '/assets/types/ceh.webp?v=3', g1: '#2b36ff', g2: '#11c2a7', d: 'РНС на производственный цех с технологическим разделом и СЗЗ.' },
  { t: 'Завод', href: '/razreshenie-na-stroitelstvo/zavoda/', img: '/assets/types/zavod.webp?v=3', g1: '#ff5a1f', g2: '#e8480f', d: 'Разрешение на промышленную площадку целиком или по очередям.' },
  { t: 'Автосервис', href: '/razreshenie-na-stroitelstvo/avtoservisa/', img: '/assets/types/avtoservis.webp?v=3', g1: '#e8480f', g2: '#7c4dff', d: 'РНС для автосервисов, автосалонов и объектов дорожного сервиса.' },
  { t: 'СТО', href: '/razreshenie-na-stroitelstvo/sto/', img: '/assets/types/sto.webp?v=3', g1: '#7c4dff', g2: '#3a47ff', d: 'Разрешение на станцию техобслуживания: въезд, СЗЗ, очистные.' },
  { t: 'Административное здание', href: '/razreshenie-na-stroitelstvo/administrativnogo-zdaniya/', img: '/assets/types/admin.webp?v=3', g1: '#2b36ff', g2: '#11163a', d: 'Разрешение на строительство офисно-административных центров.' },
  { t: 'Отель', href: '/razreshenie-na-stroitelstvo/otelya/', img: '/assets/types/otel.webp?v=3', g1: '#ff5a1f', g2: '#2b36ff', d: 'РНС для гостиниц и отелей — проект и согласования под ключ.' },
  { t: 'Медцентр', href: '/razreshenie-na-stroitelstvo/medcentra/', img: '/assets/types/medcentr.webp?v=3', g1: '#11c2a7', g2: '#3a47ff', d: 'Разрешение на клинику и медцентр с учётом требований к лицензии.' },
  { t: 'Спорткомплекс', href: '/razreshenie-na-stroitelstvo/sportkompleksa/', img: '/assets/types/sport.webp?v=3', g1: '#3a47ff', g2: '#11c2a7', d: 'РНС на ФОК, манеж или бассейн — большие пролёты и эвакуация.' }
];


function typesCards() {
  // У направлений с готовой посадочной страницей карточка ведёт на неё,
  // у остальных — открывает форму заявки.
  return TYPES.map((c) => {
    const media = `<div class="type-card__photo" style="--g1:${c.g1};--g2:${c.g2}"><img decoding="async" src="${c.img}" alt="Получение РНС: ${c.t}" width="1280" height="720" loading="lazy" onerror="this.style.display='none'" /></div>
            <div class="type-card__body"><h3>${c.t}</h3><p>${c.d}</p></div>
            <span class="type-card__arrow">→</span>`;
    return c.href
      ? `<a class="type-card" href="${c.href}" aria-label="${c.t} — проектирование и получение РНС">
            ${media}
          </a>`
      : `<article class="type-card" data-lead-open data-lead-title="${c.t} — получение РНС" data-lead-sub="Оставьте заявку — оценим объект и сроки получения разрешения" role="button" tabindex="0" aria-label="Заявка на РНС: ${c.t}">
            ${media}
          </article>`;
  }).join('\n          ');
}

function leadForm(name, head, sub) {
  return `<form class="hero__cta-form form" data-form="${name}">
        <div class="hero__form-head"><b>${head}</b><span>${sub}</span></div>
        <div class="hero__form-bar">
          <label class="field"><span>Номер телефона</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Андрей" /></label>
          <button type="submit" class="btn btn--orange">Проверить участок бесплатно</button>
        </div>
        <label class="consent"><input type="checkbox" required /><span>Я даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
      </form>`;
}

export default function RnsPage() {
  // Якоря навигации ведут на секции этой же страницы, а не на главную
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  let system = readFile('system.html');
  system = system.replace('<!-- QUIZ:AUTO -->', renderQuiz());

  const faqHtml = FAQ.map((q) =>
    `<details class="faq__item"><summary>${q.q}<i></i></summary><div class="faq__a">${q.a}</div></details>`).join('');

  const main = `<main>
    <section class="hero" id="lead">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="hero__orbit" aria-hidden="true">
        <svg viewBox="0 0 600 600">
          <circle cx="300" cy="300" r="250" fill="none" stroke="rgba(43,54,255,.18)" stroke-width="1.5"/>
          <ellipse cx="300" cy="300" rx="250" ry="95" fill="none" stroke="rgba(43,54,255,.22)" stroke-width="1.5"/>
          <ellipse cx="300" cy="300" rx="160" ry="250" fill="none" stroke="rgba(255,90,31,.18)" stroke-width="1.5"/>
          <circle cx="300" cy="50" r="6" fill="var(--orange)"/>
        </svg>
      </div>
      <div class="container">
        <nav class="breadcrumbs"><a href="/">Главная</a> — Получение разрешения на строительство</nav>
        <div class="hero__inner">
          <div class="hero__content">
            <span class="eyebrow"><i></i> Под ключ · без отказов</span>
            <h1 class="hero__title">Получение <span class="accent">разрешения на строительство</span> под ключ</h1>
            <p class="hero__lead">Берём на себя весь путь — от анализа участка и проектной документации до подачи и получения РНС в надзорном органе.<br/>Работаем <b>только</b> с коммерческими и промышленными объектами в Москве и Московской области.</p>
            <ul class="hero__utp-dots">
              <li>Проектная документация — <b>в составе услуги</b></li>
              <li>Срок — от <b>15 дней</b></li>
              <li>Сопровождение <b>до получения РНС</b></li>
            </ul>
          </div>
          ${RNS_MOCKUP}
        </div>
        ${leadForm('rns-hero', 'Бесплатная консультация по РНС', 'Перезвоним за 15 минут и оценим ваш объект')}
      </div>
    </section>

<section class="section"><div class="container">
      <div class="section__head"><h2 class="h2">Почему с нами получают РНС без возвратов</h2><p class="section__desc">Берём ответственность за результат и закрываем весь цикл — от проекта до ввода объекта.</p></div>
      <div class="why">
        <div class="why-card">
          <span class="why-card__ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg></span>
          <h3>Гарантия получения РНС</h3><p>Доводим до результата — разрешение получено, без бесконечных доработок и приостановок.</p>
        </div>
        <div class="why-card">
          <span class="why-card__ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.5-3 2.8-4.6 5.5-4.6S14 16 14.5 19"/><path d="M16 5.5a3 3 0 0 1 0 6M20.5 19c-.3-2-1.3-3.3-2.8-4"/></svg></span>
          <h3>Опыт более 10 лет</h3><p>Главные инженеры проекта и профильные специалисты в штате — без подрядчиков-посредников.</p>
        </div>
        <div class="why-card">
          <span class="why-card__ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v5h5"/><path d="M7 3h7l5 5v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M9 13h6M9 17h4"/></svg></span>
          <h3>Рабочая документация — бесплатно</h3><p>Входит в стоимость услуги, без скрытых доплат и допсоглашений.</p>
        </div>
        <div class="why-card">
          <span class="why-card__ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V8l7-5 7 5v13"/><path d="M9.5 21v-5h5v5"/><path d="M10 11h4"/></svg></span>
          <h3>Сопровождение до ввода</h3><p>Не бросаем после РНС — ведём объект до ввода в эксплуатацию.</p>
        </div>
      </div>
    </div></section>

    <section class="section section--dark" id="types"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Для каких объектов получаем РНС</h2><p class="section__desc">Полный цикл — от анализа участка до получения разрешения на строительство.</p></div>
      <div class="types__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="types">
          ${typesCards()}
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Если вашего объекта нет в списке — <b>свяжитесь, подскажем по получению РНС!</b></p>
          <form class="types__form form" data-form="rns-types">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Уточнить у специалиста</button>
            <label class="consent consent--full"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section rns-figures-sec"><div class="container">
      <div class="rns-figures">
        <div class="rns-fig"><b>50+</b><span>Разрешений на строительство получено в 2025 году</span></div>
        <div class="rns-fig"><b>300+</b><span>Разрешений на строительство получено с 2019 года</span></div>
        <div class="rns-fig"><b>45</b><span>Рабочих дней составляет средний срок получения разрешения на строительство</span></div>
      </div>
    </div></section>

    <section class="section section--mist" id="projects"><div class="container">
      <div class="section__head"><h2 class="h2">Реализованные проекты</h2><p class="section__desc">Объекты, по которым мы прошли весь путь — от проектной документации до разрешения и ввода в эксплуатацию.</p></div>
      <div class="projects__hint scroll-hint" aria-hidden="true"><span>Листайте</span><i></i></div>
      <div class="projects">
        ${renderCasesHTML()}
      </div>
      <p class="projects-all"><a href="/proekty/">Все реализованные проекты и кейсы →</a></p>
    </div></section>

    ${renderTelegram()}

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">Этапы получения РНС под ключ</h2><p class="section__desc">Прозрачно и с отчётностью на каждом шаге.</p></div>
      <div class="stages">
        <div class="stage"><span class="stage__num">1</span><h3>Консультация и анализ участка</h3><p>Бесплатно проверяем ГПЗУ, ограничения и допустимые параметры застройки.</p></div>
        <div class="stage"><span class="stage__num">2</span><h3>Эскиз и параметры</h3><p>Готовим эскизное решение и подтверждаем возможность размещения объекта.</p></div>
        <div class="stage"><span class="stage__num">3</span><h3>Проектная документация</h3><p>Разрабатываем СПОЗУ и все необходимые разделы проекта.</p></div>
        <div class="stage"><span class="stage__num">4</span><h3>Согласования и экспертиза</h3><p>Проходим согласования и экспертизу там, где это требуется.</p></div>
        <div class="stage"><span class="stage__num">5</span><h3>Подача в надзорный орган</h3><p>Формируем и подаём полный комплект документов на РНС.</p></div>
        <div class="stage"><span class="stage__num">6</span><h3>Получение РНС</h3><p>Получаем разрешение и сопровождаем объект до ввода в эксплуатацию.</p></div>
      </div>
    </div></section>

    <section class="section section--audit" id="audit"><div class="container audit">
      <div class="audit__info">
        <h2 class="h2">Документы для получения РНС</h2>
        <p class="section__desc">Базовый комплект — точный перечень готовим под ваш объект.</p>
        <ul class="audit__list">
          <li><span>01</span> Правоустанавливающие документы на участок</li>
          <li><span>02</span> ГПЗУ — градостроительный план земельного участка</li>
          <li><span>03</span> Схема планировочной организации земельного участка (СПОЗУ)</li>
          <li><span>04</span> Проектная документация со всеми необходимыми разделами</li>
          <li><span>05</span> Результаты инженерных изысканий (при необходимости)</li>
          <li><span>06</span> Положительное заключение экспертизы (для отдельных объектов)</li>
        </ul>
      </div>
      ${leadForm('rns-audit', 'Узнать перечень для своего объекта', 'Подскажем, какие документы нужны именно вам')}
    </div></section>

    <section class="section section--stats"><div class="container">
      <div class="section__head"><h2 class="h2">«Сфера» в цифрах</h2><p class="section__desc">Опыт, за которым реальные сданные объекты.</p></div>
      <div class="stats stats--row">
        <div class="stat"><b data-count="1500" data-suffix="+">1 500+</b><span>реализованных проектов</span></div>
        <div class="stat"><b data-count="1000000" data-suffix=" м²">1 000 000 м²</b><span>спроектировано объектов с 2014 года</span></div>
        <div class="stat"><b data-count="30" data-suffix="+">30+</b><span>штатных специалистов и ГИПов</span></div>
        <div class="stat"><b data-count="15" data-suffix="">15</b><span>дней — от старта проекта</span></div>
      </div>
    </div></section>

    <section class="section" id="faq"><div class="container">
      <div class="section__head"><h2 class="h2">Частые вопросы о РНС</h2></div>
      <div class="faq">${faqHtml}</div>
      <p class="projects-all"><a href="/voprosy/">Все вопросы и ответы — о сроках, стоимости и порядке работы →</a></p>
    </div></section>

    <section class="section"><div class="container">
      <div class="section__head"><h2 class="h2">География работы</h2><p class="section__desc">Работаем по всей Москве, Московской и Тверской области. Отдельные страницы по городам с нашими реализованными объектами:</p></div>
      <div class="geo-cities">
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-istre/">Разрешение на строительство в Истре →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-egorievske/">Разрешение на строительство в Егорьевске →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-kolyubakino/">Разрешение на строительство в Колюбакино →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-lyubertsah/">Разрешение на строительство в Люберцах →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-kashine/">Разрешение на строительство в Кашине →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-klinu/">Разрешение на строительство в Клину →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-solnechnogorske/">Разрешение на строительство в Солнечногорске →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-chehove/">Разрешение на строительство в Чехове →</a>
        <a class="geo-city" href="/razreshenie-na-stroitelstvo/v-dmitrove/">Разрешение на строительство в Дмитрове →</a><a class="geo-city" href="/razreshenie-na-stroitelstvo/v-himkah/">Разрешение на строительство в Химках →</a><a class="geo-city" href="/razreshenie-na-stroitelstvo/v-podolske/">Разрешение на строительство в Подольске →</a><a class="geo-city" href="/razreshenie-na-stroitelstvo/v-domodedovo/">Разрешение на строительство в Домодедово →</a><a class="geo-city" href="/razreshenie-na-stroitelstvo/v-balashihe/">Разрешение на строительство в Балашихе →</a><a class="geo-city" href="/razreshenie-na-stroitelstvo/v-mytishchah/">Разрешение на строительство в Мытищах →</a><a class="geo-city" href="/razreshenie-na-stroitelstvo/v-noginske/">Разрешение на строительство в Ногинске →</a><a class="geo-city" href="/razreshenie-na-stroitelstvo/v-stupino/">Разрешение на строительство в Ступино →</a>
      </div>
    </div></section>

    <section class="section section--final" id="contact">
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text"><h2 class="h2">Получите РНС без отказов и срыва сроков</h2><p>Опишите объект — специалист бесплатно проверит участок, оценит сроки и стоимость и подскажет дальнейшие шаги.</p></div>
        <form class="final__form form" data-form="rns-final">
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Тип объекта</span><input type="text" name="object" placeholder="например, склад 2 000 м²" /></label>
          <button type="submit" class="btn btn--orange btn--block">Отправить →</button>
          <label class="consent"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>
        </form>
      </div>
    </section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', serviceType: 'Получение разрешения на строительство (РНС)', name: 'Получение разрешения на строительство под ключ', provider: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN }, areaServed: ['Москва', 'Московская область', 'Россия'], description: 'Получение разрешения на строительство для коммерческих и промышленных объектов под ключ: анализ участка, проектная документация, согласования, подача и получение РНС.', url: DOMAIN + PATH }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Получение разрешения на строительство', item: DOMAIN + PATH }] }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) }) + '</script>';

  const html = header + '\n' + main + '\n' + footer + '\n' + system + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
