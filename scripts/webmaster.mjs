#!/usr/bin/env node
/**
 * Выгрузка данных из Яндекс.Вебмастера в понятный отчёт.
 *
 * Скрипт ходит в API Вебмастера (v4), забирает состояние сайта — индексацию,
 * страницы в поиске, поисковые запросы, проблемы, карты сайта — и складывает
 * два файла в reports/webmaster/:
 *   <дата>.json  — сырые данные, снимок на день выгрузки;
 *   <дата>.html  — отчёт для чтения: открывается в браузере, печатается в PDF.
 *
 * Каждый следующий запуск сравнивает цифры с прошлым снимком и показывает
 * динамику — поэтому снимки стоит хранить.
 *
 * ТОКЕН. Нужен OAuth-токен Яндекса с правом «Вебмастер: получение информации
 * о сайтах» (webmaster:hostinfo). Как получить — docs/webmaster.md.
 * Передаётся одним из способов (по порядку приоритета):
 *   node scripts/webmaster.mjs --token=AQAA...
 *   YANDEX_WEBMASTER_TOKEN=AQAA... node scripts/webmaster.mjs
 *   файл .webmaster-token в корне репозитория (он в .gitignore)
 *
 * Использование:
 *   node scripts/webmaster.mjs                 # выгрузка и отчёт
 *   node scripts/webmaster.mjs --days=90       # период для истории (по умолчанию 30)
 *   node scripts/webmaster.mjs --host=site.ru  # если в аккаунте несколько сайтов
 *   node scripts/webmaster.mjs --json          # только данные, без HTML
 *
 * Из рабочего окружения Claude запустить нельзя: прокси не пускает к
 * api.webmaster.yandex.net. Запускать у себя или на хостинге.
 */

import fs from 'fs';
import path from 'path';

const DOMAIN = 'проектирование-под-ключ.рф';
const API = process.env.WEBMASTER_API || 'https://api.webmaster.yandex.net/v4';
const OUT_DIR = path.join(process.cwd(), 'reports', 'webmaster');

const args = process.argv.slice(2);
const opt = (name, def) => {
  const a = args.find((x) => x.startsWith('--' + name + '='));
  return a ? a.slice(name.length + 3) : def;
};
const DAYS = Math.max(7, Math.min(365, parseInt(opt('days', '30'), 10) || 30));
const WANT_HOST = opt('host', DOMAIN);
const JSON_ONLY = args.includes('--json');

/* ---------- токен ---------- */
function token() {
  const fromArg = opt('token', '');
  if (fromArg) return fromArg;
  if (process.env.YANDEX_WEBMASTER_TOKEN) return process.env.YANDEX_WEBMASTER_TOKEN.trim();
  const f = path.join(process.cwd(), '.webmaster-token');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  console.error('Нет токена. Передайте --token=..., переменную YANDEX_WEBMASTER_TOKEN\n' +
    'или положите его в файл .webmaster-token. Как получить — docs/webmaster.md');
  process.exit(1);
}
const TOKEN = token();

/* ---------- запросы ---------- */
async function api(url) {
  const full = url.startsWith('http') ? url : API + url;
  const res = await fetch(full, { headers: { Authorization: 'OAuth ' + TOKEN, Accept: 'application/json' } });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch (e) { body = text; }
  if (!res.ok) {
    const msg = body && body.error_message ? body.error_message : (typeof body === 'string' ? body.slice(0, 200) : res.statusText);
    throw new Error('HTTP ' + res.status + ' · ' + msg);
  }
  return body;
}

/** Блок отчёта: ошибка одного запроса не рушит остальные. */
async function block(title, url) {
  try {
    const data = await api(url);
    console.log('  ✔ ' + title);
    return { ok: true, data };
  } catch (e) {
    console.log('  ✖ ' + title + ' — ' + e.message);
    return { ok: false, error: e.message };
  }
}

const day = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const from = new Date(today.getTime() - DAYS * 86400000);
const RANGE = 'date_from=' + day(from) + '&date_to=' + day(today);

/* ---------- выгрузка ---------- */
console.log('Вебмастер: выгрузка за ' + DAYS + ' дней (' + day(from) + ' — ' + day(today) + ')');

