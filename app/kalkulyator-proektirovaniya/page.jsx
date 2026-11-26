import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd } from '../../lib/getBlocks';

const slug = '/kalkulyator-proektirovaniya/';
const title = 'Калькулятор стоимости проектирования и РНС';
const description = 'Рассчитайте бюджет проектирования коммерческого объекта, инженерных изысканий и получения разрешения на строительство. Ввод в эксплуатацию показан отдельно.';
const read = (name) => fs.readFileSync(path.join(process.cwd(), 'content', name), 'utf8');

export const metadata = {
  title, description, alternates: { canonical: slug },
  openGraph: { type: 'website', locale: 'ru_RU', title, description, url: slug, images: ['/og.png?v=2'] }
};

export default function ProjectCalculatorPage() {
  const header = renderHeader(JSON.parse(read('parts/header.json')));
  const footer = renderFooter(JSON.parse(read('parts/footer.json')));
  const system = read('parts/system.html').replace('<!-- QUIZ:AUTO -->', '');
  const main = `<main class="project-calc">
    <section class="section page-head"><div class="container">
      <nav class="breadcrumbs"><a href="/">Главная</a> — Калькулятор проектирования</nav>
      <h1 class="h2">Калькулятор стоимости проектирования и РНС</h1>
      <p class="section__desc">Укажите параметры коммерческого объекта. Калькулятор покажет бюджет до разрешения на строительство и отдельную стоимость ввода после стройки.</p>
      <noscript><p>Для расчёта включите JavaScript в браузере.</p></noscript>
      <div class="project-calc__grid">
        <form id="project-calc-form" class="project-calc__panel">
          <h2>Параметры объекта</h2>
          <div class="project-calc__fields">
            <label class="field"><span>Общая площадь, м²</span><input name="area" type="number" inputmode="decimal" min="0.01" step="any" value="1000" required></label>
            <label class="field"><span>Надземных этажей</span><input name="floors" type="number" inputmode="numeric" min="0" step="1" value="1" required></label>
            <label class="field"><span>Тип объекта</span><select name="type">
              <option value="warehouse">Склад или ангар</option><option value="shop">Магазин</option><option value="cafe">Кафе</option>
              <option value="services">Бытовое обслуживание</option><option value="autoservice">Автосервис</option>
              <option value="production">Производство</option><option value="accommodation">Гостиница, хостел или мотель</option><option value="gas">АЗС</option>
            </select></label>
            <label class="field"><span>Регион</span><select name="region">
              <option value="mo">Московская область</option><option value="lo">Ленинградская область</option>
              <option value="capitals">Москва или Санкт-Петербург</option><option value="other">Остальные регионы</option>
            </select></label>
          </div>
          <div class="project-calc__options">
            <label><input name="reconstruction" type="checkbox"> Реконструкция</label>
            <label hidden><input name="outsideZone" type="checkbox" disabled> СЗЗ выходит за границу участка</label>
            <label hidden><input name="omitEcology" type="checkbox" disabled> Ответ Минэкологии МО подтверждает, что экологические изыскания не нужны</label>
            <label><input name="fso" type="checkbox"> Требуется согласование ФСО</label>
          </div>
        </form>
        <div class="project-calc__panel project-calc__result" aria-live="polite" aria-atomic="true">
          <p id="project-calc-note" hidden>Укажите площадь больше нуля и целое число надземных этажей.</p>
          <div id="project-calc-result" hidden>
            <p class="project-calc__badge" data-scenario></p>
            <p class="project-calc__muted" data-reasons></p>
            <h2>Бюджет до РНС</h2>
            <strong class="project-calc__total" data-price="permit"></strong>
            <dl class="project-calc__rows">
              <div><dt>Проект и сопровождение РНС</dt><dd data-price="project"></dd></div>
              <div><dt>Инженерные изыскания</dt><dd data-price="surveys"></dd></div>
              <div data-optional hidden><dt>Негосударственная экспертиза</dt><dd data-price="expertise"></dd></div>
              <div data-optional hidden><dt>Обследование и обмеры</dt><dd data-price="inspection"></dd></div>
              <div data-optional hidden><dt>Проект СЗЗ</dt><dd data-price="sanitary"></dd></div>
              <div data-optional hidden><dt>Согласование ФСО</dt><dd data-price="security"></dd></div>
            </dl>
            <dl class="project-calc__rows project-calc__stages">
              <div><dt>Ввод после строительства</dt><dd data-price="commissioning"></dd></div>
              <div><dt>Всего с вводом</dt><dd data-price="total"></dd></div>
              <div><dt>Проект и подача на РНС</dt><dd data-time></dd></div>
            </dl>
            <p class="project-calc__muted" data-ecology hidden>По умолчанию экологические изыскания включены. Для обычного объекта в МО их необходимость уточняется по ответу Минэкологии.</p>
            <p class="project-calc__muted" data-gas hidden>Типовой коэффициент для обычной АЗС в модели не задан. Расчёт показывает базовую ставку, итог уточнит специалист.</p>
          </div>
        </div>
      </div>
      <div class="project-calc__details">
        <p>Расчёт предварительный, без НДС. Строки округлены до 10 000 ₽. Стоимость стройки, рабочая документация, АГР, СТУ и выезды за пределы 150 км от МКАД в расчёт не входят. Индивидуальные опции уточняются отдельно.</p>
        <p>Калькулятор показывает сценарий по ценовой модели. Необходимость экспертизы и состав процедур проверяются отдельно по документам объекта и участка.</p>
        <button class="btn btn--orange" type="button" data-lead-open>Уточнить расчёт со специалистом</button>
        <a href="/kalkulyator-byudzheta/">Рассчитать бюджет строительства</a>
      </div>
    </div></section>
  </main>
  <link rel="stylesheet" href="/css/project-calculator.css?v=1">
  <script type="module" src="/js/project-calculator.js?v=1"></script>`;
  const crumbs = breadcrumbJsonLd([{ name: 'Главная', path: '/' }, { name: 'Калькулятор проектирования', path: slug }]);
  return <div dangerouslySetInnerHTML={{ __html: header + main + system + footer + crumbs }} />;
}
