export function renderProjectCalculator(contacts, { embedded = false } = {}) {
  const consent = '<label class="consent"><input type="checkbox" required><span>Согласен на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>';
  const phone = '<input type="tel" name="phone" aria-label="Номер телефона" placeholder="+7 (___) ___-__-__" autocomplete="tel" required>';
  return `${embedded ? '<div class="project-calc project-calc--embedded">' : '<main class="project-calc">'}
    <section class="section page-head"${embedded ? ' id="kalkulyator-proektirovaniya" aria-labelledby="project-calc-title"' : ''}><div class="container">
      ${embedded ? '' : '<nav class="breadcrumbs"><a href="/">Главная</a> — Калькулятор проектирования</nav>'}
      ${embedded ? '<h2 class="h2" id="project-calc-title">Калькулятор стоимости проектирования и РНС</h2>' : '<h1 class="h2">Калькулятор стоимости проектирования и РНС</h1>'}
      <p class="section__desc">Укажите параметры коммерческого объекта. Калькулятор покажет бюджет до разрешения на строительство и отдельную стоимость ввода после стройки.</p>
      <noscript><p>Для расчёта включите JavaScript в браузере.</p></noscript>
      <div class="project-calc__switch">
        <input type="radio" id="project-view-input" name="project-view" checked>
        <label for="project-view-input">Параметры</label>
        <input type="radio" id="project-view-result" name="project-view">
        <label for="project-view-result">Расчёт</label>
      </div>
      <div class="project-calc__grid">
        <div class="project-calc__panel project-calc__input">
        <form id="project-calc-form">
          ${embedded ? '<h3>Параметры объекта</h3>' : '<h2>Параметры объекта</h2>'}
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
            <label hidden><input name="omitEcology" type="checkbox" checked disabled> Ответ Минэкологии МО подтверждает, что экологические изыскания не нужны</label>
            <label><input name="fso" type="checkbox"> Требуется согласование ФСО</label>
          </div>
        </form>
          <button type="submit" form="project-calc-form" class="btn btn--orange project-calc__next">Посмотреть расчёт</button>
        </div>
        <div class="project-calc__panel project-calc__result" aria-live="polite" aria-atomic="true">
          <p id="project-calc-note" hidden>Укажите площадь больше нуля и целое число надземных этажей.</p>
          <div id="project-calc-result" hidden>
            <header class="project-estimate__header">
              ${embedded ? '<h3>Предварительная смета</h3>' : '<h2>Предварительная смета</h2>'}
              <p class="project-calc__badge" data-scenario></p>
            </header>
            <p class="project-calc__muted" data-reasons></p>
            <div class="project-estimate__columns"><span>01 / Работы до РНС</span><span>Стоимость, ₽</span></div>
            <dl class="project-calc__rows project-estimate__lines">
              <div><dt>Проект и сопровождение РНС</dt><dd data-price="project"></dd></div>
              <div><dt>Инженерные изыскания</dt><dd data-price="surveys"></dd></div>
              <div data-optional hidden><dt>Негосударственная экспертиза</dt><dd data-price="expertise"></dd></div>
              <div data-optional hidden><dt>Обследование и обмеры</dt><dd data-price="inspection"></dd></div>
              <div data-optional hidden><dt>Проект СЗЗ</dt><dd data-price="sanitary"></dd></div>
              <div data-optional hidden><dt>Согласование ФСО</dt><dd data-price="security"></dd></div>
            </dl>
            <div class="project-estimate__subtotal">
              <span>Итого до РНС</span>
              <strong class="project-calc__total" data-price="permit"></strong>
            </div>
            <div class="project-estimate__columns"><span>02 / После строительства</span><span>Стоимость, ₽</span></div>
            <dl class="project-calc__rows project-estimate__lines project-calc__stages">
              <div><dt>Ввод после строительства</dt><dd data-price="commissioning"></dd></div>
              <div class="project-estimate__total"><dt>Всего с вводом</dt><dd data-price="total"></dd></div>
            </dl>
            <div class="project-estimate__duration"><span>Проект и подача на РНС</span><strong data-time></strong></div>
            <p class="project-calc__muted" data-ecology hidden>По умолчанию экологические изыскания включены. Для обычного объекта в МО их необходимость уточняется по ответу Минэкологии.</p>
            <p class="project-calc__muted" data-gas hidden>Типовой коэффициент для обычной АЗС в модели не задан. Расчёт показывает базовую ставку, итог уточнит специалист.</p>
          </div>
          <button type="button" class="btn btn--orange project-calc__send" data-project-send hidden>Получить точную смету по расчёту</button>
        </div>
      </div>
      <div class="project-calc__details">
        <details><summary>Что входит в расчёт</summary>
          <div class="project-calc__note">
            <ul>
              <li>Расчёт предварительный, без НДС. Работы выполняются ООО «СФЕРА» по допускам СРО (СРО-И-036-18122012).</li>
              <li>Строки округлены до 10 000 ₽.</li>
              <li>Стоимость стройки, рабочая документация, АГР, СТУ и выезды за пределы 150 км от МКАД в расчёт не входят.</li>
              <li>Индивидуальные опции уточняются отдельно.</li>
              <li>Калькулятор показывает сценарий по ценовой модели.</li>
              <li>Необходимость экспертизы и состав процедур проверяются отдельно по документам объекта и участка.</li>
            </ul>
          </div>
        </details>
      </div>
      ${embedded
        ? `<div class="project-calc__alt">
            <span>Нужен ориентир полного бюджета объекта вместе со строительством и сетями?</span>
            <a class="btn btn--ghost" href="/kalkulyator-byudzheta/">Калькулятор бюджета объекта →</a>
          </div>`
        : `<section class="project-contact" aria-labelledby="project-contact-title">
        <div class="project-contact__links">
          <h2 id="project-contact-title">Связаться со специалистом</h2>
          <div>
            <a href="${contacts.phone_href}">${contacts.phone}</a>
            <a href="https://t.me/Sferaproekt" target="_blank" rel="noopener">Telegram</a>
            <a href="https://max.ru/u/f9LHodD0cOJnnRGxFYuB6jjD595V60rUP_dC4slTL9vbu1ZBiY3dTpJfwj0" target="_blank" rel="noopener">MAX</a>
            <a href="https://wa.me/79105319508" target="_blank" rel="noopener">WhatsApp</a>
          </div>
        </div>
        <form class="form project-contact__form" data-form="project-contact">
          <div class="project-contact__fields"><label class="field">${phone}</label><button type="submit" class="btn btn--ghost">Перезвоните мне</button></div>
          ${consent}
        </form>
      </section>`}
      <dialog class="project-send-dialog" aria-labelledby="project-send-title" id="project-send-dialog">
        <button class="project-send-dialog__close" type="button" aria-label="Закрыть" data-project-close>×</button>
        ${embedded ? '<h3 id="project-send-title">Отправить расчёт специалисту</h3>' : '<h2 id="project-send-title">Отправить расчёт специалисту</h2>'}
        <p data-project-preview></p>
        <form class="form" data-form="project-price">
          <input type="hidden" name="raschet">
          <label class="field"><span>Телефон для обратной связи</span>${phone}</label>
          ${consent}
          <button type="submit" class="btn btn--orange">Отправить расчёт</button>
        </form>
      </dialog>
    </div></section>
  ${embedded ? '</div>' : '</main>'}
  <link rel="stylesheet" href="/css/project-calculator.css?v=9">
  <script type="module" src="/js/project-calculator.js?v=6"></script>`;
}