const me = await api('/user/');
const userId = me.user_id;
console.log('Аккаунт: ' + userId);

const hosts = await api('/user/' + userId + '/hosts/');
const list = hosts.hosts || hosts;
const host = list.find((h) =>
  (h.unicode_host_url || '').includes(WANT_HOST) || (h.ascii_host_url || '').includes(WANT_HOST)) || list[0];
if (!host) { console.error('В аккаунте нет подтверждённых сайтов.'); process.exit(1); }
const hostId = host.host_id;
console.log('Сайт: ' + (host.unicode_host_url || host.ascii_host_url) + '\n');

const H = '/user/' + userId + '/hosts/' + hostId;
const QI = 'query_indicator=TOTAL_SHOWS&query_indicator=TOTAL_CLICKS&query_indicator=AVG_SHOW_POSITION';

const data = {
  meta: {
    collected: new Date().toISOString(),
    days: DAYS,
    date_from: day(from),
    date_to: day(today),
    host: host.unicode_host_url || host.ascii_host_url,
    host_id: hostId,
  },
  host,
  summary:      await block('сводка (ИКС, страницы, проблемы)', H + '/summary/'),
  indexing:     await block('история индексации', H + '/indexing/history/?' + RANGE + '&indexing_indicator=SEARCHABLE&indexing_indicator=DOWNLOADED&indexing_indicator=EXCLUDED'),
  inSearch:     await block('страницы в поиске', H + '/search-urls/in-search/history/?' + RANGE),
  inSearchNew:  await block('свежие изменения в поиске', H + '/search-urls/in-search/samples/?limit=20'),
  queriesTop:   await block('популярные запросы', H + '/search-queries/popular/?' + RANGE + '&order_by=TOTAL_SHOWS&' + QI + '&limit=30'),
  queriesTotal: await block('показы и клики по дням', H + '/search-queries/all/history/?' + RANGE + '&' + QI),
  diagnostics:  await block('диагностика сайта', H + '/diagnostics/'),
  sitemaps:     await block('карты сайта', H + '/sitemaps/'),
  links:        await block('внешние ссылки', H + '/links/external/history/?indicator=LINKS_TOTAL_COUNT'),
  quota:        await block('квота на переобход', H + '/recrawl/quota/'),
};

/* ---------- сохранение и сравнение ---------- */
fs.mkdirSync(OUT_DIR, { recursive: true });
const stamp = day(today);
const jsonPath = path.join(OUT_DIR, stamp + '.json');

const prevFile = fs.readdirSync(OUT_DIR)
  .filter((f) => f.endsWith('.json') && f !== stamp + '.json')
  .sort()
  .pop();
const prev = prevFile ? JSON.parse(fs.readFileSync(path.join(OUT_DIR, prevFile), 'utf8')) : null;

fs.writeFileSync(jsonPath, JSON.stringify(data, null, 1), 'utf8');
console.log('\nДанные: ' + path.relative(process.cwd(), jsonPath));

if (JSON_ONLY) process.exit(0);

/* ---------- отчёт ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('ru-RU'));

function delta(now, was) {
  if (now == null || was == null || isNaN(now) || isNaN(was)) return '';
  const d = now - was;
  if (!d) return '<span class="d d--0">без изменений</span>';
  const sign = d > 0 ? '+' : '−';
  return '<span class="d d--' + (d > 0 ? 'up' : 'down') + '">' + sign + num(Math.abs(d)) + '</span>';
}

const S = data.summary.ok ? data.summary.data : {};
const P = prev && prev.summary && prev.summary.ok ? prev.summary.data : {};

function card(label, value, was, note) {
  return '<div class="card"><div class="card__l">' + esc(label) + '</div>' +
    '<div class="card__v">' + (value == null ? '—' : num(value)) + '</div>' +
    '<div class="card__d">' + delta(value, was) + (note ? '<span class="card__n">' + esc(note) + '</span>' : '') + '</div></div>';
}

/* проблемы сайта */
const problems = S.site_problems || {};
const PROB_RU = { FATAL: 'фатальные', CRITICAL: 'критичные', POSSIBLE_PROBLEM: 'возможные', RECOMMENDATION: 'рекомендации' };
const probRows = Object.keys(PROB_RU)
  .map((k) => '<tr><td>' + PROB_RU[k] + '</td><td class="r">' + num(problems[k] || 0) + '</td></tr>').join('');

