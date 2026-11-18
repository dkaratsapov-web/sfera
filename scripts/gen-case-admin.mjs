#!/usr/bin/env node
/**
 * Снимки админки для кейса — на подставных данных.
 *
 * Денежные показатели намеренно пустые: панель рисует «—» вместо суммы,
 * если значение не задано. Так в кейс попадает устройство системы, а не
 * бюджеты заказчика. Остальные цифры — условные и ни на что не похожи.
 *
 * Запуск: node scripts/gen-case-admin.mjs  (после npm run build)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pw from '/opt/node22/lib/node_modules/playwright/index.js';

const { chromium } = pw;

import { globSync } from 'node:fs';

/** Путь к Chromium: версия каталога в окружении меняется, путь — нет. */
function chromePath() {
  if (process.env.SFERA_CHROME) return process.env.SFERA_CHROME;
  const pats = [
    '/opt/pw-browsers/chromium-*/chrome-linux*/chrome',
    '/opt/pw-browsers/chromium/chrome-linux*/chrome',
  ];
  for (const p of pats) {
    const found = globSync(p).sort();
    if (found.length) return found[found.length - 1];
  }
  return '/usr/bin/google-chrome';
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'build', 'case');
const PORT = 8411;

const day = (i) => '2026-09-' + String(10 + i).padStart(2, '0');
const days = Array.from({ length: 14 }, (_, i) => ({
  date: day(i), impressions: 900 + i * 55, clicks: 18 + (i % 5) * 4,
  cost: null, visits: 40 + i * 3, leads: i % 4 === 0 ? 2 : 1,
  shows: 300 + i * 12, search_clicks: 9 + (i % 6),
}));

// Денег нет ни в одной строке: null панель показывает как «—».
const campaigns = [
  ['Поиск · проектирование складов', 2140, 96, 71, 7],
  ['Поиск · разрешение на строительство', 1680, 74, 64, 5],
  ['Поиск · магазины и торговые объекты', 1210, 51, 58, 3],
  ['Сети · проектирование', 4300, 118, 41, 2],
  ['Поиск · производство', 760, 29, 49, 1],
].map(([campaign, impressions, clicks, bounce, leads]) => ({
  campaign, impressions, clicks, bounce, leads,
  ctr: Math.round((clicks / impressions) * 1000) / 10, cost: null, cpc: null, cpl: null,
}));

const phrases = [
  ['проектирование склада под ключ', 310, 24],
  ['разрешение на строительство склада', 265, 19],
  ['проект производственного здания', 198, 14],
  ['гпзу получить', 170, 11],
  ['проектирование магазина', 142, 9],
  ['технические условия на сети', 120, 7],
].map(([phrase, impressions, clicks]) => ({
  phrase, impressions, clicks, ctr: Math.round((clicks / impressions) * 1000) / 10,
  cost: null, cpc: null,
}));

/* Предыдущий период: та же форма, числа поменьше — чтобы стрелки
   сравнения на плитках были видны, а денег по-прежнему не было. */
const prevBlock = () => ({
  from: '2026-08-27', to: '2026-09-09',
  total: {
    cost: null, cpc: null, cpl: null, cpl_ads: null,
    impressions: 12850, clicks: 268, ctr: 2.1,
    visits: 611, visits_ads: 243, visits_search: 302, users: 528,
    leads: 14, leads_ads: 8, leads_other: 6, bounce: 41, cr: 2.3,
    shows: 4380, search_clicks: 121, pos: 8.1, calls: 3,
  },
  days: days.map((d) => ({ ...d, clicks: Math.round(d.clicks * 0.8), visits: Math.round(d.visits * 0.85) })),
  campaigns: campaigns.map((c) => ({ ...c, clicks: Math.round(c.clicks * 0.8), leads: Math.max(0, c.leads - 1) })),
  groups: [], phrases: phrases.map((p) => ({ ...p, clicks: Math.round(p.clicks * 0.8) })),
  sources: [], pages: [], forms: [], lead_pages: [], leads: [],
  channels: {
    ads: { visits: 243, leads: 8 }, search: { visits: 302, leads: 4 },
    direct: { visits: 41, leads: 1 }, other: { visits: 25, leads: 1 },
    internal: { visits: 0, leads: 0 }, unknown: { visits: 0, leads: 0 },
  },
});

