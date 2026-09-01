import fs from 'fs';
import path from 'path';

const file = path.join(process.cwd(), 'content', 'quiz.json');

const esc = (s) => (s == null ? '' : String(s));
const escAttr = (s) => esc(s).replace(/"/g, '&quot;');

export function getQuiz() {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function renderStep(st, i) {
  const opts = (st.options || [])
    .map((o) => `<button type="button" class="quiz-opt" data-value="${escAttr(o.value)}">${esc(o.label)}</button>`)
    .join('\n              ');
  const hint = st.hint ? `\n            <p class="quiz__hint">${esc(st.hint)}</p>` : '';
  const optCls = 'quiz__options' + (st.grid ? ' quiz__options--grid' : '');
  const mode = st.multi ? 'data-multi' : 'data-single';
  return `<div class="quiz__step${i === 0 ? ' is-active' : ''}" data-step="${i + 1}">
            <h3 class="quiz__q">${esc(st.question)}</h3>${hint}
            <div class="${optCls}" ${mode}>
              ${opts}
            </div>
          </div>`;
}

export function renderQuiz() {
  const q = getQuiz();
  const steps = q.steps || [];
  const total = steps.length + 1;
  const contactsStep = steps.length + 1;
  const stepsHtml = steps.map(renderStep).join('\n\n          ');

  return `<div class="quiz-modal" id="quizModal" hidden>
      <div class="quiz-modal__overlay" data-quiz-close></div>
      <div class="quiz-modal__dialog" role="dialog" aria-modal="true" aria-label="Расчёт стоимости проекта">
        <button class="quiz-modal__close" type="button" data-quiz-close aria-label="Закрыть">×</button>
        <div class="quiz-modal__head">
          <h2 class="h2">${esc(q.title)}</h2>
          <p class="section__desc">${esc(q.desc)}</p>
        </div>

        <div class="quiz" id="quizApp">
          <div class="quiz__progress"><div class="quiz__bar" id="quizBar"></div><span class="quiz__step-label" id="quizStepLabel">Шаг 1 из ${total}</span></div>

          ${stepsHtml}

          <div class="quiz__step" data-step="${contactsStep}">
            <h3 class="quiz__q">${esc(q.contacts_question)}</h3>
            <div class="quiz__contacts">
              <label class="field"><span>Ваше имя</span><input type="text" name="name" placeholder="Имя" /></label>
              <label class="field"><span>Телефон <i>*</i></span><input type="tel" name="phone" placeholder="+7 (___) ___-__-__" required /></label>
              <label class="field"><span>Удобное время для связи</span>
                <select name="time">
                  <option>В рабочее время (9:00–19:00)</option>
                  <option>Утром (9:00–12:00)</option>
                  <option>Днём (12:00–16:00)</option>
                  <option>Вечером (16:00–19:00)</option>
                </select>
              </label>
            </div>
            <label class="consent" style="margin-top:14px"><input type="checkbox" required checked /><span>Я согласен с <a href="/politika-konfidencialnosti/" target="_blank" rel="noopener">политикой конфиденциальности</a> и даю согласие на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a></span></label>
          </div>

          <div class="quiz__step quiz__success" data-step="done">
            <div class="quiz__success-ico">✓</div>
            <h3>${esc(q.success_title)}</h3>
            <p>${esc(q.success_text)}</p>
          </div>

          <div class="quiz__nav" id="quizNav">
            <button type="button" class="btn btn--ghost" id="quizBack">← Назад</button>
            <button type="button" class="btn btn--orange" id="quizNext" disabled>Далее →</button>
          </div>
        </div>
      </div>
    </div>`;
}

/**
 * Системный блок (модалки, квиз, кнопка «Рассчитать стоимость») для страниц,
 * которые формируют собственную разметку JSON-LD. Organization и WebSite из
 * system.html вырезаются, чтобы они не задваивались.
 */
export function stripSharedJsonLd(html) {
  return String(html).replace(
    /<script type="application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"(?:Organization|WebSite)"[\s\S]*?<\/script>/g,
    ''
  );
}
