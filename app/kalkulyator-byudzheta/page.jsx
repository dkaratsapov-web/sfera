import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd, orgJsonLd } from '../../lib/getBlocks';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const URL = DOMAIN + 'kalkulyator-byudzheta/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));
const rates = () => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'calc-budget.json'), 'utf8'));

export const metadata = {
  title: 'Калькулятор бюджета строительства склада и магазина — СФЕРА',
  description: 'Онлайн-калькулятор бюджета коммерческого объекта: изыскания, проект, коробка, пол под нагрузку, доки, пожаротушение, сети, благоустройство и ввод. Считает вилку по статьям и цену за квадратный метр, показывает структуру затрат. Расчёт можно скачать или прислать нам на проверку.',
  keywords: 'калькулятор строительства склада, расчёт стоимости строительства магазина, бюджет коммерческого объекта, стоимость склада за м2, сколько стоит построить склад, расчёт затрат на строительство',
  alternates: { canonical: '/kalkulyator-byudzheta/' },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/kalkulyator-byudzheta/', siteName: 'СФЕРА',
    title: 'Калькулятор бюджета строительства коммерческого объекта',
    description: 'Все статьи затрат построчно, структура бюджета и цена за метр. Считается сразу, в браузере.',
    images: ['/og.png?v=2']
  },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

const FAQ = [
  {
    q: 'Почему расчёт показан вилкой, а не одной цифрой?',
    a: 'Потому что одна цифра здесь была бы выдумкой. Стоимость коробки зависит от высоты и конструктива, пол — от нагрузки и типа техники, подключение к сетям — от расстояния до точки, а не от мощности. Вилка показывает диапазон, в котором окажется объект, и структуру затрат. Точная смета считается по исходным данным конкретного участка.'
  },
  {
    q: 'Откуда взяты ставки в калькуляторе?',
    a: 'Проектная часть (изыскания, проект и сопровождение РНС, экспертиза, обследование, СЗЗ, ФСО и ввод) считается по единой модели «Сферы» без НДС — точно так же, как в отдельном калькуляторе проектирования. Строительные статьи (коробка, пол, доки, пожаротушение, электросети, покрытия) — это рыночные ориентиры подрядчиков на 2026 год; мы проектируем, а не строим, поэтому сметы строителей в вашем регионе могут отличаться.'
  },
  {
    q: 'Что в расчёт не входит?',
    a: 'Покупка участка, подключение к воде, канализации и теплу, примыкание к дороге, оборудование и стеллажи, а также стоимость денег за срок стройки. Сети и примыкание не вошли намеренно: их цена определяется расстоянием до точки подключения и тем, по каким землям идёт трасса, — без кадастрового номера это гадание.'
  },
  {
    q: 'Почему площадь покрытий сопоставима с площадью здания?',
    a: 'У склада фуре нужно место для разворота и постановки под погрузку, у магазина — нормативная парковка с проездами. Плюс пожарный проезд, разгрузочная площадка, площадка для отходов и тротуары. На маленьком участке это съедает площадь, которую планировали под само здание.'
  },
  {
    q: 'Сколько времени занимает путь от участка до ввода?',
    a: 'Срок складывается из изысканий, проекта, экспертизы при необходимости, получения разрешения, стройки и ввода объекта. Часть шагов идёт только последовательно: геологию не заказать без топосъёмки, разрешение не получить без проекта. Месяцы теряются не на стройке, а на исходных данных, поэтому график стоит разложить до начала работ.'
  }
];

