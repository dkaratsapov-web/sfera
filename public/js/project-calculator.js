import { calculatePrice } from './project-price.js?v=1';

const form = document.querySelector('#project-calc-form');
const result = document.querySelector('#project-calc-result');
const note = document.querySelector('#project-calc-note');
const fields = form.elements;
const send = document.querySelector('[data-project-send]');
const rubles = new Intl.NumberFormat('ru-RU');
const money = (value) => rubles.format(value) + ' ₽';

function update() {
  const area = fields.area.valueAsNumber;
  const floors = fields.floors.valueAsNumber;
  const type = fields.type.value;
  const region = fields.region.value;
  const zoneVisible = type === 'production' || type === 'gas';
  fields.outsideZone.disabled = !zoneVisible;
  fields.outsideZone.closest('label').hidden = !zoneVisible;

  const price = calculatePrice({
    area, floors, type, region, reconstruction: fields.reconstruction.checked,
    outsideZone: fields.outsideZone.checked, omitEcology: fields.omitEcology.checked,
    fso: fields.fso.checked
  });
  const ecologyVisible = region === 'mo' && price?.expert === false;
  fields.omitEcology.disabled = !ecologyVisible;
  fields.omitEcology.closest('label').hidden = !ecologyVisible;
  result.hidden = !price;
  note.hidden = !!price;
  send.hidden = !price;
  if (!price) return;

  for (const element of result.querySelectorAll('[data-price]')) {
    const value = price[element.dataset.price];
    element.textContent = money(value);
    if (element.closest('[data-optional]')) element.closest('[data-optional]').hidden = value === 0;
  }
  result.querySelector('[data-scenario]').textContent =
    price.expert ? 'С экспертизой' : 'Обычный объект по модели';
  result.querySelector('[data-reasons]').textContent = price.reasons.join(' · ');
  result.querySelector('[data-time]').textContent =
    price.months === 5 ? '5 месяцев' : price.months + ' месяцев';
  result.querySelector('[data-ecology]').hidden = !price.ecologyOpen;
  result.querySelector('[data-gas]').hidden = !price.gasRateOpen;
}

form.addEventListener('input', update);
form.addEventListener('change', update);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const resultTab = document.querySelector('#project-view-result');
  if (document.querySelector('.project-calc__next').getClientRects().length) {
    resultTab.checked = true;
    resultTab.focus();
  }
});
const params = new URLSearchParams(form.closest('.project-calc--embedded') ? '' : location.search);
for (const key of ['area', 'floors', 'type', 'region']) {
  const value = params.get(key);
  if (value === null || value === '') continue;
  const field = fields[key];
  const original = field.value;
  field.value = value;
  if (!field.value || !field.validity.valid) field.value = original;
}
update();

const dialog = document.querySelector('#project-send-dialog');
const selectedText = (select) => select.selectedOptions[0].textContent.trim();

send.addEventListener('click', () => {
  const rows = [...result.querySelectorAll('[data-price]')].filter(
    (element) => !element.closest('[hidden]')
  );
  const summary = [
    selectedText(fields.type), fields.area.value + ' м²',
    fields.floors.value + ' надземн. эт.', selectedText(fields.region),
    result.querySelector('[data-scenario]').textContent
  ].join(' · ');
  const options = [
    fields.reconstruction.checked && 'Реконструкция',
    !fields.outsideZone.disabled && fields.outsideZone.checked && 'СЗЗ за границей',
    !fields.omitEcology.disabled && fields.omitEcology.checked && 'Экологические изыскания не включены',
    fields.fso.checked && 'ФСО'
  ].filter(Boolean).join(', ');
  const amounts = rows.map((element) => {
    const label = element.closest('dl div')?.querySelector('dt')?.textContent || 'До РНС';
    return label + ': ' + element.textContent;
  });
  const duration = result.querySelector('[data-time]').textContent;
  dialog.querySelector('[name=raschet]').value =
    [summary, options, ...amounts, 'Проект и подача: ' + duration, 'Без НДС'].filter(Boolean).join('; ');
  dialog.querySelector('[data-project-preview]').textContent =
    summary + '. До РНС: ' + result.querySelector('[data-price=permit]').textContent + '.';
  dialog.showModal();
});

dialog.querySelector('[data-project-close]').addEventListener('click', () => dialog.close());