/* диагностика */
let diagRows = '<tr><td colspan="3" class="muted">данные не пришли</td></tr>';
if (data.diagnostics.ok) {
  const items = data.diagnostics.data.problems || [];
  diagRows = items.length
    ? items.map((p) => '<tr><td>' + esc(p.severity || '') + '</td><td>' + esc(p.problem_type || '') +
        '</td><td>' + esc(p.state || '') + '</td></tr>').join('')
    : '<tr><td colspan="3" class="muted">проблем не найдено</td></tr>';
}

/* запросы */
let qRows = '<tr><td colspan="5" class="muted">данные не пришли — вероятно, статистики за период ещё нет</td></tr>';
if (data.queriesTop.ok) {
  const qs = data.queriesTop.data.queries || [];
  qRows = qs.length ? qs.map((q) => {
    const i = q.indicators || {};
    const ctr = i.TOTAL_SHOWS ? (100 * (i.TOTAL_CLICKS || 0) / i.TOTAL_SHOWS).toFixed(1) + '%' : '—';
    return '<tr><td>' + esc(q.query_text || '') + '</td><td class="r">' + num(i.TOTAL_SHOWS) +
      '</td><td class="r">' + num(i.TOTAL_CLICKS) + '</td><td class="r">' + ctr +
      '</td><td class="r">' + (i.AVG_SHOW_POSITION ? Number(i.AVG_SHOW_POSITION).toFixed(1) : '—') + '</td></tr>';
  }).join('') : '<tr><td colspan="5" class="muted">запросов за период нет</td></tr>';
}

/* карты сайта */
let smRows = '<tr><td colspan="3" class="muted">данные не пришли</td></tr>';
if (data.sitemaps.ok) {
  const sm = data.sitemaps.data.sitemaps || [];
  smRows = sm.length ? sm.map((s) => '<tr><td>' + esc(s.sitemap_url || '') + '</td><td class="r">' +
    num(s.urls_count) + '</td><td>' + esc((s.last_access_date || '').slice(0, 10)) + '</td></tr>').join('')
    : '<tr><td colspan="3" class="muted">карт сайта нет</td></tr>';
}

/* график страниц в поиске */
function spark(points) {
  if (!points || points.length < 2) return '';
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals), max = Math.max(...vals), w = 640, h = 120;
  const step = w / (points.length - 1);
  const y = (v) => h - 6 - (max === min ? h / 2 : ((v - min) / (max - min)) * (h - 16));
  const d = points.map((p, i) => (i ? 'L' : 'M') + (i * step).toFixed(1) + ' ' + y(p.value).toFixed(1)).join(' ');
  return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="Динамика страниц в поиске">' +
    '<path d="' + d + ' L ' + w + ' ' + h + ' L 0 ' + h + ' Z" fill="rgba(43,54,255,.10)"/>' +
    '<path d="' + d + '" fill="none" stroke="#2b36ff" stroke-width="2.5" stroke-linejoin="round"/></svg>' +
    '<div class="spark__ax"><span>' + esc(points[0].date.slice(0, 10)) + ' · ' + num(min) + '</span>' +
    '<span>' + esc(points[points.length - 1].date.slice(0, 10)) + ' · ' + num(max) + '</span></div>';
}
const inSearchPoints = data.inSearch.ok ? (data.inSearch.data.history || []) : [];

/* невыгруженные блоки */
const failed = Object.keys(data).filter((k) => data[k] && data[k].ok === false)
  .map((k) => '<li>' + esc(k) + ' — ' + esc(data[k].error) + '</li>').join('');

