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

// Ставки калькулятора кладём рядом с ботом: он считает по тем же цифрам,
// что и страница на сайте, и источник у них один — content/calc-budget.json.
const ratesSrc = 'content/calc-budget.json';
const ratesDst = ROOT + '/bot/calc-rates.json';
if (fs.existsSync(ratesSrc)) {
  fs.mkdirSync(ROOT + '/bot', { recursive: true });
  fs.copyFileSync(ratesSrc, ratesDst);
  console.log('ставки калькулятора скопированы боту: ' + ratesDst);
}
