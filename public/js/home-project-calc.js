import { calculatePrice } from './project-price.js?v=1';

const form = document.querySelector('#home-project-calc');
const { area, floors, type, region, permit } = form.elements;
const money = new Intl.NumberFormat('ru-RU');

function updateEstimate() {
  const price = calculatePrice({
    area: area.valueAsNumber, floors: floors.valueAsNumber, type: type.value, region: region.value,
    omitEcology: true
  });
  permit.value = price ? money.format(price.permit) + ' ₽' : '—';
}

form.addEventListener('input', updateEstimate);
form.addEventListener('change', updateEstimate);
updateEstimate();