const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Вебмастер — ${esc(data.meta.host)} — ${esc(stamp)}</title>
<style>
  :root { --ink:#0a0b12; --indigo:#2b36ff; --orange:#ff5a1f; --line:#e3e6ef; --mist:#f4f5f9; --muted:#5c6374; }
  * { box-sizing: border-box; }
  body { margin:0; padding:32px 20px 60px; background:var(--mist); color:#15171f;
    font:400 15px/1.55 -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; }
  .wrap { max-width:900px; margin:0 auto; }
  h1 { font-size:26px; margin:0 0 6px; letter-spacing:-.02em; }
  .sub { color:var(--muted); font-size:14px; margin-bottom:26px; }
  section { background:#fff; border:1px solid var(--line); border-radius:16px; padding:22px 24px; margin-bottom:18px; }
  h2 { font-size:17px; margin:0 0 14px; }
  .cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:12px; }
  .card { background:var(--mist); border-radius:12px; padding:14px 16px; }
  .card__l { font-size:12.5px; color:var(--muted); }
  .card__v { font-size:26px; font-weight:700; letter-spacing:-.02em; margin:4px 0 2px; }
  .card__d { font-size:12px; }
  .card__n { color:var(--muted); margin-left:6px; }
  .d--up { color:#0a8f4c; } .d--down { color:#c02626; } .d--0 { color:var(--muted); }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); }
  th { font-size:12px; text-transform:uppercase; letter-spacing:.04em; color:var(--muted); font-weight:600; }
  td.r, th.r { text-align:right; }
  .muted { color:var(--muted); }
  .spark { width:100%; height:120px; display:block; }
  .spark__ax { display:flex; justify-content:space-between; font-size:12px; color:var(--muted); margin-top:6px; }
  .warn { background:#fff6f2; border-color:#ffd9c9; }
  footer { color:var(--muted); font-size:12.5px; text-align:center; margin-top:24px; }
  @media print { body { background:#fff; padding:0; } section { break-inside:avoid; box-shadow:none; } }
</style></head><body><div class="wrap">
<h1>Яндекс.Вебмастер — ${esc(data.meta.host)}</h1>
<div class="sub">Выгрузка ${esc(stamp)} · период ${esc(data.meta.date_from)} — ${esc(data.meta.date_to)}${prevFile ? ' · сравнение со снимком ' + esc(prevFile.replace('.json', '')) : ' · первый снимок, сравнивать пока не с чем'}</div>

<section><h2>Главное</h2><div class="cards">
${card('ИКС', S.sqi, P.sqi)}
${card('Страниц в поиске', S.searchable_pages_count, P.searchable_pages_count)}
${card('Исключено из поиска', S.excluded_pages_count, P.excluded_pages_count)}
${card('Загружено роботом', S.downloaded_pages_count, P.downloaded_pages_count)}
</div></section>

<section><h2>Страницы в поиске за период</h2>
${inSearchPoints.length ? spark(inSearchPoints) : '<p class="muted">История не пришла.</p>'}
</section>

<section><h2>Проблемы сайта</h2>
<table><thead><tr><th>Уровень</th><th class="r">Количество</th></tr></thead><tbody>${probRows}</tbody></table>
</section>

<section><h2>Диагностика</h2>
<table><thead><tr><th>Важность</th><th>Тип</th><th>Состояние</th></tr></thead><tbody>${diagRows}</tbody></table>
</section>

<section><h2>Поисковые запросы (топ по показам)</h2>
<table><thead><tr><th>Запрос</th><th class="r">Показы</th><th class="r">Клики</th><th class="r">CTR</th><th class="r">Ср. позиция</th></tr></thead>
<tbody>${qRows}</tbody></table>
</section>

<section><h2>Карты сайта</h2>
<table><thead><tr><th>Адрес</th><th class="r">URL</th><th>Последний обход</th></tr></thead><tbody>${smRows}</tbody></table>
</section>

${failed ? '<section class="warn"><h2>Что не выгрузилось</h2><ul>' + failed + '</ul><p class="muted">Обычно это значит, что у токена нет нужного права либо данных за период ещё нет.</p></section>' : ''}

<footer>Собрано скриптом scripts/webmaster.mjs · сырые данные: reports/webmaster/${esc(stamp)}.json</footer>
</div></body></html>`;

const htmlPath = path.join(OUT_DIR, stamp + '.html');
fs.writeFileSync(htmlPath, html, 'utf8');
console.log('Отчёт:  ' + path.relative(process.cwd(), htmlPath));
console.log('\nОткройте отчёт в браузере; печать в PDF — Ctrl+P.');
