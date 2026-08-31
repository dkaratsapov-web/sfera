import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd, orgJsonLd, TYPES_CONTACT } from '../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

const OFFICE = 'Тверская обл., г. Тверь, б-р Цанова, д. 1, пом. 43';
const LEGAL = '170100, Тверская обл., г. Тверь, ул. Лидии Базановой, д. 20, оф. 4';
const MAP_LINK = 'https://yandex.ru/maps/?text=' + encodeURIComponent('Тверь, бульвар Цанова, 1');

export const metadata = {
  title: 'Контакты — проектная компания «Сфера»: телефон, почта, офис в Твери',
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
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Контакты</nav>
      <h1 class="h2">Контакты</h1>
      <p class="section__desc">Проектная компания «Сфера»: проектирование коммерческой недвижимости и <a href="/razreshenie-na-stroitelstvo/">получение разрешения на строительство</a>. Работаем по Москве, Московской и Тверской областям, офис — в Твери. Ответим в рабочее время, а на заявку с сайта перезваниваем в течение 15 минут.</p>
    </div></section>

    <section class="section" style="padding-top:0"><div class="container">
      <div class="why">
        <div class="why-card">
          <div class="why-card__ico">☎</div>
          <h3>Телефон</h3>
          <p><a href="tel:+79105319508">+7 (910) 531-95-08</a><br />Пн–Пт, с 9:00 до 19:00</p>
        </div>
        <div class="why-card">
          <div class="why-card__ico">@</div>
          <h3>Почта</h3>
          <p><a href="mailto:sfera.eng@yandex.ru">sfera.eng@yandex.ru</a><br />Отвечаем в рабочее время</p>
        </div>
        <div class="why-card">
          <div class="why-card__ico">◎</div>
          <h3>Офис</h3>
          <p>${esc(OFFICE)}<br /><a href="${MAP_LINK}" target="_blank" rel="noopener">Посмотреть на карте →</a></p>
        </div>
        <div class="why-card">
          <div class="why-card__ico">✎</div>
          <h3>Мессенджеры</h3>
          <p><a href="https://t.me/Sferaproekt" target="_blank" rel="noopener">Telegram</a> · <a href="https://max.ru/u/f9LHodD0cOJnnRGxFYuB6jjD595V60rUP_dC4slTL9vbu1ZBiY3dTpJfwj0" target="_blank" rel="noopener">MAX</a> · <a href="https://wa.me/79105319508" target="_blank" rel="noopener">WhatsApp</a></p>
        </div>
      </div>
    </div></section>

    <section class="section section--audit" id="form"><div class="container audit">
      <div class="audit__info">
        <h2 class="h2">Напишите нам о своём объекте</h2>
        <p class="section__desc">Чем больше вводных, тем точнее ответ. Полезно указать:</p>
        <ul class="audit__list">
          <li><span>01</span> Кадастровый номер участка — по нему видно ВРИ и ограничения</li>
          <li><span>02</span> Тип объекта и примерную площадь</li>
          <li><span>03</span> Что уже есть на руках: ГПЗУ, изыскания, технические условия</li>
          <li><span>04</span> На каком этапе объект: идея, проект, стройка или уже построен</li>
        </ul>
      </div>
      <form class="audit__form form" data-form="contacts">
        <h3 class="audit__form-title">Оставить заявку</h3>
        <label class="field"><span>Имя</span><input type="text" name="name" placeholder="Имя" required /></label>
        <label class="field"><span>Телефон</span><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
        <label class="field"><span>Объект и участок</span><input type="text" name="object" placeholder="например, склад 1 200 м², участок в Клину" /></label>
        <button type="submit" class="btn btn--orange btn--block">Отправить →</button>
        <p class="form__note">Отправляя данные, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработкой персональных данных</a>.</p>
      </form>
    </div></section>

    <section class="section section--dark"><div class="container">
      <div class="section__head section__head--light"><h2 class="h2">С чем к нам обращаются</h2><p class="section__desc">Если не уверены, ваш ли это случай — позвоните, подскажем бесплатно.</p></div>
      <div class="stages">
        <div class="stage"><span class="stage__num">1</span><h3>Проверить участок до покупки</h3><p>Скажем, что на нём можно построить и какие ограничения всплывут. <a href="/articles/analiz-zemelnogo-uchastka/">Как это устроено</a>.</p></div>
        <div class="stage"><span class="stage__num">2</span><h3>Спроектировать объект</h3><p>Полный цикл по шести направлениям — от эскиза до рабочей документации.</p></div>
        <div class="stage"><span class="stage__num">3</span><h3>Получить разрешение</h3><p>Соберём комплект, подадим и отработаем замечания — <a href="/razreshenie-na-stroitelstvo/">получение РНС</a>.</p></div>
        <div class="stage"><span class="stage__num">4</span><h3>Узаконить построенное</h3><p>Приведём документы в соответствие с фактом и доведём до <a href="/articles/razreshenie-na-vvod-v-ekspluataciyu/">разрешения на ввод</a>.</p></div>
      </div>
      <div class="types__cta">
        <div class="types__cta-main">
          <p>Не дозвонились или удобнее написать? — <b>оставьте номер, перезвоним сами</b></p>
          <form class="types__form form" data-form="contacts-callback">
            <label class="field"><input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <button type="submit" class="btn btn--orange">Заказать звонок</button>
            <p class="form__note form__note--full">Нажимая кнопку, вы соглашаетесь с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a>.</p>
          </form>
        </div>
        ${TYPES_CONTACT}
      </div>
    </div></section>

    <section class="section section--mist"><div class="container">
      <div class="section__head"><h2 class="h2">Реквизиты</h2><p class="section__desc">Работаем по договору с фиксированным составом работ и сроками. Юридический адрес: ${esc(LEGAL)}.</p></div>
      <ul class="seo__tags">${reqs}</ul>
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