export default function CalcPage() {
  const R = rates();
  const types = Object.keys(R.types).map((k, i) =>
    `<label class="calc__type"><input type="radio" name="objtype" value="${esc(k)}"${i === 0 ? ' checked' : ''} /><span>${esc(R.types[k].title)}</span></label>`
  ).join('');

  const faqHtml = FAQ.map((x) =>
    `<details class="faq__item"><summary>${esc(x.q)}</summary><div class="faq__a"><p>${esc(x.a)}</p></div></details>`
  ).join('');

  const main = `<main>
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Калькулятор бюджета</nav>
      <h1 class="h2">Калькулятор бюджета строительства</h1>
      <p class="section__desc">Цена за квадратный метр — это коробка. Объект коробкой не заканчивается: за периметром здания начинаются сети, съезд, парковка и площадка, а внутри — пол под нагрузку, ворота и пожаротушение по технологии. Калькулятор раскладывает бюджет по статьям, показывает их доли и пересчитывает в цену за метр. Считается прямо в браузере: ничего никуда не отправляется, пока вы сами не нажмёте кнопку.</p>

      <div class="calc__alt-link"><a class="btn btn--ghost" href="/kalkulyator-proektirovaniya/">Отдельный расчёт стоимости проектирования и РНС →</a></div>

      <div class="calc" id="calc">
        <div class="calc__form">
          <div class="calc__types">${types}</div>

          <div class="calc__grid">
            <div class="field field--area">
              <label class="field__inner" for="c-area"><span>Площадь здания, м²</span>
                <input type="number" id="c-area" min="50" step="10" value="1500" inputmode="numeric" /></label>
              <div class="calc__presets" role="group" aria-label="Быстрый выбор площади">
                <button type="button" class="calc__preset" data-area="500">500</button>
                <button type="button" class="calc__preset" data-area="1000">1 000</button>
                <button type="button" class="calc__preset is-active" data-area="1500">1 500</button>
                <button type="button" class="calc__preset" data-area="3000">3 000</button>
                <button type="button" class="calc__preset" data-area="5000">5 000 м²</button>
              </div>
            </div>
            <label class="field"><span>Надземных этажей</span>
              <input type="number" id="c-floors" min="1" step="1" value="1" inputmode="numeric" /></label>
            <label class="field"><span>Регион</span>
              <select id="c-region">
                <option value="mo">Московская область</option>
                <option value="lo">Ленинградская область</option>
                <option value="capitals">Москва или Санкт-Петербург</option>
                <option value="other">Остальные регионы</option>
              </select></label>
            <label class="field"><span>Площадь участка, соток</span>
              <input type="number" id="c-plot" min="1" step="1" value="100" inputmode="numeric" /></label>
            <label class="field"><span>Число ворот с доками</span>
              <input type="number" id="c-docks" min="0" step="1" value="3" inputmode="numeric" /></label>
            <label class="field"><span>Мощность, кВт</span>
              <input type="number" id="c-power" min="0" step="10" value="250" inputmode="numeric" /></label>
            <label class="field"><span>Покрытия и парковка, м²</span>
              <input type="number" id="c-pave" min="0" step="50" placeholder="прикинем сами" inputmode="numeric" /></label>
          </div>

          <div class="calc__checks">
            <label class="calc__check"><input type="checkbox" id="c-warm" checked /><span>Отапливаемое здание</span></label>
            <label class="calc__check"><input type="checkbox" id="c-reconstruction" /><span>Реконструкция</span></label>
            <label class="calc__check" hidden><input type="checkbox" id="c-outside-zone" disabled /><span>СЗЗ выходит за границу участка</span></label>
            <label class="calc__check"><input type="checkbox" id="c-omit-ecology" checked /><span>Ответ Минэкологии МО: экологические изыскания не нужны</span></label>
            <label class="calc__check"><input type="checkbox" id="c-fso" /><span>Требуется согласование ФСО</span></label>
          </div>
        </div>

        <div class="calc__out" id="calc-out"></div>

        <div class="calc__act" id="calc-act" hidden>
          <div class="calc__save">
            <button type="button" class="btn btn--ghost" id="calc-print">Сохранить расчёт в PDF</button> <a class="btn btn--orange" href="/kalkulyator-proektirovaniya/">Рассчитать проект и РНС →</a> <button type="button" class="btn btn--ghost" data-lead-open data-lead-title="Проверить участок до стройки" data-lead-sub="Пришлите кадастровый номер — проверим ограничения и уточним бюджет">Проверить участок</button>
            <span>Откроется окно печати — выберите «Сохранить как PDF»</span>
          </div>
          <form class="calc__send form" data-form="calc-budget">
            <input type="hidden" name="raschet" value="" />
            <label class="field"><span>Телефон</span>
              <input type="tel" name="phone" inputmode="tel" placeholder="+7 (___) ___-__-__" required /></label>
            <label class="field"><span>Кадастровый номер участка</span>
              <input type="text" name="object" placeholder="если есть — посчитаем точно" /></label>
            <button type="submit" class="btn btn--orange">Проверить расчёт с инженером</button>
            <label class="consent"><input type="checkbox" required /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </form>
        </div>
        <div class="calc__sticky" id="calc-sticky" hidden>
          <div class="calc__sticky-nums">
            <span class="calc__sticky-lbl">Итого под ключ</span>
            <b class="calc__sticky-val" id="calc-sticky-total">—</b>
            <small class="calc__sticky-sub" id="calc-sticky-sub">—</small>
          </div>
          <button type="button" class="calc__sticky-btn" id="calc-sticky-go">К смете ↓</button>
        </div>
      </div>
      <script type="application/json" id="calc-rates">${JSON.stringify(R)}</script>
    </div></section>

    <section class="section"><div class="container">
      <h2 class="h2">Что стоит проверить до того, как считать</h2>
      <div class="calc__cards">
        <div class="calc__card"><h3>Категория и вид использования</h3><p>Земля должна допускать коммерческое строительство, а вид разрешённого использования — соответствовать объекту. Смена возможна не всегда, и проверять это нужно до сделки. Подробно — в статье <a href="/articles/kak-izmenit-vri-uchastka/">о смене ВРИ участка</a>.</p></div>
        <div class="calc__card"><h3>Предельные параметры</h3><p>Высота, этажность, процент застройки и отступы заданы градостроительным планом. Бывает, что задуманный объект в них просто не помещается — <a href="/uslugi/gpzu/">получение ГПЗУ</a> стоит поставить первым шагом.</p></div>
        <div class="calc__card"><h3>Расстояние до сетей</h3><p>Стоимость подключения определяется не мощностью, а расстоянием до точки и тем, по чьим землям идёт трасса. Сто метров и восемьсот выглядят в технических условиях одинаково, а в смете — нет.</p></div>
        <div class="calc__card"><h3>Съезд с дороги</h3><p>Без примыкания к объекту не подъехать. На дорогах с высокой интенсивностью нужны полосы разгона и торможения — это отдельный проект со своим сроком и бюджетом.</p></div>
      </div>
      <p class="section__desc">Когда исходные данные собраны, дальше идёт <a href="/razreshenie-na-stroitelstvo/">получение разрешения на строительство</a>, а до него — <a href="/proektirovanie/">проектная документация</a>. Что входит в комплект и сколько занимает каждый шаг, разобрано в статье <a href="/articles/proektirovanie-kommercheskoy-nedvizhimosti/">об этапах проектирования</a>.</p>
    </div></section>

    <section class="section section--mist"><div class="container">
      <h2 class="h2">Вопросы о расчёте</h2>
      <div class="faq">${faqHtml}</div>
    </div></section>
  </main>
  <script type="module" src="/js/calc.js?v=7"></script>`;

  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebApplication',
      '@id': URL + '#app', url: URL,
      name: 'Калькулятор бюджета строительства коммерческого объекта',
      applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
      inLanguage: 'ru-RU',
      description: 'Расчёт бюджета склада, магазина или производственного здания по статьям затрат: изыскания, проект, коробка, пол, доки, пожаротушение, сети, благоустройство, ввод.',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' },
      provider: { '@id': DOMAIN + '#organization' }
    }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      '@id': URL + '#faq',
      mainEntity: FAQ.map((x) => ({
        '@type': 'Question', name: x.q,
        acceptedAnswer: { '@type': 'Answer', text: x.a }
      }))
    }) + '</script>' +
    orgJsonLd() +
    breadcrumbJsonLd([{ name: 'Главная', path: '/' }, { name: 'Калькулятор бюджета', path: '/kalkulyator-byudzheta/' }]);

  const html = renderHeader(readJSON('header.json')) + main +
    renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
