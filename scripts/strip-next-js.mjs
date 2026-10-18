// Postbuild: сайт полностью статический (нет клиентских React-компонентов,
// навигация обычными <a>, весь интерактив в /js/main.js). React-рантайм Next.js
// только гидрирует статику и не нужен — вырезаем его из HTML ради скорости.
// НЕ трогаем: шрифты (/_next/static/media), их CSS (/_next/static/css), /js/main.js,
// инлайн-скрипты Метрики и загрузчик Callibri.
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';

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

/* Каталог сайта для бота-консультанта: услуги, кейсы, статьи и гео-страницы
   одним файлом. Бот не умеет ходить по сайту, а отвечать «посмотрите на
   сайте» — это не ответ. Собираем из готовой сборки: так в каталог попадает
   ровно то, что действительно опубликовано. */
{
  const catalog = { built: new Date().toISOString().slice(0, 10), services: [], cases: [], articles: [], geo: [] };
  const metaOf = (file) => {
    const html = fs.readFileSync(file, 'utf8');
    const t = /<title>([\s\S]*?)<\/title>/.exec(html);
    const d = /<meta name="description" content="([^"]*)"/.exec(html);
    const h = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    const clean = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ')
      .replace(/\s+/g, ' ').trim();
    return { title: clean(t && t[1]), desc: clean(d && d[1]), h1: clean(h && h[1]) };
  };
  const scan = (dir, into, extra) => {
    const base = ROOT + '/' + dir;
    if (!fs.existsSync(base)) return;
    for (const name of fs.readdirSync(base)) {
      const file = base + '/' + name + '/index.html';
      if (!fs.existsSync(file)) continue;
      const m = metaOf(file);
      if (!m.h1 && !m.title) continue;
      into.push({ slug: name, url: '/' + dir + '/' + name + '/', title: m.h1 || m.title,
                  desc: m.desc.slice(0, 260), ...(extra ? extra(name) : {}) });
    }
  };

  scan('uslugi', catalog.services);
  scan('articles', catalog.articles);

  const geoDir = ROOT + '/razreshenie-na-stroitelstvo';
  if (fs.existsSync(geoDir)) {
    for (const name of fs.readdirSync(geoDir)) {
      const file = geoDir + '/' + name + '/index.html';
      if (!fs.existsSync(file)) continue;
      const m = metaOf(file);
      (name.startsWith('v-') ? catalog.geo : catalog.services).push({
        slug: name, url: '/razreshenie-na-stroitelstvo/' + name + '/',
        title: m.h1 || m.title, desc: m.desc.slice(0, 260),
        kind: name.startsWith('v-') ? 'город' : 'тип объекта',
      });
    }
  }

  // Кейсы берём из исходников: там параметры объекта разложены по полям,
  // а в готовой странице их пришлось бы выковыривать из вёрстки.
  const casesDir = 'content/cases';
  if (fs.existsSync(casesDir)) {
    for (const name of fs.readdirSync(casesDir).filter((f) => f.endsWith('.md'))) {
      const { data } = matter(fs.readFileSync(casesDir + '/' + name, 'utf8'));
      catalog.cases.push({
        slug: name.replace(/\.md$/, ''), title: data.title || '', url: data.page || '/proekty/',
        tag: data.tag || '', lead: String(data.lead || '').slice(0, 260),
        specs: (data.specs || []).map((s) => s.label + ': ' + s.value).slice(0, 8),
      });
    }
  }

  fs.mkdirSync(ROOT + '/bot', { recursive: true });
  fs.writeFileSync(ROOT + '/bot/catalog.json', JSON.stringify(catalog, null, 1));
  console.log('каталог для бота: услуг ' + catalog.services.length
    + ', кейсов ' + catalog.cases.length + ', статей ' + catalog.articles.length
    + ', городов ' + catalog.geo.length);
}
