#!/usr/bin/env node
/**
 * Генератор чистой SEO-презентации в PDF (8 слайдов 16:9) в фирменном стиле «Сфера»
 * («проектирование-под-ключ.рф»): только сайт, Яндекс.Вебмастер, поисковая органика,
 * выполненные работы и дорожная карта на 90 дней (без данных по Директу).
 *
 * Запуск: node scripts/gen-audit-presentation.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/pdf-studio';
const require = createRequire(`${STUDIO}/package.json`);
const { Resvg } = require('@resvg/resvg-js');
const PDFDocument = require('pdfkit');
const sharp = require('sharp');

const ROOT = '/home/agywork/projects/sfera';
const OUT_PDF = path.join(ROOT, 'docs/files/analytics/2026-12-09-sfera-site-audit-presentation.pdf');
const PREVIEW_DIR = '/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/slides_seo';
fs.mkdirSync(PREVIEW_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });

const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');
const FONT_FILES = [400, 500, 600, 700, 800].map(w => `${STUDIO}/fonts/Manrope-${w}.ttf`);

const W = 1600;
const H = 900;
const TOTAL = 8;

const C = {
  navy: '#131c40',
  navyCard: '#1b2654',
  navyBorder: '#2c3a70',
  ink: '#11163a',
  text: '#1c1e26',
  muted: '#5c647b',
  lightMuted: '#98a2c4',
  bg: '#ffffff',
  card: '#f6f7fb',
  cardBorder: '#e6e9f2',
  orange: '#ff5a1f',
  orangeSoft: '#fff2ec',
  green: '#12844a',
  greenSoft: '#eaf7f0',
  blue: '#2563eb',
  blueSoft: '#eff4ff',
  amber: '#c26a1b',
  amberSoft: '#fff7ed',
};

const esc = s => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function txt(x, y, s, { size = 18, weight = 400, fill = C.text, anchor = 'start', spacing = 0 } = {}) {
  const ls = spacing ? ` letter-spacing="${spacing}"` : '';
  return `<text x="${x}" y="${y}" font-family="Manrope" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${ls}>${esc(s)}</text>`;
}

function multiTxt(x, y, lines, lineH, opts = {}) {
  return lines.map((line, i) => txt(x, y + i * lineH, line, opts)).join('\n');
}

function pill(x, y, w, h, label, { bg = C.orangeSoft, fg = C.orange, border = 'none', size = 13, weight = 700, r = 99 } = {}) {
  const st = border !== 'none' ? ` stroke="${border}" stroke-width="1.2"` : '';
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(r, h / 2)}" fill="${bg}"${st}/>
    ${txt(x + w / 2, y + h / 2 + size * 0.36, label, { size, weight, fill: fg, anchor: 'middle' })}
  `;
}

function gridPattern(id, color, step = 36) {
  return `
    <pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse">
      <path d="M ${step} 0 L 0 0 0 ${step}" fill="none" stroke="${color}" stroke-width="1"/>
    </pattern>
  `;
}

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function lightShell(slideNum, eyebrow, title, subtitle, body) {
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    ${gridPattern('lg', 'rgba(17,22,58,0.032)', 38)}
    <filter id="sh" x="-5%" y="-5%" width="110%" height="115%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#11163a" flood-opacity="0.06"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="${C.bg}"/>
  <rect width="${W}" height="${H}" fill="url(#lg)"/>

  <circle cx="1540" cy="40" r="145" fill="none" stroke="${C.orange}" stroke-width="10" opacity="0.9"/>
  <circle cx="1540" cy="40" r="122" fill="none" stroke="${C.orange}" stroke-width="3" opacity="0.55"/>

  <image href="data:image/png;base64,${LOGO_B64}" x="64" y="34" width="32" height="32"/>
  ${txt(106, 58, 'сфера', { size: 25, weight: 800, fill: C.ink })}
  <line x1="192" y1="36" x2="192" y2="66" stroke="#d5dae8" stroke-width="1.5"/>
  ${txt(206, 48, 'ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ', { size: 11, weight: 700, fill: C.muted, spacing: 1.4 })}
  ${txt(206, 64, 'SEO-отчёт и развитие сайта · 09.06–09.12.2026', { size: 11.5, weight: 500, fill: '#8890a8' })}

  ${txt(64, 114, eyebrow.toUpperCase(), { size: 12.5, weight: 800, fill: C.orange, spacing: 2.2 })}
  ${txt(64, 158, title, { size: 36, weight: 800, fill: C.ink })}
  ${subtitle ? txt(64, 188, subtitle, { size: 16.5, weight: 500, fill: C.muted }) : ''}

  ${body}

  <line x1="64" y1="844" x2="1536" y2="844" stroke="#e6e9f2" stroke-width="1"/>
  ${txt(64, 872, 'Проектная компания «Сфера» · проектирование-под-ключ.рф', { size: 13, weight: 600, fill: '#8890a8' })}
  ${txt(1536, 872, `${String(slideNum).padStart(2, '0')} / 0${TOTAL}`, { size: 13.5, weight: 800, fill: C.ink, anchor: 'end' })}
</svg>`;
}

// ============================================================================
// SLIDE 1 — DARK COVER (PURE SEO & SITE)
// ============================================================================
function slide1() {
  const kpis = [
    { n: '1 → 190', l: 'страниц на сайте', sub: '795 коммитов · 184 URL в sitemap' },
    { n: '7 055', l: 'показов · 353 клика', sub: 'Яндекс.Вебмастер · 0 ошибок сайта' },
    { n: '113 стр.', l: 'в поиске · ИКС 10', sub: 'рост индекса · темп дек. ×4,5 к нояб.' },
    { n: '9,2 %', l: 'конверсия органики', sub: '14 целевых лидов + 8 месс. с 152 виз.' },
  ];
  const kpiCards = kpis.map((k, i) => {
    const x = 64 + i * 374;
    return `
      <rect x="${x}" y="618" width="350" height="172" rx="18" fill="${C.navyCard}" stroke="${C.navyBorder}" stroke-width="1.5"/>
      <rect x="${x}" y="618" width="350" height="4" rx="2" fill="${C.orange}" opacity="${i === 0 || i === 3 ? 1 : 0.65}"/>
      ${txt(x + 26, 686, k.n, { size: 42, weight: 800, fill: C.orange })}
      ${txt(x + 26, 724, k.l, { size: 17, weight: 700, fill: '#ffffff' })}
      ${txt(x + 26, 756, k.sub, { size: 13.5, weight: 500, fill: C.lightMuted })}
    `;
  }).join('');

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    ${gridPattern('dg', 'rgba(255,255,255,0.048)', 36)}
    <radialGradient id="glow1" cx="85%" cy="18%" r="48%">
      <stop offset="0%" stop-color="${C.orange}" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="${C.orange}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="15%" cy="90%" r="40%">
      <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${C.navy}"/>
  <rect width="${W}" height="${H}" fill="url(#dg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow1)"/>
  <rect width="${W}" height="${H}" fill="url(#glow2)"/>

  <circle cx="1420" cy="240" r="240" fill="none" stroke="rgba(255,90,31,0.22)" stroke-width="2" stroke-dasharray="10 8"/>
  <circle cx="1420" cy="240" r="175" fill="none" stroke="rgba(255,90,31,0.45)" stroke-width="4"/>
  <circle cx="1420" cy="240" r="110" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1.5"/>

  <image href="data:image/png;base64,${LOGO_B64}" x="64" y="54" width="44" height="44"/>
  ${txt(122, 86, 'сфера', { size: 34, weight: 800, fill: '#ffffff' })}
  <line x1="238" y1="58" x2="238" y2="96" stroke="#2c3a70" stroke-width="1.5"/>
  ${txt(258, 74, 'ПРОЕКТИРОВАНИЕ КОММЕРЧЕСКИХ ОБЪЕКТОВ', { size: 12, weight: 700, fill: C.lightMuted, spacing: 1.5 })}
  ${txt(258, 93, 'И ПОЛУЧЕНИЕ РНС ПОД КЛЮЧ · С 2014 ГОДА', { size: 12, weight: 600, fill: '#6e7aa3', spacing: 1.2 })}

  ${pill(64, 160, 420, 40, 'SEO И РАЗВИТИЕ САЙТА · 9 ИЮНЯ — 9 ДЕКАБРЯ 2026', { bg: 'rgba(255,90,31,0.12)', fg: C.orange, border: C.orange, size: 13, weight: 800 })}

  ${txt(64, 286, 'Динамика SEO и роста сайта', { size: 62, weight: 800, fill: '#ffffff' })}
  ${txt(64, 362, 'проектирование-под-ключ.рф', { size: 58, weight: 800, fill: C.orange })}

  ${multiTxt(64, 434, [
    '6 месяцев от запуска: что было сделано на сайте, к каким показателям пришли',
    'в Яндекс.Вебмастере и поиске, где ближайшие точки роста и дорожная карта на 90 дней.'
  ], 32, { size: 21, weight: 500, fill: '#cbd4ee' })}

  ${pill(64, 526, 240, 34, 'Яндекс.Вебмастер · 192 дня', { bg: 'rgba(255,255,255,0.06)', fg: '#cbd4ee', border: '#2c3a70', size: 12.5, weight: 600 })}
  ${pill(318, 526, 266, 34, 'Органика Метрики · 110089691', { bg: 'rgba(255,255,255,0.06)', fg: '#cbd4ee', border: '#2c3a70', size: 12.5, weight: 600 })}
  ${pill(598, 526, 210, 34, 'Git-история · 795 коммитов', { bg: 'rgba(255,255,255,0.06)', fg: '#cbd4ee', border: '#2c3a70', size: 12.5, weight: 600 })}

  ${kpiCards}

  ${txt(64, 854, 'ООО «СФЕРА» · СРО-И-036-18122012 · 1 500+ проектов', { size: 14, weight: 600, fill: '#7c88b2' })}
  ${txt(1536, 854, `01 / 0${TOTAL}`, { size: 14, weight: 800, fill: '#cbd4ee', anchor: 'end' })}
</svg>`;
}

// ============================================================================
// SLIDE 2 — EVOLUTION 1 -> 190 PAGES
// ============================================================================
function slide2() {
  const months = [
    { m: 'Июн', pages: 12, art: 5 },
    { m: 'Июл', pages: 22, art: 9 },
    { m: 'Авг', pages: 68, art: 21 },
    { m: 'Сен', pages: 106, art: 42 },
    { m: 'Окт', pages: 158, art: 57 },
    { m: 'Ноя', pages: 175, art: 67 },
    { m: 'Дек', pages: 190, art: 67 },
  ];
  const gx = 96, gy = 278, gw = 740, gh = 264;
  const maxY = 200;
  let bars = '';
  [0, 50, 100, 150, 200].forEach(v => {
    const yy = gy + gh - (v / maxY) * gh;
    bars += `<line x1="${gx + 36}" y1="${yy}" x2="${gx + gw}" y2="${yy}" stroke="#e6e9f2" stroke-dasharray="4 4"/>`;
    bars += txt(gx + 26, yy + 4, String(v), { size: 12, weight: 600, fill: '#8890a8', anchor: 'end' });
  });
  const step = (gw - 60) / months.length;
  let artPts = [];
  months.forEach((d, i) => {
    const cx = gx + 65 + i * step;
    const bh = (d.pages / maxY) * gh;
    const by = gy + gh - bh;
    const isLast = i === months.length - 1;
    bars += `<rect x="${cx - 24}" y="${by}" width="48" height="${bh}" rx="7" fill="${isLast ? C.orange : '#1e2c63'}" opacity="${isLast ? 1 : 0.88}"/>`;
    bars += txt(cx, by - 10, String(d.pages), { size: 14, weight: 800, fill: isLast ? C.orange : C.ink, anchor: 'middle' });
    bars += txt(cx, gy + gh + 24, d.m, { size: 13.5, weight: 700, fill: C.muted, anchor: 'middle' });
    const ay = gy + gh - (d.art / maxY) * gh;
    artPts.push([cx, ay, d.art]);
  });
  bars += `<polyline points="${artPts.map(p => `${p[0]},${p[1]}`).join(' ')}" fill="none" stroke="${C.orange}" stroke-width="3.5" stroke-linejoin="round"/>`;
  artPts.forEach(([x, y, v], idx) => {
    bars += `<circle cx="${x}" cy="${y}" r="6" fill="#ffffff" stroke="${C.orange}" stroke-width="3"/>`;
    if (idx >= 2) {
      bars += `<rect x="${x - 16}" y="${y - 28}" width="32" height="19" rx="6" fill="#ffffff" stroke="${C.orange}" stroke-width="1.2"/>`;
      bars += txt(x, y - 14.5, `${v}`, { size: 11.5, weight: 800, fill: C.orange, anchor: 'middle' });
    }
  });

  const clusters = [
    { name: 'Экспертные статьи (/articles/)', n: 68, col: C.orange },
    { name: 'Гео: проектирование МО/Тверь', n: 31, col: '#1e2c63' },
    { name: 'Коммерческие услуги (/uslugi/)', n: 26, col: C.blue },
    { name: 'Гео: получение РНС (/v-*)', n: 16, col: '#3b82f6' },
    { name: 'Типы объектов: РНС (12 + хаб)', n: 13, col: C.green },
    { name: 'Типы объектов: проектирование', n: 13, col: '#10b981' },
    { name: 'Реальные кейсы (/proekty/)', n: 9, col: '#6366f1' },
    { name: 'Главная, 2 калькулятора, FAQ и др.', n: 8, col: '#64748b' },
  ];
  let clusterBars = '';
  clusters.forEach((cl, i) => {
    const yy = 282 + i * 42;
    const bw = Math.max(18, (cl.n / 68) * 260);
    clusterBars += txt(924, yy + 14, cl.name, { size: 13.5, weight: 600, fill: C.ink });
    clusterBars += `<rect x="1206" y="${yy}" width="260" height="20" rx="6" fill="#edf0f7"/>`;
    clusterBars += `<rect x="1206" y="${yy}" width="${bw}" height="20" rx="6" fill="${cl.col}"/>`;
    clusterBars += txt(1478, yy + 15, String(cl.n), { size: 14.5, weight: 800, fill: C.ink });
  });

  const miles = [
    { d: '09–12 июн', t: 'Старт на Next.js', s: 'Лендинг, блог и РНС' },
    { d: '10–18 авг', t: 'Кейсы, чат, ИКС 10', s: 'Кластер проектирования' },
    { d: 'Сентябрь', t: '25 стр. /uslugi/', s: 'Развод каннибализации' },
    { d: 'Октябрь', t: '31 гео-округ + MAX', s: 'Калькулятор бюджета' },
    { d: 'Ноябрь', t: 'Калькулятор проекта', s: '67 статей на сайте' },
    { d: '4–9 дек', t: 'Апгрейд и IndexNow', s: 'Hero, E-E-A-T, 184 URL' },
  ];
  let tl = `<line x1="96" y1="692" x2="1504" y2="692" stroke="#d5dae8" stroke-width="2.5"/>`;
  miles.forEach((m, i) => {
    const x = 96 + i * 242;
    const hi = i === miles.length - 1;
    tl += `<circle cx="${x + 12}" cy="692" r="9" fill="${hi ? C.orange : C.ink}" stroke="#ffffff" stroke-width="3"/>`;
    tl += txt(x, 668, m.d, { size: 12.5, weight: 800, fill: hi ? C.orange : C.muted });
    tl += txt(x, 728, m.t, { size: 15, weight: 800, fill: C.ink });
    tl += txt(x, 750, m.s, { size: 13, weight: 500, fill: C.muted });
  });

  const body = `
    <rect x="64" y="210" width="800" height="404" rx="18" fill="${C.bg}" stroke="${C.cardBorder}" stroke-width="1.5" filter="url(#sh)"/>
    ${txt(96, 242, 'Рост числа страниц и статей по месяцам', { size: 18, weight: 800, fill: C.ink })}
    <rect x="612" y="228" width="14" height="14" rx="3" fill="#1e2c63"/>
    ${txt(632, 240, 'Всего страниц', { size: 12.5, weight: 600, fill: C.muted })}
    <circle cx="754" cy="235" r="5" fill="${C.orange}"/>
    ${txt(766, 240, 'Статьи', { size: 12.5, weight: 600, fill: C.muted })}
    ${bars}

    <rect x="892" y="210" width="644" height="404" rx="18" fill="${C.card}" stroke="${C.cardBorder}" stroke-width="1.5"/>
    ${txt(924, 246, 'Структура сайта: 184 URL в sitemap.xml', { size: 18, weight: 800, fill: C.ink })}
    ${pill(1386, 224, 120, 30, '190 в сборке', { bg: C.orangeSoft, fg: C.orange, size: 12.5, weight: 800 })}
    ${clusterBars}

    <rect x="64" y="636" width="1472" height="184" rx="18" fill="${C.card}" stroke="${C.cardBorder}" stroke-width="1.5"/>
    ${tl}
    ${txt(96, 796, 'Темп развития: 795 коммитов за 6 месяцев — сайт вырос в полноценный отраслевой портал без технических ошибок.', { size: 13.5, weight: 600, fill: C.ink })}
  `;
  return lightShell(2, 'Эволюция сайта', 'От 1 страницы до отраслевого портала на 190 страниц', 'История развития архитектуры, контента и SEO-структуры с 9 июня по 9 декабря 2026', body);
}

// ============================================================================
// SLIDE 3 — WHAT WAS DONE (6 MAJOR SEO & PRODUCT BLOCKS)
// ============================================================================
function slide3() {
  const blocks = [
    {
      n: '01',
      col: C.orange,
      bg: C.orangeSoft,
      t: 'Техническая SEO-база и микроразметка',
      tag: '0 ошибок в Вебмастере',
      d: 'Статический Next.js SSG с высокой скоростью, чистый sitemap.xml (184 URL), robots.txt с Clean-param, разметка Organization, Service, Article, FAQPage, HowTo, BreadcrumbList, WebApplication и файл llms.txt для ИИ-поиска.',
    },
    {
      n: '02',
      col: C.blue,
      bg: C.blueSoft,
      t: 'Информационный кластер: 67 статей',
      tag: '100 % E-E-A-T и TOC',
      d: 'Построена база из 67 глубоких статей по всем этапам строительства и РНС. 5 декабря проведена доработка: добавлены блоки авторства/СРО/даты, кликабельное оглавление, FAQ и коммерческие переходы на услуги.',
    },
    {
      n: '03',
      col: C.green,
      bg: C.greenSoft,
      t: 'Коммерческие кластеры без каннибализации',
      tag: '25 услуг + 24 типа объектов',
      d: 'Развёрнуты отдельные кластеры /uslugi/ (25 процедур), /proektirovanie/<тип>/ и /razreshenie-na-stroitelstvo/<тип>/. Устранены пересечения по 46 ключам — информационные и коммерческие страницы не конкурируют.',
    },
    {
      n: '04',
      col: '#6366f1',
      bg: '#eef2ff',
      t: 'Региональное SEO: 47 гео-страниц',
      tag: '31 округ + 16 городов РНС',
      d: 'Создан 31 округ проектирования по МО и Тверской области (/proektirovanie/v-*) и 16 гео-страниц РНС (вкл. Химки, Подольск, Домодедово, Балашиху, Мытищи, Ногинск, Ступино). Уникальность текстов держится ниже 2 %.',
    },
    {
      n: '05',
      col: C.ink,
      bg: '#eef0f6',
      t: 'Калькуляторы, чат и реальные кейсы',
      tag: '2 калькулятора + кейсы 2026',
      d: 'Внедрены интерактивный калькулятор проектирования, калькулятор бюджета строительства, чат-ассистент на базе знаний сайта и реальные кейсы с номерами выданных РНС 2026 (в т. ч. Бужарово и Дмитров).',
    },
    {
      n: '06',
      col: C.orange,
      bg: C.orangeSoft,
      t: 'Декабрьский апгрейд и снятие LOW_DEMAND',
      tag: '4–9 декабря 2026',
      d: 'Обновлён первый экран (светлый чертёжный Hero), уникализированы 34 коммерческие страницы, открыт /proektirovanie/ из noindex, добавлена перелинковка в футер и гео-РНС, отправлены 184 URL в IndexNow (HTTP 202).',
    },
  ];

  const cards = blocks.map((b, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 64 + col * 500;
    const y = 224 + row * 304;
    const lines = wrapText(b.d, 44);
    return `
      <rect x="${x}" y="${y}" width="472" height="280" rx="18" fill="${C.bg}" stroke="${C.cardBorder}" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x}" y="${y}" width="472" height="5" rx="2.5" fill="${b.col}"/>
      ${pill(x + 26, y + 24, 44, 30, b.n, { bg: b.col, fg: '#ffffff', size: 13.5, weight: 800, r: 8 })}
      ${pill(x + 248, y + 24, 198, 30, b.tag, { bg: b.bg, fg: b.col, size: 12, weight: 800 })}
      ${txt(x + 26, y + 86, b.t, { size: 18.5, weight: 800, fill: C.ink })}
      ${multiTxt(x + 26, y + 120, lines, 23, { size: 14, weight: 500, fill: C.muted })}
    `;
  }).join('');

  return lightShell(3, 'Что было сделано за 6 месяцев', 'Шесть ключевых блоков работ по сайту и SEO', 'Фундамент, который вывел молодой домен в топ-10 по коммерческим запросам за полгода', cards);
}

// ============================================================================
// SLIDE 4 — WEBMASTER & ORGANIC SEARCH DYNAMICS
// ============================================================================
function slide4() {
  const org = [
    { m: 'Июл', sh: 199, v: 2 },
    { m: 'Авг', sh: 466, v: 6 },
    { m: 'Сен', sh: 1923, v: 45 },
    { m: 'Окт', sh: 1946, v: 46 },
    { m: 'Ноя', sh: 1946, v: 22 },
    { m: 'Дек*', sh: 575, v: 31, projV: 103 },
  ];
  const gx = 96, gy = 282, gw = 760, gh = 280;
  let chart = '';
  [0, 500, 1000, 1500, 2000].forEach(val => {
    const yy = gy + gh - (val / 2200) * gh;
    chart += `<line x1="${gx + 48}" y1="${yy}" x2="${gx + gw - 20}" y2="${yy}" stroke="#e6e9f2" stroke-dasharray="4 4"/>`;
    chart += txt(gx + 38, yy + 4, String(val), { size: 11.5, weight: 600, fill: '#8890a8', anchor: 'end' });
  });
  const step = (gw - 100) / org.length;
  org.forEach((d, i) => {
    const cx = gx + 96 + i * step;
    const shH = Math.max(8, (d.sh / 2200) * gh);
    const shY = gy + gh - shH;
    chart += `<rect x="${cx - 32}" y="${shY}" width="32" height="${shH}" rx="6" fill="#dbe3f5"/>`;
    chart += txt(cx - 16, shY - 8, String(d.sh), { size: 11.5, weight: 700, fill: '#5c647b', anchor: 'middle' });

    const vH = Math.max(8, (d.v / 110) * gh);
    const vY = gy + gh - vH;
    if (d.projV) {
      const pH = (d.projV / 110) * gh;
      chart += `<rect x="${cx + 4}" y="${gy + gh - pH}" width="32" height="${pH}" rx="6" fill="none" stroke="${C.green}" stroke-width="2" stroke-dasharray="5 4"/>`;
      chart += txt(cx + 20, gy + gh - pH - 8, '~103', { size: 12, weight: 800, fill: C.green, anchor: 'middle' });
    }
    chart += `<rect x="${cx + 4}" y="${vY}" width="32" height="${vH}" rx="6" fill="${d.projV ? C.green : C.orange}"/>`;
    chart += txt(cx + 20, vY - 8, String(d.v), { size: 13.5, weight: 800, fill: d.projV ? C.green : C.orange, anchor: 'middle' });
    chart += txt(cx, gy + gh + 24, d.m, { size: 13.5, weight: 700, fill: C.ink, anchor: 'middle' });
  });

  // Right bottom: Quality of organic traffic (Yandex vs Google + Dec jump)
  const qRows = [
    { l: 'Отказы в органике Яндекса (6 мес.)', v: '16,5 %', sub: 'В декабре — 0,0 % (против 28,6 % в сентябре)', col: C.green },
    { l: 'Глубина просмотра из Яндекса', v: '2,30–2,82', sub: 'Рост с 1,48 стр. в сентябре до 2,82 в ноябре', col: C.ink },
    { l: 'Время на сайте из поиска (нояб–дек)', v: '99–144 с', sub: 'Рост в 4–6 раз к сентябрю (было 23 сек)', col: C.orange },
    { l: 'Распределение поисковых систем', v: '121 / 31', sub: '80 % Яндекс (121 виз.) · 20 % Google (31 виз., 11 за дек.)', col: C.blue },
  ];
  const qCards = qRows.map((q, i) => {
    const yy = 458 + i * 86;
    return `
      <rect x="920" y="${yy}" width="584" height="74" rx="12" fill="#ffffff" stroke="${C.cardBorder}" stroke-width="1.2"/>
      ${txt(942, yy + 30, q.l, { size: 14, weight: 700, fill: C.ink })}
      ${txt(942, yy + 54, q.sub, { size: 12.5, weight: 500, fill: C.muted })}
      ${txt(1484, yy + 45, q.v, { size: 22, weight: 800, fill: q.col, anchor: 'end' })}
    `;
  }).join('');

  const body = `
    <rect x="64" y="214" width="800" height="432" rx="18" fill="${C.bg}" stroke="${C.cardBorder}" stroke-width="1.5" filter="url(#sh)"/>
    ${txt(96, 250, 'Показы (Вебмастер) и визиты из поиска (Метрика)', { size: 18, weight: 800, fill: C.ink })}
    <rect x="570" y="236" width="14" height="14" rx="3" fill="#dbe3f5"/>
    ${txt(590, 248, 'Показы', { size: 12, weight: 600, fill: C.muted })}
    <rect x="654" y="236" width="14" height="14" rx="3" fill="${C.orange}"/>
    ${txt(674, 248, 'Визиты', { size: 12, weight: 600, fill: C.muted })}
    <rect x="738" y="236" width="14" height="14" rx="3" fill="${C.green}"/>
    ${txt(758, 248, 'Прогноз дек.', { size: 12, weight: 600, fill: C.muted })}
    ${chart}
    ${txt(96, 628, 'Рекорд недели 30.11–06.12: 24 визита из поиска (было макс. 18). За 9 дней декабря уже 31 визит.', { size: 12.2, weight: 600, fill: C.ink })}

    <rect x="64" y="666" width="800" height="150" rx="16" fill="${C.navy}" stroke="${C.navyBorder}"/>
    ${txt(96, 702, 'КАК ПРЕОДОЛЕЛИ НОЯБРЬСКОЕ ПЛАТО ИНДЕКСАЦИИ', { size: 12, weight: 800, fill: C.orange, spacing: 1.5 })}
    ${multiTxt(96, 734, [
      '• 56 новых страниц (31 гео-округ + статьи) получили LOW_DEMAND до обновления 5 декабря.',
      '• 9 декабря сняли noindex с /proektirovanie/, добавили ссылки в футер и с гео-РНС на гео-проектирование.',
      '• 184 URL отправлены в IndexNow (HTTP 202) — индекс уже вырос до 113 стр., позиция пошла вверх (19,6 → 12,1).'
    ], 26, { size: 13.2, weight: 500, fill: '#dde4f7' })}

    <rect x="892" y="214" width="644" height="184" rx="18" fill="${C.card}" stroke="${C.cardBorder}" stroke-width="1.5"/>
    ${txt(920, 250, 'Состояние в Яндекс.Вебмастере (09.12.2026)', { size: 18, weight: 800, fill: C.ink })}
    <rect x="920" y="270" width="138" height="106" rx="12" fill="#ffffff" stroke="${C.cardBorder}"/>
    ${txt(940, 320, '113', { size: 36, weight: 800, fill: C.green })}
    ${txt(940, 348, 'в поиске (↑10)', { size: 12.5, weight: 600, fill: C.muted })}

    <rect x="1072" y="270" width="138" height="106" rx="12" fill="#ffffff" stroke="${C.cardBorder}"/>
    ${txt(1092, 320, 'ИКС 10', { size: 30, weight: 800, fill: C.ink })}
    ${txt(1092, 348, 'с 14 авг 2026', { size: 12.5, weight: 600, fill: C.muted })}

    <rect x="1224" y="270" width="138" height="106" rx="12" fill="#ffffff" stroke="${C.cardBorder}"/>
    ${txt(1244, 320, '0', { size: 36, weight: 800, fill: C.green })}
    ${txt(1244, 348, 'ошибок сайта', { size: 12.5, weight: 600, fill: C.muted })}

    <rect x="1376" y="270" width="138" height="106" rx="12" fill="#ffffff" stroke="${C.cardBorder}"/>
    ${txt(1396, 320, '7 055', { size: 30, weight: 800, fill: C.orange })}
    ${txt(1396, 348, 'показов / 353 кл.', { size: 12, weight: 600, fill: C.muted })}

    <rect x="892" y="414" width="644" height="402" rx="18" fill="${C.card}" stroke="${C.cardBorder}" stroke-width="1.5"/>
    ${txt(920, 444, 'Качество и вовлечённость органического трафика', { size: 17.5, weight: 800, fill: C.ink })}
    ${qCards}
  `;
  return lightShell(4, 'К чему пришли · Вебмастер и поиск', 'Органика вышла в ускорение: декабрьский темп ×4,5 к ноябрю', 'Живая статистика Яндекс.Вебмастера (192 дня) и органического трафика из Яндекс и Google', body);
}

// ============================================================================
// SLIDE 5 — ORGANIC CONVERSIONS & GOLDEN LANDING PAGES
// ============================================================================
function slide5() {
  // Monthly organic leads bar chart
  const lm = [
    { m: 'Июл', v: 2, hard: 0, msg: 0 },
    { m: 'Авг', v: 6, hard: 1, msg: 1 },
    { m: 'Сен', v: 45, hard: 5, msg: 0 },
    { m: 'Окт', v: 46, hard: 2, msg: 4 },
    { m: 'Ноя', v: 22, hard: 3, msg: 0 },
    { m: 'Дек*', v: 31, hard: 3, msg: 0 },
  ];
  const gx = 96, gy = 286, gw = 660, gh = 230;
  let bars = '';
  [0, 2, 4, 6].forEach(val => {
    const yy = gy + gh - (val / 7) * gh;
    bars += `<line x1="${gx + 30}" y1="${yy}" x2="${gx + gw - 10}" y2="${yy}" stroke="#e6e9f2" stroke-dasharray="4 4"/>`;
    bars += txt(gx + 22, yy + 4, String(val), { size: 11.5, weight: 600, fill: '#8890a8', anchor: 'end' });
  });
  const step = (gw - 70) / lm.length;
  lm.forEach((d, i) => {
    const cx = gx + 76 + i * step;
    const hHard = (d.hard / 7) * gh;
    const hMsg = (d.msg / 7) * gh;
    if (d.hard > 0) {
      bars += `<rect x="${cx - 22}" y="${gy + gh - hHard}" width="44" height="${hHard}" rx="6" fill="${i === 5 ? C.green : C.orange}"/>`;
    }
    if (d.msg > 0) {
      bars += `<rect x="${cx - 22}" y="${gy + gh - hHard - hMsg - 3}" width="44" height="${hMsg}" rx="6" fill="${C.blue}" opacity="0.85"/>`;
    }
    const tot = d.hard + d.msg;
    bars += txt(cx, gy + gh - hHard - hMsg - (d.msg ? 12 : 9), tot > 0 ? String(tot) : '0', { size: 13.5, weight: 800, fill: i === 5 ? C.green : C.ink, anchor: 'middle' });
    bars += txt(cx, gy + gh + 24, d.m, { size: 13.5, weight: 700, fill: C.ink, anchor: 'middle' });
    bars += txt(cx, gy + gh + 44, `${d.v} виз.`, { size: 11.5, weight: 600, fill: C.muted, anchor: 'middle' });
  });

  // Top 4 organic landing pages
  const pages = [
    {
      badge: 'ЭТАЛОН', col: C.green, bg: C.greenSoft,
      url: '/articles/primykanie-k-avtomobilnoy-doroge/',
      stat: '3 визита → 3 заявки с сайта (CR 100 %)',
      meta: 'CTR 18,6 % в Вебмастере (поз. 10,0) · время на сайте 13,8 мин',
    },
    {
      badge: 'ТОП CR', col: C.orange, bg: C.orangeSoft,
      url: '/razreshenie-na-stroitelstvo/avtoservisa/',
      stat: '4 визита → 1 заявка + 1 целевой звонок (CR 50 %)',
      meta: 'Отказы 0 % · профильный коммерческий запрос по типу объекта',
    },
    {
      badge: 'ЯДРО', col: C.blue, bg: C.blueSoft,
      url: '/ (главная страница)',
      stat: '57 визитов → 2 заявки + 5 целевых звонков + 1 MAX',
      meta: 'Отказы 15,8 % · CR 14 % в обращения · брендовый и общий спрос',
    },
    {
      badge: 'ИНСТРУМЕНТЫ', col: C.ink, bg: '#eef0f6',
      url: '/kontakty/  +  /kalkulyator-proektirovaniya/',
      stat: '34 визита → 2 звонка + 4 MAX + 1 Telegram',
      meta: 'На калькуляторе 0 % отказов и среднее время 116 сек — высокая вовлечённость',
    },
  ];
  const pCards = pages.map((p, i) => {
    const yy = 276 + i * 130;
    return `
      <rect x="822" y="${yy}" width="684" height="114" rx="14" fill="#ffffff" stroke="${C.cardBorder}" stroke-width="1.3"/>
      ${pill(844, yy + 16, 108, 26, p.badge, { bg: p.bg, fg: p.col, size: 11, weight: 800 })}
      ${txt(964, yy + 34, p.url, { size: 14.5, weight: 700, fill: C.ink })}
      ${txt(844, yy + 68, p.stat, { size: 17, weight: 800, fill: p.col })}
      ${txt(844, yy + 94, p.meta, { size: 13, weight: 500, fill: C.muted })}
    `;
  }).join('');

  const body = `
    <!-- Left Top: Monthly organic leads chart -->
    <rect x="64" y="214" width="708" height="378" rx="18" fill="${C.bg}" stroke="${C.cardBorder}" stroke-width="1.5" filter="url(#sh)"/>
    ${txt(96, 250, 'Обращения из поиска по месяцам', { size: 18, weight: 800, fill: C.ink })}
    <rect x="476" y="236" width="14" height="14" rx="3" fill="${C.orange}"/>
    ${txt(496, 248, 'Заявки + звонки', { size: 12, weight: 600, fill: C.muted })}
    <rect x="616" y="236" width="14" height="14" rx="3" fill="${C.blue}"/>
    ${txt(636, 248, 'Мессенджеры', { size: 12, weight: 600, fill: C.muted })}
    ${bars}

    <!-- Left Bottom: Organic Funnel KPI Box -->
    <rect x="64" y="612" width="708" height="206" rx="18" fill="${C.greenSoft}" stroke="#a7dfc0" stroke-width="1.4"/>
    ${txt(96, 650, 'ВОРОНКА ПОИСКОВОЙ ОРГАНИКИ (ЗА 6 МЕСЯЦЕВ)', { size: 12.5, weight: 800, fill: C.green, spacing: 1.5 })}
    ${txt(96, 706, '152 визита  →  14 жёстких лидов  +  8 мессенджеров', { size: 22, weight: 800, fill: C.ink })}
    ${multiTxt(96, 744, [
      '• 6 заявок через формы сайта + 8 уникальных звонков — 8 из 8 звонков целевые (100 %)!',
      '• Конверсия органики в жёсткий лид — 9,21 %, с учётом MAX/TG/WA — 14,5 %.',
      '• За первые 9 дней декабря органика уже принесла 3 прямые заявки с сайта.'
    ], 25, { size: 13.5, weight: 600, fill: C.text })}

    <!-- Right Card: Golden Pages -->
    <rect x="794" y="214" width="742" height="604" rx="18" fill="${C.card}" stroke="${C.cardBorder}" stroke-width="1.5"/>
    ${txt(822, 252, 'Эталонные посадочные страницы из поиска', { size: 18.5, weight: 800, fill: C.ink })}
    ${pCards}
  `;
  return lightShell(5, 'Отдача от SEO · Органические обращения', 'Конверсия органики 9,2 % и страницы-лидеры', 'Поиск приводит самую горячую аудиторию: 100 % звонков из органики — целевые', body);
}

// ============================================================================
// SLIDE 6 — TOP 10 WEBMASTER QUERIES (SEO QUICK WINS)
// ============================================================================
function slide6() {
  const qs = [
    { q: 'разрешение на строительство гостиницы', sh: 134, cl: 0, pos: 5.9, ok: false },
    { q: 'проектирование объектов под ключ', sh: 108, cl: 0, pos: 12.5, ok: false },
    { q: 'проект примыкания к автодороге цена', sh: 59, cl: 11, pos: 10.0, ok: true },
    { q: 'разрешение на строительство под ключ', sh: 58, cl: 1, pos: 9.1, ok: false },
    { q: 'помощь в получении РНС', sh: 39, cl: 0, pos: 21.4, ok: false },
    { q: 'проектирование коммерческих объектов', sh: 34, cl: 1, pos: 12.0, ok: false },
    { q: 'проектирование и реализация под ключ', sh: 27, cl: 0, pos: 6.1, ok: false },
    { q: 'разрешение на строительство Истра', sh: 26, cl: 0, pos: 9.0, ok: false },
    { q: 'коммерческое проектирование', sh: 22, cl: 0, pos: 10.6, ok: false },
    { q: 'проектирование капитальных объектов', sh: 15, cl: 0, pos: 6.6, ok: false },
  ];
  let qRows = '';
  qs.forEach((item, i) => {
    const yy = 286 + i * 50;
    const bw = Math.max(16, (item.sh / 134) * 190);
    const pCol = item.pos <= 10 ? C.green : item.pos <= 13 ? C.amber : C.muted;
    const pBg = item.pos <= 10 ? C.greenSoft : item.pos <= 13 ? C.amberSoft : '#eef0f6';
    qRows += `
      <rect x="92" y="${yy}" width="920" height="42" rx="9" fill="${item.ok ? C.greenSoft : (i % 2 ? '#fafbfe' : '#ffffff')}" stroke="${item.ok ? '#a7dfc0' : '#edf0f7'}"/>
      ${txt(110, yy + 26, item.q, { size: 14, weight: item.ok ? 800 : 700, fill: C.ink })}
      <rect x="520" y="${yy + 14}" width="190" height="14" rx="7" fill="#edf0f7"/>
      <rect x="520" y="${yy + 14}" width="${bw}" height="14" rx="7" fill="${item.ok ? C.green : C.orange}"/>
      ${txt(736, yy + 26, String(item.sh), { size: 14, weight: 800, fill: C.ink, anchor: 'middle' })}
      ${txt(824, yy + 26, item.ok ? '11 (18,6%)' : String(item.cl), { size: 13.5, weight: 800, fill: item.ok ? C.green : C.muted, anchor: 'middle' })}
      ${pill(900, yy + 7, 94, 28, `поз. ${item.pos.toFixed(1).replace('.', ',')}`, { bg: pBg, fg: pCol, size: 12.5, weight: 800 })}
    `;
  });

  const levers = [
    { n: '01', t: 'Сниппеты под CTR', d: 'Обновить title и description 10 страниц: добавить диапазон цены из калькулятора, срок и номера реальных РНС 2026 (в т. ч. кейс Бужарово для Истры).' },
    { n: '02', t: 'Тиражировать эталон', d: 'Статья о примыкании дала CTR 18,6 % и 3/3 заявки — вынести блок расчёта цены процедуры на топ-10 статей и создать /uslugi/proekt-primykaniya-k-doroge/.' },
    { n: '03', t: 'Возврат 31 гео-страницы', d: 'Отправить 3 пакета по 20 URL на ручной переобход в Вебмастере и замерить рост индекса с 113 до 170+ страниц через 14 дней.' },
  ];
  const leverCards = levers.map((l, i) => {
    const yy = 286 + i * 168;
    return `
      <rect x="1062" y="${yy}" width="448" height="150" rx="14" fill="#ffffff" stroke="${C.cardBorder}" stroke-width="1.3"/>
      ${pill(1082, yy + 18, 42, 30, l.n, { bg: C.orange, fg: '#ffffff', size: 13.5, weight: 800, r: 8 })}
      ${txt(1136, yy + 38, l.t, { size: 17, weight: 800, fill: C.ink })}
      ${multiTxt(1082, yy + 72, wrapText(l.d, 48), 22, { size: 13.5, weight: 500, fill: C.muted })}
    `;
  }).join('');

  const body = `
    <rect x="64" y="214" width="974" height="604" rx="18" fill="${C.bg}" stroke="${C.cardBorder}" stroke-width="1.5" filter="url(#sh)"/>
    ${txt(92, 250, 'Коммерческие запросы в топ-10 / топ-13 (данные Яндекс.Вебмастера)', { size: 18, weight: 800, fill: C.ink })}
    ${txt(110, 276, 'ПОИСКОВЫЙ ЗАПРОС', { size: 11, weight: 800, fill: '#8890a8', spacing: 1.2 })}
    ${txt(520, 276, 'ДОЛЯ ПОКАЗОВ', { size: 11, weight: 800, fill: '#8890a8', spacing: 1.2 })}
    ${txt(736, 276, 'ПОКАЗЫ', { size: 11, weight: 800, fill: '#8890a8', anchor: 'middle', spacing: 1.2 })}
    ${txt(824, 276, 'КЛИКИ', { size: 11, weight: 800, fill: '#8890a8', anchor: 'middle', spacing: 1.2 })}
    ${txt(947, 276, 'ПОЗИЦИЯ', { size: 11, weight: 800, fill: '#8890a8', anchor: 'middle', spacing: 1.2 })}
    ${qRows}
    ${txt(92, 804, 'Зелёным выделен эталонный запрос с CTR 18,6 % — остальные 9 уже стоят на 1–2 странице выдачи и ждут усиления сниппета.', { size: 12.5, weight: 600, fill: C.ink })}

    <rect x="1044" y="214" width="492" height="604" rx="18" fill="${C.card}" stroke="${C.cardBorder}" stroke-width="1.5"/>
    ${txt(1062, 252, '3 быстрых рычага роста органики', { size: 18, weight: 800, fill: C.ink })}
    ${leverCards}
  `;
  return lightShell(6, 'Ближайший резерв · SEO Quick Wins', 'Запросы уже в топ-10: как быстро кратно вырастить клики', 'Сайт уже виден по горячим коммерческим запросам — осталось забрать CTR и дожать позиции 9–13', body);
}

// ============================================================================
// SLIDE 7 — 90-DAY PURE SEO & SITE ROADMAP
// ============================================================================
function slide7() {
  const stages = [
    {
      step: 'ЭТАП 1 · 14 ДНЕЙ',
      dates: '10–24 декабря 2026',
      title: 'Сниппеты, индекс и семантика',
      col: C.orange,
      bg: C.orangeSoft,
      items: [
        'Переписать title и description 10 коммерческих страниц в топ-10 (гостиница, Истра, РНС под ключ, проектирование) под высокий CTR.',
        'Тиражировать «золотой» блок расчёта цены процедуры со статьи про примыкания на топ-10 просматриваемых статей.',
        'Отправить 3 пакета по 20 URL (бывший LOW_DEMAND) на ручной переобход в Вебмастере и зафиксировать возврат в индекс.',
        'Подключить Вордстат (Yandex Cloud Search API v2) и запустить агента semantik для сбора ядра по МО и Москве (частотность ≥ 5).',
      ],
    },
    {
      step: 'ЭТАП 2 · 30–60 ДНЕЙ',
      dates: 'Январь 2027',
      title: 'Новые посадочные, UX и ИКС',
      col: C.blue,
      bg: C.blueSoft,
      items: [
        'Запустить /uslugi/proekt-primykaniya-k-doroge/ и 3–4 точечные коммерческие страницы под согласования с высоким CR (ВРИ, СЭЗ, АГО, археология).',
        'Усилить посадочные калькуляторов (/kalkulyator-proektirovaniya/ и /kalkulyator-byudzheta/) под кластеры «сколько стоит / рассчитать / цена».',
        'Мобильный UX-спринт: сжать первый экран на 390 px, быстрая форма «телефон + кадастровый номер», липкая кнопка связи.',
        'Рост ИКС (10 → 30+): прокачка Яндекс.Бизнеса и 2ГИС (отзывы, фото, прайс) + публикация 5–8 новых кейсов 2026 с номерами РНС.',
      ],
    },
    {
      step: 'ЭТАП 3 · 60–90 ДНЕЙ',
      dates: 'Февраль 2027',
      title: 'Масштаб органики и ИИ-поиск',
      col: C.green,
      bg: C.greenSoft,
      items: [
        'Закрепить в индексе Яндекса 170+ страниц (все 31 гео-округ проектирования, 16 гео-РНС, 25+ услуг и 67+ статей).',
        'Вывести органический трафик на 150–250 визитов/мес и 12–20 целевых обращений/мес при сохранении CR 7–9 %.',
        'Усилить GEO/AEO-видимость в ИИ-ответах (Яндекс Нейро, ChatGPT, Perplexity): обновить llms.txt, таблицы цен и FAQ-разметку.',
        'Подготовить контент и гео-кластеры к весеннему пику строительного сезона + регулярные посты в MAX и Telegram с UTM.',
      ],
    },
  ];

  const cards = stages.map((s, i) => {
    const x = 64 + i * 500;
    let curY = 362;
    let list = '';
    s.items.forEach((it, idx) => {
      const lines = wrapText(it, 43);
      list += `<rect x="${x + 26}" y="${curY - 14}" width="22" height="22" rx="6" fill="${s.bg}"/>`;
      list += txt(x + 37, curY + 2, String(idx + 1), { size: 12, weight: 800, fill: s.col, anchor: 'middle' });
      list += multiTxt(x + 58, curY, lines, 22, { size: 14, weight: 500, fill: C.text });
      curY += lines.length * 22 + 18;
    });
    const arrow = i < 2 ? `<polygon points="${x + 478},500 ${x + 494},512 ${x + 478},524" fill="${s.col}"/>` : '';
    return `
      <rect x="${x}" y="220" width="472" height="596" rx="18" fill="${C.bg}" stroke="${C.cardBorder}" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x}" y="220" width="472" height="106" rx="18" fill="${C.card}"/>
      <rect x="${x}" y="308" width="472" height="18" fill="${C.card}"/>
      <line x1="${x}" y1="326" x2="${x + 472}" y2="326" stroke="${s.col}" stroke-width="2.5"/>
      ${pill(x + 26, 238, 170, 28, s.step, { bg: s.col, fg: '#ffffff', size: 11.5, weight: 800 })}
      ${txt(x + 446, 257, s.dates, { size: 13, weight: 700, fill: C.muted, anchor: 'end' })}
      ${txt(x + 26, 304, s.title, { size: 21, weight: 800, fill: C.ink })}
      ${list}
      ${arrow}
    `;
  }).join('');

  return lightShell(7, 'Куда идём · Дорожная карта на 90 дней', 'План развития сайта и SEO (декабрь 2026 — февраль 2027)', 'Пошаговый рост индексации, позиций, CTR и органических заявок без зависимости от платных кликов', cards);
}

// ============================================================================
// SLIDE 8 — DARK FINAL (PURE SEO TARGETS)
// ============================================================================
function slide8() {
  const targets = [
    { label: 'Страниц в индексе Яндекса', was: '113 стр.', goal: '170+ стр.', sub: 'Все 31 гео-округ, 25+ услуг и 67+ статей' },
    { label: 'Показы в Яндекс.Вебмастере', was: '~2 000 / мес', goal: '5 000+ / мес', sub: 'Рост видимости гео- и коммерческих кластеров' },
    { label: 'Органический трафик (Поиск)', was: '30–45 / мес', goal: '150–250 / мес', sub: 'Декабрьский темп уже ~100 визитов/мес' },
    { label: 'Целевые лиды из органики', was: '2–5 / мес', goal: '12–20 / мес', sub: 'Заявки + целевые звонки при CR 7–9 %' },
  ];
  const tCards = targets.map((t, i) => {
    const x = 64 + i * 374;
    return `
      <rect x="${x}" y="276" width="350" height="206" rx="18" fill="${C.navyCard}" stroke="${C.navyBorder}" stroke-width="1.5"/>
      ${txt(x + 24, 314, t.label, { size: 14.5, weight: 700, fill: '#cbd4ee' })}
      ${txt(x + 24, 354, `Сейчас: ${t.was}`, { size: 15, weight: 600, fill: '#8894be' })}
      ${txt(x + 24, 412, `→ ${t.goal}`, { size: 33, weight: 800, fill: C.orange })}
      ${txt(x + 24, 454, t.sub, { size: 13, weight: 500, fill: C.lightMuted })}
    `;
  }).join('');

  const next = [
    'Переписать title и description 10 коммерческих страниц в топ-10 (гостиница, Истра, РНС под ключ, проектирование) под высокий CTR.',
    'Завершить ручной переобход страниц в Вебмастере и тиражировать блок расчёта цены на топ-10 статей + создать страницу примыкания.',
    'Собрать семантику по Москве и МО (частотность ≥ 5) под калькулятор, цены и услуги через агента semantik и расширить кластеры.',
  ];
  const nextSvg = next.map((n, i) => `
    <circle cx="104" cy="${578 + i * 48}" r="6" fill="${C.orange}"/>
    ${txt(124, 584 + i * 48, n, { size: 16.5, weight: 600, fill: '#eef2ff' })}
  `).join('');

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    ${gridPattern('dg2', 'rgba(255,255,255,0.048)', 36)}
    <radialGradient id="glowF" cx="85%" cy="80%" r="55%">
      <stop offset="0%" stop-color="${C.orange}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${C.orange}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${C.navy}"/>
  <rect width="${W}" height="${H}" fill="url(#dg2)"/>
  <rect width="${W}" height="${H}" fill="url(#glowF)"/>

  <image href="data:image/png;base64,${LOGO_B64}" x="64" y="48" width="38" height="38"/>
  ${txt(114, 76, 'сфера', { size: 28, weight: 800, fill: '#ffffff' })}
  ${pill(1226, 50, 310, 36, 'ЦЕЛЕВЫЕ SEO-ОРИЕНТИРЫ · ФЕВРАЛЬ 2027', { bg: 'rgba(255,90,31,0.14)', fg: C.orange, border: C.orange, size: 11.5, weight: 800 })}

  ${txt(64, 168, 'Сильный фундамент уже построен —', { size: 46, weight: 800, fill: '#ffffff' })}
  ${txt(64, 224, 'переходим к кратному росту органики', { size: 46, weight: 800, fill: C.orange })}

  ${tCards}

  <rect x="64" y="514" width="1472" height="224" rx="18" fill="rgba(255,255,255,0.04)" stroke="${C.navyBorder}" stroke-width="1.5"/>
  ${txt(96, 548, 'ПРИОРИТЕТ № 1 НА БЛИЖАЙШИЕ 7 ДНЕЙ', { size: 12.5, weight: 800, fill: C.orange, spacing: 1.8 })}
  ${nextSvg}

  <line x1="64" y1="786" x2="1536" y2="786" stroke="${C.navyBorder}" stroke-width="1.2"/>
  ${txt(64, 830, 'ООО «СФЕРА» · Проектирование · Изыскания · Сопровождение до РНС и ввода', { size: 15, weight: 700, fill: '#ffffff' })}
  ${txt(64, 856, '+7 (910) 531-95-08   ·   sfera.eng@yandex.ru   ·   проектирование-под-ключ.рф', { size: 14, weight: 500, fill: C.lightMuted })}
  ${txt(1536, 844, `0${TOTAL} / 0${TOTAL}`, { size: 15, weight: 800, fill: '#cbd4ee', anchor: 'end' })}
</svg>`;
}

async function main() {
  const builders = [slide1, slide2, slide3, slide4, slide5, slide6, slide7, slide8];
  const PAGE_W = 842;
  const PAGE_H = 473.625;
  const doc = new PDFDocument({
    size: [PAGE_W, PAGE_H],
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: 'Сфера — SEO-отчёт, динамика сайта и дорожная карта (июнь–декабрь 2026)',
      Author: 'ООО «СФЕРА» (проектирование-под-ключ.рф)',
      Subject: 'Эволюция сайта, Яндекс.Вебмастер, поисковая органика и дорожная карта SEO на 90 дней',
    },
  });
  const stream = fs.createWriteStream(OUT_PDF);
  doc.pipe(stream);

  for (let i = 0; i < builders.length; i++) {
    const svg = builders[i]();
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: 2400 },
      font: {
        fontFiles: FONT_FILES,
        loadSystemFonts: false,
        defaultFontFamily: 'Manrope',
      },
    });
    const pngBuf = resvg.render().asPng();
    fs.writeFileSync(path.join(PREVIEW_DIR, `slide-${String(i + 1).padStart(2, '0')}.png`), pngBuf);

    const jpgBuf = await sharp(pngBuf).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toBuffer();
    doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });
    doc.image(jpgBuf, 0, 0, { width: PAGE_W, height: PAGE_H });
    console.log(`Rendered SEO slide ${i + 1}/${builders.length} (${Math.round(jpgBuf.length / 1024)} KB)`);
  }

  doc.end();
  await new Promise((res, rej) => { stream.on('finish', res); stream.on('error', rej); });
  const stat = fs.statSync(OUT_PDF);
  console.log(`SEO PDF SAVED: ${OUT_PDF} (${(stat.size / 1024 / 1024).toFixed(2)} MB)`);
}

main().catch(err => { console.error(err); process.exit(1); });