const payload = (action) => {
  if (action === 'status') return { ok: true, user: 'почта@компании', ai: true, direct: true };
  if (action === 'agent') return {
    ok: true, brief: { b1: { pick: ['да'], text: '' } },
    rules: [
      { text: 'Владелец согласился: снизить ставку по фразе без заявок. Причина: тратит зря', from: 'решение' },
      { text: 'Кампанию по бренду не трогать ни при каких цифрах', from: 'вручную' },
    ],
    questions: [], next: null, progress: { done: 21, total: 35 },
    plan: { made: '2026-09-23T10:20:00Z', decisions: [], text: [
      'ДЕЙСТВИЕ: снизить ставку на поиске по фразе «склад купить» — она съедает бюджет без заявок.',
      'ЦИФРА: 96 кликов за две недели, ни одной заявки.',
      'ПРИНЦИП: «не плачу за запросы, где человек хочет купить готовое, а не проектировать».',
      'РИСК: при более низкой ставке фраза может выпасть из показов.',
      'КОМАНДА: bid_set кампания="Поиск · проектирование складов" фраза="склад купить" ставка=28',
      '',
      'ДЕЙСТВИЕ: добавить минус-слова в кампанию по складам.',
      'ЦИФРА: 14 % кликов пришло по фразам со словами «бесплатно» и «своими руками».',
      'ПРИНЦИП: «самодельщики — не наши клиенты».',
      'РИСК: «бесплатно» встречается и в «бесплатная консультация».',
      'КОМАНДА: negative_add кампания="Поиск · проектирование складов" слова="бесплатно; своими руками"',
    ].join('\n') }, task: null,
  };
  if (action === 'agent_log') return {
    ok: true, summary: { 'ждёт правки': 1, 'сделано': 2, 'отклонено': 1 },
    log: [
      { id: 'a1', at: '2026-09-23T09:40:00Z', act: 'Снизить ставку по фразе «склад купить»',
        accept: true, status: 'сделано', done_at: '2026-09-23T09:41:00Z', by: 'агент',
        numbers: '96 кликов, ноль заявок', note: 'ставка на поиске по фразе — снижена',
        cmd: 'bid_set кампания="Поиск · проектирование складов" фраза="склад купить"',
        undo: { op: 'bid_set', args: {} } },
      { id: 'a2', at: '2026-09-23T09:10:00Z', act: 'Добавить минус-слова в кампанию по складам',
        accept: true, status: 'ждёт правки', done_at: '',
        cmd: 'negative_add кампания="Поиск · проектирование складов" слова="бесплатно; своими руками"' },
      { id: 'a3', at: '2026-09-22T16:05:00Z', act: 'Остановить кампанию в сетях',
        accept: false, why: 'сети дают узнаваемость, считаем их отдельно', status: 'отклонено',
        done_at: '2026-09-22T16:05:00Z' },
    ],
  };
  if (action === 'seeding') return {
    ok: true,
    total: { price: null, people: 118, took: 74, leads: 9 },
    rows: [
      { code: 'kanal-a', name: 'Канал о бизнесе', wave: 1, price: null, reach: 3100,
        people: 71, clicks: 83, took: 46, leads: 6, cpp: null, cps: null, cpl: null,
        reached: 65, last: '2026-09-23T12:00:00Z' },
      { code: 'kanal-b', name: 'Канал для предпринимателей', wave: 1, price: null, reach: 1300,
        people: 47, clicks: 52, took: 28, leads: 3, cpp: null, cps: null, cpl: null,
        reached: 60, last: '2026-09-23T11:30:00Z' },
    ],
  };
  if (action === 'range') return {
    ok: true,
    // Срезы лежат внутри периода, а не рядом с ним: панель читает их как
    // range.total, range.campaigns и так далее.
    range: {
    from: '2026-09-10', to: '2026-09-23',
    total: {
      cost: null, cpc: null, cpl: null, cpl_ads: null,
      impressions: 14230, clicks: 326, ctr: 2.3,
      visits: 712, visits_ads: 298, visits_search: 341, users: 604,
      leads: 19, leads_ads: 11, leads_other: 8, bounce: 38, cr: 2.7,
      shows: 5120, search_clicks: 148, pos: 7.4, calls: 4,
    },
    days,
    campaigns, groups: [], phrases,
    sources: [
      { source: 'Поиск Яндекса', visits: 341, bounce: 31 },
      { source: 'Реклама', visits: 298, bounce: 44 },
      { source: 'Прямые заходы', visits: 48, bounce: 29 },
      { source: 'Мессенджеры', visits: 25, bounce: 36 },
    ],
    pages: [
      { page: '/proektirovanie/sklada/', views: 184, leads: 5 },
      { page: '/razreshenie-na-stroitelstvo/sklada/', views: 141, leads: 4 },
      { page: '/uslugi/gpzu/', views: 96, leads: 2 },
      { page: '/kalkulyator-byudzheta/', views: 88, leads: 3 },
    ],
    forms: [
      { form: 'Заявка на расчёт проекта', leads: 7 },
      { form: 'Квиз', leads: 5 },
      { form: 'Калькулятор бюджета', leads: 3 },
      { form: 'Чат-ассистент', leads: 4 },
    ],
    lead_pages: [
      { page: '/proektirovanie/sklada/', leads: 5 },
      { page: '/razreshenie-na-stroitelstvo/sklada/', leads: 4 },
    ],
    leads: [
      { date: '2026-09-23', form: 'Заявка на расчёт проекта', page: '/proektirovanie/sklada/',
        utm_source: 'yandex', utm_campaign: 'poisk-sklady', phone: '+7 ••• ••• ••••' },
      { date: '2026-09-22', form: 'Квиз', page: '/razreshenie-na-stroitelstvo/sklada/',
        utm_source: '', utm_campaign: '', phone: '+7 ••• ••• ••••' },
      { date: '2026-09-22', form: 'Калькулятор бюджета', page: '/kalkulyator-byudzheta/',
        utm_source: 'max', utm_campaign: 'kanal-a', phone: '+7 ••• ••• ••••' },
    ],
    channels: {
      ads: { visits: 298, leads: 11 }, search: { visits: 341, leads: 5 },
      direct: { visits: 48, leads: 2 }, other: { visits: 25, leads: 1 },
      internal: { visits: 0, leads: 0 }, unknown: { visits: 0, leads: 0 },
    },
    },
    prev: prevBlock(),
    available: { from: '2026-01-01', to: '2026-09-23', days: 266 },
    collected: '2026-09-23T14:01:00Z',
    errors: [],
    seo: {
      period: { from: '2026-09-10', to: '2026-09-23' },
      problems: [],
      queries: [
        { query: 'проектирование склада', shows: 980, clicks: 41, pos: 4.2, ctr: 4.2 },
        { query: 'разрешение на строительство склада', shows: 760, clicks: 29, pos: 5.1, ctr: 3.8 },
        { query: 'гпзу что это', shows: 540, clicks: 22, pos: 6.8, ctr: 4.1 },
        { query: 'проект производственного здания', shows: 430, clicks: 14, pos: 8.3, ctr: 3.3 },
      ],
      pages: [
        { page: '/proektirovanie/sklada/', shows: 1210, clicks: 48, pos: 4.6 },
        { page: '/articles/gpzu-prostymi-slovami/', shows: 870, clicks: 31, pos: 6.1 },
      ],
    },
    match: {
      campaigns: campaigns.map((c) => ({
        name: c.campaign, cost: null, clicks: c.clicks,
        visits: Math.round(c.clicks * 0.9), reach: 90, bounce: c.bounce, leads: c.leads, cpl: null,
      })),
      phrases: phrases.map((p) => ({
        name: p.phrase, cost: null, clicks: p.clicks,
        visits: Math.round(p.clicks * 0.88), reach: 88, bounce: 42, depth: 2.1,
      })),
    },
    platforms: [
      { name: 'Поиск', visits: 198, bounce: 33, depth: 2.8, duration: 142 },
      { name: 'Рекламная сеть', visits: 100, bounce: 61, depth: 1.4, duration: 48 },
    ],
    goals: {
      total: 19,
      goals: [{ name: 'Заявка' }, { name: 'Звонок' }],
      by_campaign: campaigns.slice(0, 3).map((c) => ({
        campaign: c.campaign, goals: { 'Заявка': c.leads, 'Звонок': 1 }, total: c.leads + 1,
      })),
    },
    placements: [
      { placement: 'сайт-площадка-1.ru', impressions: 1800, clicks: 22, ctr: 1.2, cost: null, cpc: null },
      { placement: 'сайт-площадка-2.ru', impressions: 1240, clicks: 9, ctr: 0.7, cost: null, cpc: null },
      { placement: 'приложение-партнёр', impressions: 980, clicks: 4, ctr: 0.4, cost: null, cpc: null },
    ],
  };
  return { ok: true };
};

