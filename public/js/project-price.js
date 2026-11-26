export const types = {
  warehouse: 1, shop: 1.1, cafe: 1.15, services: 1.15, autoservice: 1.15,
  production: 1.2, accommodation: 1, gas: 1
};
export const regions = { capitals: 1.2, mo: 1, lo: 1, other: 0.75 };

const round = (value) => Math.round((value + 1e-7) / 10000) * 10000;

export function calculatePrice(input) {
  const { area, floors, type, region, reconstruction, outsideZone, omitEcology, fso } = input;
  if (!Number.isFinite(area) || area <= 0 || !Number.isSafeInteger(floors) || floors < 0 ||
      !Object.hasOwn(types, type) || !Object.hasOwn(regions, region)) return null;
  const zone = outsideZone && (type === 'production' || type === 'gas');
  const reasons = [
    area > 1500 && 'Площадь больше 1 500 м²',
    floors > 2 && 'Больше двух надземных этажей',
    type === 'accommodation' && 'Объект для проживания',
    zone && 'СЗЗ выходит за границы участка'
  ].filter(Boolean);
  const expert = reasons.length > 0;
  const regionalRate = regions[region];
  const typeRate = expert ? 1 : reconstruction ? 1.15 : types[type];
  const base = expert
    ? 1600000 + 400 * Math.min(area, 5000) + 300 * Math.max(area - 5000, 0)
    : 400000 + 800 * Math.min(area, 500) + 400 * Math.max(area - 500, 0);
  const skipEcology = !expert && region === 'mo' && omitEcology;
  const survey = expert ? 650000 : skipEcology ? 200000 : 330000;
  const project = round(base * typeRate * regionalRate);
  const surveys = round(survey * regionalRate);
  const expertise = expert ? 450000 : 0;
  const inspection = reconstruction ? (area > 1500 ? 350000 : 150000) : 0;
  const sanitary = zone ? 1200000 : 0;
  const security = fso ? 250000 : 0;
  const permit = project + surveys + expertise + inspection + sanitary + security;
  const commissioning = round((expert ? 1350000 : 450000) * regionalRate);
  return {
    expert, reasons, project, surveys, expertise, inspection, sanitary, security,
    permit, commissioning, total: permit + commissioning,
    months: (expert ? 6 : 5) + (reconstruction ? 1 : 0),
    ecologyOpen: !expert && region === 'mo' && !skipEcology,
    gasRateOpen: !expert && !reconstruction && type === 'gas'
  };
}
