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
                    'erid', 'roistat', 'ybaip', 'ctime', 'yprqee', 'back'].join('&');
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

/* Материалы внешних площадок для кабинета: Дзен и Инстаграм.

   Раздел «Каналы» разложен по трём направлениям, и двум из них нужны
   свои данные. Тексты Дзена лежат в репозитории (content/dzen), а что
   из них уже опубликовано — видно по календарю публикаций
   (content/plan). Сводим это в один файл, чтобы кабинет не ходил по
   файловой системе и не знал про устройство репозитория. */
{
  const SRC = path.join(path.dirname(ROOT), 'content');
  const out = { built: new Date().toISOString().slice(0, 10), dzen: [], vc: [], instagram: [] };

  const frontmatter = (text) => {
    const m = /^---\n([\s\S]*?)\n---/.exec(text);
    if (!m) return {};
    const o = {};
    for (const line of m[1].split('\n')) {
      const i = line.indexOf(':');
      if (i < 1) continue;
      o[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    }
    return o;
  };

  // Что уже вышло: календарь публикаций — единственный источник правды
  // по статусам, он же ведётся вручную по факту выкладки.
  const published = new Map();
  const planDir = path.join(SRC, 'plan');
  if (fs.existsSync(planDir)) {
    for (const f of fs.readdirSync(planDir)) {
      if (!f.startsWith('dzen-') || !f.endsWith('.md')) continue;
      const fm = frontmatter(fs.readFileSync(path.join(planDir, f), 'utf8'));
      published.set(f.replace(/^dzen-/, '').replace(/\.md$/, ''), {
        status: fm.status || '', date: fm.date || '', url: fm.url || '',
      });
    }
  }

  const publishedVc = new Map();
  if (fs.existsSync(planDir)) {
    for (const f of fs.readdirSync(planDir)) {
      if (!f.startsWith('vc-') || !f.endsWith('.md')) continue;
      const fm = frontmatter(fs.readFileSync(path.join(planDir, f), 'utf8'));
      publishedVc.set(f.replace(/^vc-/, '').replace(/\.md$/, ''), {
        status: fm.status || '', date: fm.date || '', url: fm.url || '',
      });
    }
  }

  const vcDir = path.join(SRC, 'vc');
  if (fs.existsSync(vcDir)) {
    for (const f of fs.readdirSync(vcDir).sort()) {
      if (!f.endsWith('.md')) continue;
      const text = fs.readFileSync(path.join(vcDir, f), 'utf8');
      const fm = frontmatter(text);
      const slug = fm.slug || f.replace(/\.md$/, '');
      const body = text.replace(/^---[\s\S]*?---\n/, '').trim();
      const rec = publishedVc.get(slug) || {};
      // Текст нужен кабинету так же, как у Дзена: в списке видно только
      // заголовок, а решают по тексту.
      fs.mkdirSync(ROOT + '/admin/vc-text', { recursive: true });
      fs.writeFileSync(ROOT + '/admin/vc-text/' + slug + '.md', body + '\n');
      out.vc.push({
        slug,
        file: 'content/vc/' + f,
        title: fm.title || slug,
        badge: fm.cover_badge || '',
        tags: fm.tags || '',
        chars: body.length,
        status: rec.status || 'Черновик',
        date: rec.date || '',
        url: rec.url || '',
      });
    }
  }

  const dzenDir = path.join(SRC, 'dzen');
  if (fs.existsSync(dzenDir)) {
    for (const f of fs.readdirSync(dzenDir).sort()) {
      if (!f.endsWith('.md')) continue;
      const text = fs.readFileSync(path.join(dzenDir, f), 'utf8');
      const fm = frontmatter(text);
      const slug = fm.slug || f.replace(/\.md$/, '');
      const body = text.replace(/^---[\s\S]*?---\n/, '').trim();
      const rec = published.get(slug) || {};
      out.dzen.push({
        slug,
        file: 'content/dzen/' + f,
        title: fm.title || slug,
        badge: fm.cover_badge || '',
        tags: fm.tags || '',
        chars: body.length,
        status: rec.status || 'Черновик',
        date: rec.date || '',
        url: rec.url || '',
        // Плановая дата выхода и ссылка на парную страницу сайта: по ним
        // кабинет строит план на месяц. У статей, которые вышли до того,
        // как план завёлся, поля нет — они остаются архивом.
        at: fm.at || '',
        target: fm.target || '',
        cover_idea: fm.cover_idea || '',
      });
      // Текст статьи кабинету нужен целиком: согласовывают не заголовок.
      // Складывать его в общий список нельзя — он весит в сотни раз
      // больше остального, поэтому каждый текст лежит своим файлом и
      // отдаётся по запросу (admin/platforms.php?text=...).
      fs.mkdirSync(ROOT + '/admin/dzen-text', { recursive: true });
      fs.writeFileSync(ROOT + '/admin/dzen-text/' + slug + '.md', body + '\n');
    }
  }

  // Инстаграм: варианты публикаций, подготовленные для ручной выкладки.
  // Своя структура — карусель со слайдами или одиночный пост.
  const instDir = path.join(SRC, 'instagram');
  if (fs.existsSync(instDir)) {
    for (const f of fs.readdirSync(instDir).sort()) {
      if (!f.endsWith('.md')) continue;
      const text = fs.readFileSync(path.join(instDir, f), 'utf8');
      const fm = frontmatter(text);
      const slug = fm.slug || f.replace(/\.md$/, '');
      const body = text.replace(/^---[\s\S]*?---\n/, '').trim();
      fs.mkdirSync(ROOT + '/admin/instagram-text', { recursive: true });
      fs.writeFileSync(ROOT + '/admin/instagram-text/' + slug + '.md', body + '\n');
      out.instagram.push({
        slug,
        file: 'content/instagram/' + f,
        title: fm.title || slug,
        kind: fm.type || 'post',
        slides: fm.slides || '',
        visual: fm.visual || '',
        chars: body.length,
        status: fm.status || 'Черновик',
      });
    }
  }

  fs.mkdirSync(ROOT + '/admin', { recursive: true });
  fs.writeFileSync(ROOT + '/admin/platforms.json', JSON.stringify(out, null, 1));
  const gotov = out.dzen.filter((d) => d.status && d.status !== 'Черновик').length;
  const vcGotov = out.vc.filter((d) => d.status && d.status !== 'Черновик').length;
  const planned = out.dzen.filter((d) => d.at).length;
  console.log('площадки для кабинета: дзен ' + out.dzen.length
    + ' (опубликовано ' + gotov + ', в плане по дням ' + planned + '), vc ' + out.vc.length
    + ' (опубликовано ' + vcGotov + '), инстаграм ' + out.instagram.length);
}
