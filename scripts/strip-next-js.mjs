// Postbuild: сайт полностью статический (нет клиентских React-компонентов,
// навигация обычными <a>, весь интерактив в /js/main.js). React-рантайм Next.js
// только гидрирует статику и не нужен — вырезаем его из HTML ради скорости.
// НЕ трогаем: шрифты (/_next/static/media), их CSS (/_next/static/css), /js/main.js,
// инлайн-скрипты Метрики и загрузчик Callibri.
import fs from 'fs';
import path from 'path';

const ROOT = 'out';
let files = 0, before = 0, after = 0;

// ЗАЩИТА: если в проекте появился клиентский React-компонент ('use client'),
// гидрация нужна — НЕ вырезаем JS (иначе интерактив молча сломается).
function hasClientComponents(dir) {
  if (!fs.existsSync(dir)) return false;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (hasClientComponents(p)) return true; }
    else if (/\.(jsx?|tsx?)$/.test(e.name) && /['"]use client['"]/.test(fs.readFileSync(p, 'utf8'))) return true;
  }
  return false;
}
if (['app', 'components', 'lib'].some(hasClientComponents)) {
  console.log('strip-next-js: обнаружены клиентские компоненты — JS НЕ вырезаю (гидрация нужна).');
  process.exit(0);
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) strip(p);
  }
}

function strip(file) {
  let h = fs.readFileSync(file, 'utf8');
  const b = h.length;
  // 1) внешние <script src="/_next/static/chunks/....js">
  h = h.replace(/<script\b[^>]*\bsrc="\/_next\/static\/chunks\/[^"]*"[^>]*><\/script>/g, '');
  // 2) preload-и этих чанков (любой порядок атрибутов)
  h = h.replace(/<link\b[^>]*\/_next\/static\/chunks\/[^>]*>/g, (m) => (/rel="preload"/.test(m) ? '' : m));
  // 3) инлайн-бутстрап гидрации (self.__next_f...)
  h = h.replace(/<script>\s*(?:\(self\.__next_f=self\.__next_f\|\|\[\]\)|self\.__next_f)[\s\S]*?<\/script>/g, '');
  fs.writeFileSync(file, h);
  files++; before += b; after += h.length;
}

walk(ROOT);
console.log(`strip-next-js: обработано ${files} html, ${(before - after) / 1024 | 0} КБ HTML убрано (плюс не грузятся сами JS-чанки)`);

// Clean-param для Яндекса: метки рекламы не меняют содержимое страницы,
// но в отчётах и в индексе плодят копии одного адреса. Генератор robots
// в Next такую директиву не умеет, поэтому дописываем её сами.
const robots = ROOT + '/robots.txt';
if (fs.existsSync(robots)) {
  let r = fs.readFileSync(robots, 'utf8');
  if (!r.includes('Clean-param:')) {
    const params = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
                    'yclid', 'ysclid', 'gclid', 'fbclid', '_openstat', 'from', 'etext',
                    'erid', 'roistat'].join('&');
    const line = 'Clean-param: ' + params + '\n';
    r = r.includes('Host:') ? r.replace('Host:', line + '\nHost:') : r + '\n' + line;
    fs.writeFileSync(robots, r);
    console.log('robots.txt: добавлена склейка рекламных меток (Clean-param)');
  }
}

// Ставки калькулятора кладём рядом с ботом: он считает по тем же цифрам,
// что и страница на сайте, и источник у них один — content/calc-budget.json.
const ratesSrc = 'content/calc-budget.json';
const ratesDst = ROOT + '/bot/calc-rates.json';
if (fs.existsSync(ratesSrc)) {
  fs.mkdirSync(ROOT + '/bot', { recursive: true });
  fs.copyFileSync(ratesSrc, ratesDst);
  console.log('ставки калькулятора скопированы боту: ' + ratesDst);
}

/* Каналы посева — в сборку, чтобы админка знала, сколько за них заплачено.
   Сам seeding.json туда класть незачем: там тексты постов и креативы,
   а нужны только деньги и коды. */
const seedSrc = 'content/max/seeding.json';
const seedDst = ROOT + '/bot/seed-channels.json';
if (fs.existsSync(seedSrc)) {
  const src = JSON.parse(fs.readFileSync(seedSrc, 'utf8'));
  const out = (src.channels || []).map((c) => ({
    code: c.code, name: c.name, theme: c.theme, url: c.url,
    price: c.price, reach: c.reach, subs: c.subs,
    wave: c.wave || null, bought: c.bought || '', verdict: c.verdict || '',
  }));
  fs.mkdirSync(ROOT + '/bot', { recursive: true });
  fs.writeFileSync(seedDst, JSON.stringify(out, null, 1));
  console.log('каналы посева скопированы админке: ' + out.length + ' шт.');
}