const FRAME = (uri, caption) => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
body{font:400 15px/1.5 -apple-system,'Segoe UI',Roboto,Arial,sans-serif}
.stage{padding:40px;display:flex;justify-content:center;
  background:radial-gradient(1200px 500px at 50% -10%,#ffe9df 0%,#eef0f6 60%)}
.mac{width:1180px}
.win{border-radius:14px;overflow:hidden;background:#fff;
  box-shadow:0 40px 90px -40px rgba(17,22,58,.55),0 2px 6px rgba(17,22,58,.08)}
.bar{height:38px;background:#e8eaf0;border-bottom:1px solid #d9dce6;display:flex;align-items:center;padding:0 14px;gap:8px}
.bar i{width:12px;height:12px;border-radius:50%;display:block}
.r{background:#ff5f57}.y{background:#febc2e}.g{background:#28c840}
.url{flex:1;margin:0 10px;background:#fff;border-radius:7px;height:24px;display:flex;align-items:center;
  justify-content:center;font-size:12.5px;color:#6b7280;border:1px solid #dfe2ec}
.win img{width:100%;display:block}
.foot{width:1180px;margin:14px auto 0;text-align:center;font-size:14px;color:#5c6374}
</style></head><body><div class="stage"><div class="mac"><div class="win">
<div class="bar"><i class="r"></i><i class="y"></i><i class="g"></i>
<span class="url">проектирование-под-ключ.рф/admin/analytics/</span></div>
<img src="${uri}" alt=""></div><p class="foot">${caption}</p></div></div></body></html>`;

const TABS = [
  ['overview', 'admin-obzor', 'Обзор: что изменилось за период'],
  ['direct', 'admin-direct', 'Реклама: кампании, фразы и площадки'],
  ['seo', 'admin-seo', 'Поиск: запросы, страницы и позиции'],
  ['leads', 'admin-zayavki', 'Заявки: формы, страницы и источники'],
  ['match', 'admin-styk', 'Стык: расход против поведения'],
  ['seeding', 'admin-posevy', 'Посевы: отдача каждого канала'],
  ['agent', 'admin-agent', 'Агент: предложения и журнал правок'],
];

const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: join(ROOT, 'out'), stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
mkdirSync(OUT, { recursive: true });
const raw = join(OUT, '_raw');
mkdirSync(raw, { recursive: true });

const br = await chromium.launch({ executablePath: chromePath() });
try {
  for (const [tab, name, caption] of TABS) {
    const page = await br.newPage({ viewport: { width: 1440, height: 1250 }, deviceScaleFactor: 2 });
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
    await page.route('**/admin/auth.php*', (r) => r.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, user: 'почта@компании' }),
    }));
    await page.route('**/analytics.php', (r) => {
      let action = '';
      try { action = JSON.parse(r.request().postData() || '{}').action || ''; } catch (e) {}
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload(action)) });
    });
    await page.goto(`http://127.0.0.1:${PORT}/admin/analytics/page.html`, { waitUntil: 'networkidle' });
    await page.click(`button[data-tab="${tab}"]`);
    await page.waitForTimeout(1400);
    const broke = await page.evaluate(() => {
      const n = document.querySelector('#tab-' + document.querySelector('.tab.is-on').dataset.tab);
      return n && /не отрисовалась/.test(n.innerText) ? n.innerText.slice(0, 120) : '';
    });
    const shot = join(raw, name + '.png');
    await page.screenshot({ path: shot });
    await page.close();

    const fr = await br.newPage({ viewport: { width: 1280, height: 1400 }, deviceScaleFactor: 2 });
    const uri = 'data:image/png;base64,' + readFileSync(shot).toString('base64');
    await fr.setContent(FRAME(uri, caption), { waitUntil: 'load' });
    await fr.waitForTimeout(200);
    await fr.locator('.stage').screenshot({ path: join(OUT, name + '.png') });
    await fr.close();
    console.log('  снято ' + name + (broke ? '  ВКЛАДКА НЕ ОТРИСОВАЛАСЬ: ' + broke : '')
      + (errs.length ? '  ошибки: ' + errs.join(' | ') : ''));
  }
} finally {
  await br.close();
  srv.kill();
}
console.log('Готово: снимки админки в ' + OUT);
