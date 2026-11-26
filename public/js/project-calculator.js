import { calculatePrice } from './project-price.js?v=1';

const form = document.querySelector('#project-calc-form');
const result = document.querySelector('#project-calc-result');
const note = document.querySelector('#project-calc-note');
const fields = form.elements;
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
form.addEventListener('submit', (event) => event.preventDefault());
update();
