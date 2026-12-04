import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd, orgJsonLd } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

const OFFICE = 'Тверская обл., г. Тверь, б-р Цанова, д. 1, пом. 43';
const MAP_LINK = 'https://yandex.ru/maps/?text=' + encodeURIComponent('Тверь, бульвар Цанова, 1');

export const metadata = {
  title: 'Контакты «Сферы»: Москва, МО и офис в Твери — СФЕРА',
  description: 'Контакты проектной компании «Сфера»: телефон +7 (910) 531-95-08, почта sfera.eng@yandex.ru, офис в Твери, режим работы Пн–Пт 9:00–19:00. Реквизиты ООО «СФЕРА», мессенджеры и форма для заявки. Работаем по Москве, Московской и Тверской областям.',
  keywords: 'контакты Сфера, проектная компания контакты, телефон проектной организации, проектирование Тверь контакты, реквизиты ООО Сфера, заказать проект связаться',
  alternates: { canonical: '/kontakty/' },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/kontakty/', siteName: 'СФЕРА',
    title: 'Контакты проектной компании «Сфера»',
    description: 'Телефон, почта, офис и реквизиты проектной компании «Сфера». Работаем по Москве, Московской и Тверской областям.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function ContactsPage() {
  const f = readJSON('footer.json');
  const reqs = (f.req || []).map((x) => `<li>${esc(x)}</li>`).join('');

  const main = `<main>
    <section class="section page-head" id="form"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Контакты</nav>
      <h1 class="h2">Контакты</h1>
      <p class="section__desc">Проектная компания «Сфера»: проектирование коммерческой недвижимости и <a href="/razreshenie-na-stroitelstvo/">получение разрешения на строительство</a>. Москва, Московская и Тверская области: проектный офис в Твери, регулярные выезды ГИПов на участки в Москве и МО. На заявку с сайта перезваниваем в течение 15 минут.</p>

      <div class="contacts">
        <div class="contacts__info">
          <a class="contacts__phone" href="tel:+79105319508">+7 (910) 531-95-08</a>
          <p class="contacts__hours">Пн–Пт, с 9:00 до 19:00</p>

          <div class="contacts__ms">
            <a href="https://t.me/Sferaproekt" target="_blank" rel="noopener">Telegram</a>
            <a href="https://max.ru/se14526328_bot?start=site" target="_blank" rel="noopener">MAX</a>
            <a href="https://wa.me/79105319508" target="_blank" rel="noopener">WhatsApp</a>
          </div>

          <dl class="contacts__rows">
            <div><dt>Почта</dt><dd><a href="mailto:sfera.eng@yandex.ru">sfera.eng@yandex.ru</a></dd></div>
            <div><dt>Офис</dt><dd>${esc(OFFICE)} · <a href="${MAP_LINK}" target="_blank" rel="noopener">на карте →</a></dd></div>
            <div><dt>География</dt><dd>Москва, Московская и Тверская области, работаем и в других регионах</dd></div>
          </dl>

          <details class="contacts__req" open>
            <summary>Реквизиты ООО «СФЕРА» и допуски СРО<i></i></summary>
            <ul>${reqs}</ul>
            <p class="contacts__sro-links" style="margin-top:12px;display:flex;gap:14px;flex-wrap:wrap;font-size:14px;">
              <a href="/assets/docs/doc-full-proektirovanie.webp" target="_blank" rel="noopener">Выписка СРО: проектирование ↗</a>
              <a href="/assets/docs/doc-full-izyskaniya.webp" target="_blank" rel="noopener">Выписка СРО: инженерные изыскания ↗</a>
            </p>
          </details>
        </div>

        <form class="contacts__form form" data-form="contacts">
          <h2 class="contacts__form-title">Расскажите об объекте</h2>
          <p class="contacts__form-sub">Кадастровый номер участка, тип объекта и этап — этого хватит, чтобы ответить по делу.</p>
          <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" /></label>
          <label class="field"><span>Телефон</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
          <label class="field"><span>Объект и участок</span><input type="text" name="object" placeholder="например, склад 1 200 м², участок в Клину" /></label>
          <button type="submit" class="btn btn--orange btn--block">Получить разбор участка →</button>
          <label class="consent"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
        </form>
      </div>
    </div></section>
  </main>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ContactPage',
      '@id': DOMAIN + 'kontakty/', url: DOMAIN + 'kontakty/',
      name: 'Контакты — проектная компания «Сфера»', inLanguage: 'ru-RU',
      isPartOf: { '@type': 'WebSite', name: 'СФЕРА', url: DOMAIN },
      about: { '@id': DOMAIN + '#organization' },
      mainEntity: {
        '@type': 'Organization', name: 'Проектная компания «Сфера»', url: DOMAIN,
        telephone: '+7 (910) 531-95-08', email: 'sfera.eng@yandex.ru',
        address: {
          '@type': 'PostalAddress', streetAddress: 'бульвар Цанова, д. 1, пом. 43',
          addressLocality: 'Тверь', addressRegion: 'Тверская область', addressCountry: 'RU'
        },
        openingHoursSpecification: {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
          opens: '09:00', closes: '19:00'
        },
        contactPoint: [{
          '@type': 'ContactPoint', telephone: '+7 (910) 531-95-08',
          contactType: 'sales', areaServed: 'RU', availableLanguage: 'Russian'
        }]
      }
    }) + '</script>' +
    orgJsonLd() +
    breadcrumbJsonLd([{ name: 'Главная', path: '/' }, { name: 'Контакты', path: '/kontakty/' }]);

  const html = renderHeader(readJSON('header.json')) + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) +
    renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
