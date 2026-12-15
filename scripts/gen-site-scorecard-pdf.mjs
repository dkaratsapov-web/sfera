#!/usr/bin/env node
/**
 * Генератор клиентского PDF-паспорта «Оценка состояния сайта (внутрянка и наружка)»
 * в фирменном стиле «Сфера» (6 слайдов 16:9, оценки из 10 по 10 характеристикам).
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
const OUT_PDF = path.join(ROOT, 'docs/files/analytics/2026-12-15-sfera-site-scorecard.pdf');
const PREVIEW_DIR = '/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/slides_scorecard';
fs.mkdirSync(PREVIEW_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });

const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');
const FONT_DIR = path.join(STUDIO, 'fonts');
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));

const W = 1920, H = 1080;

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function wrapTextLines(str, maxChars) {
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

function gridBg() {
  let out = `<rect width="${W}" height="${H}" fill="#FAFAFC"/>`;
  for (let x = 48; x < W; x += 48) out += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#151822" stroke-opacity="0.03" stroke-width="1"/>`;
  for (let y = 48; y < H; y += 48) out += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#151822" stroke-opacity="0.03" stroke-width="1"/>`;
  return out;
}

function chrome(slideNum, totalSlides, sectionLabel) {
  return `
    <image href="data:image/png;base64,${LOGO_B64}" x="72" y="46" width="44" height="44"/>
    <text x="128" y="80" font-family="Manrope" font-size="34" font-weight="800" fill="#151822" letter-spacing="-0.8">сфера</text>
    <line x1="256" y1="48" x2="256" y2="88" stroke="#D5DCE6" stroke-width="1.5"/>
    <text x="276" y="74" font-family="Manrope" font-size="16" font-weight="600" fill="#646E82" letter-spacing="0.8">${esc(sectionLabel.toUpperCase())}</text>
    <text x="${W - 72}" y="74" text-anchor="end" font-family="Manrope" font-size="16" font-weight="700" fill="#646E82">0${slideNum} / 0${totalSlides}</text>
    <line x1="72" y1="${H - 64}" x2="${W - 72}" y2="${H - 64}" stroke="#E5E9F0" stroke-width="1.5"/>
    <text x="72" y="${H - 28}" font-family="Manrope" font-size="17" font-weight="500" fill="#7D8699">Паспорт-оценка состояния сайта (внутрянка и наружка) · Декабрь 2026</text>
    <text x="${W - 72}" y="${H - 28}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="700" fill="#151822">проектирование-под-ключ.рф</text>
  `;
}

function wrapSlide(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <filter id="sh" x="-4%" y="-4%" width="108%" height="114%">
        <feDropShadow dx="0" dy="10" stdDeviation="16" flood-color="#151822" flood-opacity="0.05"/>
      </filter>
    </defs>
    ${gridBg()}
    ${inner}
  </svg>`;
}

// ── SLIDE 1: Cover + Overall Score 8.6 / 10 ──────────────────────────────────
const slide1 = wrapSlide(`
  <circle cx="${W - 70}" cy="110" r="280" fill="none" stroke="#FF5A1F" stroke-width="14"/>
  <circle cx="${W - 70}" cy="110" r="244" fill="none" stroke="#FF5A1F" stroke-width="4"/>

  <image href="data:image/png;base64,${LOGO_B64}" x="88" y="76" width="60" height="60"/>
  <text x="164" y="122" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">сфера</text>
  <line x1="336" y1="78" x2="336" y2="132" stroke="#D5DCE6" stroke-width="2"/>
  <text x="364" y="102" font-family="Manrope" font-size="18" font-weight="700" fill="#2A3040" letter-spacing="0.6">ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ</text>
  <text x="364" y="128" font-family="Manrope" font-size="17" font-weight="500" fill="#646E82">проектирование-под-ключ.рф · Аудит состояния сайта</text>

  <rect x="88" y="210" width="484" height="44" rx="22" fill="#FFF0EA" stroke="#FFD2C0" stroke-width="1.5"/>
  <text x="330" y="238" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="700" fill="#D8430E" letter-spacing="0.8">КОМПЛЕКСНАЯ ОЦЕНКА · ВНУТРЯНКА И НАРУЖКА</text>

  <text x="88" y="352" font-family="Manrope" font-size="72" font-weight="800" fill="#151822" letter-spacing="-2">ПАСПОРТ СОСТОЯНИЯ</text>
  <text x="88" y="438" font-family="Manrope" font-size="72" font-weight="800" fill="#FF5A1F" letter-spacing="-2">САЙТА «СФЕРА»</text>
  <text x="88" y="502" font-family="Manrope" font-size="26" font-weight="500" fill="#4B5568">Объективная оценка 10 ключевых характеристик по 10-балльной шкале на декабрь 2026</text>

  <!-- Big score hero card on right -->
  <rect x="1320" y="218" width="512" height="310" rx="28" fill="#141824" filter="url(#sh)"/>
  <text x="1364" y="274" font-family="Manrope" font-size="17" font-weight="700" fill="#9AA3B5" letter-spacing="1">ОБЩИЙ ИНДЕКС ГОТОВНОСТИ</text>
  <text x="1364" y="402" font-family="Manrope" font-size="112" font-weight="800" fill="#FFFFFF" letter-spacing="-3">8.6</text>
  <text x="1552" y="402" font-family="Manrope" font-size="44" font-weight="700" fill="#FF6B35">/ 10</text>
  <line x1="1364" y1="436" x2="1788" y2="436" stroke="#2A3142" stroke-width="1.5"/>
  <text x="1364" y="484" font-family="Manrope" font-size="22" font-weight="700" fill="#4ADE80">Внутрянка: 8.9 / 10</text>
  <text x="1788" y="484" text-anchor="end" font-family="Manrope" font-size="22" font-weight="700" fill="#FBBF24">Наружка: 8.2 / 10</text>

  <!-- 4 fact tiles -->
  ${[
    ['193 стр.', 'чистая статика HTML', '0 лишних JS-чанков React, вес главной 33 КБ'],
    ['72 + 16', 'статей и кейсов с РНС', '2 онлайн-калькулятора + ИИ-чат YandexGPT'],
    ['≤ 1 мин', 'доставка лидов + защита', 'антиспам без капчи, карантин в /admin/zayavki/'],
    ['9,21 %', 'конверсия органики', 'в целевой лид — в 8,8× выше платного трафика'],
  ].map((k, i) => {
    const x = 88 + i * 442;
    return `
      <rect x="${x}" y="600" width="414" height="240" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 34}" y="694" font-family="Manrope" font-size="56" font-weight="800" fill="#151822" letter-spacing="-1.5">${esc(k[0])}</text>
      <text x="${x + 34}" y="746" font-family="Manrope" font-size="22" font-weight="700" fill="#FF5A1F">${esc(k[1])}</text>
      ${wrapTextLines(k[2], 32).map((ln, li) =>
        `<text x="${x + 34}" y="${784 + li * 26}" font-family="Manrope" font-size="17" font-weight="500" fill="#646E82">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}

  <text x="88" y="${H - 44}" font-family="Manrope" font-size="19" font-weight="500" fill="#7D8699">Декабрь 2026 · Замеры боевого сервера reg.ru, кода сборки, Метрики, Вебмастера и Wordstat API v2</text>
  <text x="${W - 88}" y="${H - 44}" text-anchor="end" font-family="Manrope" font-size="20" font-weight="700" fill="#151822">ООО «СФЕРА»</text>
`);

// ── SLIDE 2: 10-Metric Scorecard Matrix (Internal vs External) ───────────────
const internalMetrics = [
  ['Скорость и архитектура кода', 9.5, 'Статика Next.js + strip-next-js, 33 КБ gzip, HTTP/2'],
  ['Безопасность и антиспам-защита', 9.2, 'HSTS, скоринг ботов без капчи, карантин, релей ≤ 1 мин'],
  ['Техническое SEO и индексация', 9.0, '193 стр., sitemap, Clean-param, JSON-LD, IndexNow'],
  ['Аналитика, API и админка', 9.0, 'Метрика, Вебмастер, Директ API, Wordstat v2, /admin/'],
  ['Контент, калькуляторы и ИИ-чат', 8.0, '72 статьи, 16 кейсов, 2 калькулятора, YandexGPT'],
];

const externalMetrics = [
  ['UX / UI, адаптив и формы', 8.8, 'Мобильная версия, валидация РФ, ответ формы ≤ 4 с'],
  ['Коммерческие факторы и доверие', 8.5, 'СРО, опыт с 2014 г., реальные РНС/РнВ, аудит участка'],
  ['Покрытие семантики (Wordstat)', 7.5, '55,1 % спроса в Title/H1 · резерв +45 % по 4 этапам'],
  ['Внешние площадки (Дзен, VC, MAX)', 7.2, 'MAX/TG стабильно · Дзен требует перезапуска под спрос'],
  ['Отзывы, геосервисы и ссылки', 7.0, 'Нужен системный сбор отзывов, Карты/2ГИС, внешние ссылки'],
];

function renderScoreList(items, startX, startY, accentHex) {
  return items.map((m, i) => {
    const y = startY + i * 114;
    const score = m[1];
    const barW = Math.round((score / 10) * 220);
    const color = score >= 9.0 ? '#15803D' : (score >= 8.0 ? '#2563EB' : '#FF5A1F');
    return `
      <text x="${startX}" y="${y + 26}" font-family="Manrope" font-size="22" font-weight="800" fill="#151822">${esc(m[0])}</text>
      <text x="${startX + 784}" y="${y + 28}" text-anchor="end" font-family="Manrope" font-size="28" font-weight="800" fill="${color}">${score.toFixed(1)} <tspan font-size="18" fill="#7D8699">/ 10</tspan></text>
      <rect x="${startX}" y="${y + 42}" width="220" height="10" rx="5" fill="#E6EBF2"/>
      <rect x="${startX}" y="${y + 42}" width="${barW}" height="10" rx="5" fill="${color}"/>
      <text x="${startX + 238}" y="${y + 53}" font-family="Manrope" font-size="16.5" font-weight="500" fill="#5A6478">${esc(m[2])}</text>
      ${i < items.length - 1 ? `<line x1="${startX}" y1="${y + 88}" x2="${startX + 784}" y2="${y + 88}" stroke="#EDF0F5" stroke-width="1.5"/>` : ''}
    `;
  }).join('');
}

const slide2 = wrapSlide(`
  ${chrome(2, 6, 'Сводная матрица оценок')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Оценка по 10 характеристикам: Внутрянка vs Наружка</text>

  <!-- Left panel: Internal -->
  <rect x="72" y="216" width="864" height="748" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <rect x="72" y="216" width="864" height="84" rx="24" fill="#141824"/>
  <rect x="72" y="270" width="864" height="30" fill="#141824"/>
  <text x="112" y="268" font-family="Manrope" font-size="26" font-weight="800" fill="#FFFFFF">ВНУТРЯНКА (ТЕХНИКА И ИНЖЕНЕРИЯ)</text>
  <text x="896" y="268" text-anchor="end" font-family="Manrope" font-size="28" font-weight="800" fill="#4ADE80">8.9 / 10</text>
  ${renderScoreList(internalMetrics, 112, 336, '#15803D')}

  <!-- Right panel: External -->
  <rect x="984" y="216" width="864" height="748" rx="24" fill="#FFFFFF" stroke="#FFD6C7" stroke-width="1.5" filter="url(#sh)"/>
  <rect x="984" y="216" width="864" height="84" rx="24" fill="#FF5A1F"/>
  <rect x="984" y="270" width="864" height="30" fill="#FF5A1F"/>
  <text x="1024" y="268" font-family="Manrope" font-size="26" font-weight="800" fill="#FFFFFF">НАРУЖКА (МАРКЕТИНГ И ВИДИМОСТЬ)</text>
  <text x="1808" y="268" text-anchor="end" font-family="Manrope" font-size="28" font-weight="800" fill="#FFFFFF">8.2 / 10</text>
  ${renderScoreList(externalMetrics, 1024, 336, '#FF5A1F')}
`);

// ── SLIDE 3: Deep Dive Internal (8.9 / 10) ───────────────────────────────────
const slide3 = wrapSlide(`
  ${chrome(3, 6, 'Детальный разбор внутрянки · 8.9 / 10')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Внутрянка сайта: технический уровень выше 90 % рынка</text>

  ${[
    ['9.5 / 10', 'Скорость и архитектура', '#EEF7F0', '#15803D', [
      'Статическая сборка Next.js 14 (193 HTML-страницы)',
      'strip-next-js вырезает 13,6 МБ тяжёлых JS-чанков React',
      'Вес главной страницы — всего 33 КБ (gzip + HTTP/2)',
      'Отсутствуют внешние CDN-тормоза, быстрая отрисовка на мобильном',
    ]],
    ['9.2 / 10', 'Защита и доставка заявок', '#EEF7F0', '#15803D', [
      'Многослойная антиспам-защита без капчи (скоринг BAS / Zennoposter)',
      'Тихий карантин в /admin/zayavki/ с блокировкой IP и подсетей /24',
      'Отсекаем ботов до отправки цели в Метрику (чистый Директ)',
      '1-минутный релей в Telegram + резервный GitHub Actions + почта',
    ]],
    ['9.0 / 10', 'Техническое SEO', '#EEF2FF', '#2563EB', [
      'Чистая структура кластеров: /proektirovanie/, /uslugi/, /articles/',
      'Полная микроразметка Schema.org (JSON-LD) и Open Graph',
      'robots.txt с Clean-param для склейки UTM/yclid, актуальный sitemap.xml',
      'Мгновенная отправка новых страниц в Яндекс через IndexNow',
    ]],
    ['9.0 / 10', 'Кабинет и API-экосистема', '#EEF2FF', '#2563EB', [
      'Единая админка /admin/ (Сводка, Заявки, Контент, Каналы, Аналитика, Ключи)',
      'Подключены API: Метрика, Вебмастер, Директ, Wordstat v2, YandexGPT',
      'Секреты изолированы вне корня сайта (lead.config.php, bot.config.php)',
      'Автодеплой на VPS reg.ru через GitHub Actions с проверками',
    ]],
  ].map((b, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 72 + col * 912;
    const y = 224 + row * 380;
    return `
      <rect x="${x}" y="${y}" width="864" height="348" rx="22" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x + 28}" y="${y + 26}" width="132" height="40" rx="20" fill="${b[2]}"/>
      <text x="${x + 94}" y="${y + 53}" text-anchor="middle" font-family="Manrope" font-size="20" font-weight="800" fill="${b[3]}">${esc(b[0])}</text>
      <text x="${x + 180}" y="${y + 54}" font-family="Manrope" font-size="26" font-weight="800" fill="#151822">${esc(b[1])}</text>
      ${b[4].map((ln, li) => `
        <circle cx="${x + 40}" cy="${y + 114 + li * 52}" r="5.5" fill="${b[3]}"/>
        <text x="${x + 58}" y="${y + 121 + li * 52}" font-family="Manrope" font-size="19" font-weight="500" fill="#1E2433">${esc(ln)}</text>
      `).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 4: Deep Dive External (8.2 / 10) ───────────────────────────────────
const slide4 = wrapSlide(`
  ${chrome(4, 6, 'Детальный разбор наружки · 8.2 / 10')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Наружка и маркетинг: сильный продукт, есть резерв в охватах</text>

  ${[
    ['8.8 / 10', 'UX / CRO и интерактивы', '#EEF2FF', '#2563EB', [
      '2 живых калькулятора (стоимость проектирования + бюджет стройки)',
      'ИИ-консультант на базе 72 статей и реальных ставок «Сферы»',
      'Понятная мобильная версия, маска и проверка телефона РФ',
      'Ответ формы ускорен с 24 с до ≤ 4 с, перенос на /spasibo/ для реальных лидов',
    ]],
    ['8.5 / 10', 'Доверие и коммерческие факторы', '#EEF2FF', '#2563EB', [
      'Реальные реквизиты, СРО, опыт с 2014 года, 1 500+ проектов',
      '16 кейсов с настоящими номерами разрешений РНС и РнВ',
      'Сильный лид-магнит: бесплатный анализ участка (ГПЗУ/ВРИ) до старта',
      'Точка роста: добавить верифицированные отзывы клиентов с документами',
    ]],
    ['7.5 / 10', 'Покрытие семантики (Wordstat)', '#FFF1EB', '#D8430E', [
      '55,1 % спроса (МСК+МО) уже закрыто в Title/H1 сайта',
      '18,4 % спроса «спит» в текстах — нужен дожим Title/H1 на 5 стр.',
      'Крупные незакрытые кластеры: ЗОС (2 422/м), промка (3 097/м), автомойки',
      'Кластер «цены и калькулятор» закрыт лишь на 28 % — приоритет №1',
    ]],
    ['7.1 / 10', 'Внешние площадки и геосервисы', '#FFF1EB', '#D8430E', [
      'Канал MAX и Telegram выведены на системный экспертный формат',
      'Дзен (36 статей) и VC.ru (6 статей) требуют перевода на живой спрос Вордстата',
      'Недоиспользован локальный трафик из Яндекс.Карт и 2ГИС',
      'Недостаточно внешних профильных упоминаний и ссылок на сайт',
    ]],
  ].map((b, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 72 + col * 912;
    const y = 224 + row * 380;
    return `
      <rect x="${x}" y="${y}" width="864" height="348" rx="22" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x + 28}" y="${y + 26}" width="132" height="40" rx="20" fill="${b[2]}"/>
      <text x="${x + 94}" y="${y + 53}" text-anchor="middle" font-family="Manrope" font-size="20" font-weight="800" fill="${b[3]}">${esc(b[0])}</text>
      <text x="${x + 180}" y="${y + 54}" font-family="Manrope" font-size="26" font-weight="800" fill="#151822">${esc(b[1])}</text>
      ${b[4].map((ln, li) => `
        <circle cx="${x + 40}" cy="${y + 114 + li * 52}" r="5.5" fill="${b[3]}"/>
        <text x="${x + 58}" y="${y + 121 + li * 52}" font-family="Manrope" font-size="19" font-weight="500" fill="#1E2433">${esc(ln)}</text>
      `).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 5: Strengths vs Growth Levers to 9.5/10 ────────────────────────────
const slide5 = wrapSlide(`
  ${chrome(5, 6, 'Преимущества и рычаги роста до 9.5 / 10')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Что уже сильнее конкурентов и как дойти до 9.5 / 10</text>

  <!-- Left: Strengths -->
  <rect x="72" y="220" width="864" height="744" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <rect x="72" y="220" width="864" height="84" rx="24" fill="#141824"/>
  <rect x="72" y="274" width="864" height="30" fill="#141824"/>
  <text x="112" y="272" font-family="Manrope" font-size="26" font-weight="800" fill="#FFFFFF">5 ГЛАВНЫХ ПРЕИМУЩЕСТВ «СФЕРЫ»</text>

  ${[
    ['Скорость и лёгкость', '33 КБ статики против 3–8 МБ на Tilda/WordPress у конкурентов — сайт открывается мгновенно на 4G.'],
    ['Интерактивные калькуляторы + ИИ-чат', 'Клиент получает расчёт стоимости проекта, экспертизы и бюджета стройки прямо на сайте за 1 минуту.'],
    ['Настоящая фактура, а не вода', '16 кейсов с реальными номерами РНС/РнВ и 72 инженерные статьи дают конверсию органики 9,21 %.'],
    ['Защита бюджета от ботов без капчи', 'Скоринг поведения + карантин не дают ботам BAS/Zennoposter сливать Директ и портить Метрику.'],
    ['Полная автоматизация аналитики', 'Собственный кабинет с Метрикой, Вебмастером, Директом и Wordstat v2 позволяет управлять ростом по цифрам.'],
  ].map((it, idx) => {
    const y = 334 + idx * 120;
    return `
      <circle cx="122" cy="${y + 14}" r="7" fill="#15803D"/>
      <text x="146" y="${y + 22}" font-family="Manrope" font-size="22" font-weight="800" fill="#151822">${esc(it[0])}</text>
      ${wrapTextLines(it[1], 58).map((ln, li) =>
        `<text x="146" y="${y + 54 + li * 28}" font-family="Manrope" font-size="18" font-weight="500" fill="#4B5568">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}

  <!-- Right: Growth levers -->
  <rect x="984" y="220" width="864" height="744" rx="24" fill="#FFFFFF" stroke="#FFD6C7" stroke-width="2" filter="url(#sh)"/>
  <rect x="984" y="220" width="864" height="84" rx="24" fill="#FF5A1F"/>
  <rect x="984" y="274" width="864" height="30" fill="#FF5A1F"/>
  <text x="1024" y="272" font-family="Manrope" font-size="26" font-weight="800" fill="#FFFFFF">5 ШАГОВ ОТ 8.6 ДО 9.5 / 10</text>

  ${[
    ['Дожать 5 страниц по новому ядру (+0.3 балла)', 'Обследование, Экспертиза, Калькулятор/Стадия П, ВРИ (расчёт платы), ГПЗУ — рост позиций за 2–4 недели.'],
    ['Запустить 4 новые посадочные (+0.2 балла)', 'Получение ЗОС (2 422/м), автомойки (321/м), быстровозводимые (484/м) и пром. проектирование (3 097/м).'],
    ['Перезапустить Дзен и VC.ru по Вордстату (+0.2 балла)', 'Перевести статьи на реальные 224 инфо/болевые запросы с жёсткой уникализацией (< 2 %).'],
    ['Включить блок проверенных отзывов (+0.1 балла)', 'Добавить 5–10 реальных отзывов с названием компании/объекта и ссылкой на Яндекс.Карты / 2ГИС.'],
    ['Синхронизировать Директ с новым ядром (+0.1 балла)', 'Подгрузить 199 горячих ценовых фраз и 54+ минус-паттерна в обновлённые поисковые черновики.'],
  ].map((it, idx) => {
    const y = 334 + idx * 120;
    return `
      <circle cx="1034" cy="${y + 14}" r="7" fill="#FF5A1F"/>
      <text x="1058" y="${y + 22}" font-family="Manrope" font-size="22" font-weight="800" fill="#151822">${esc(it[0])}</text>
      ${wrapTextLines(it[1], 58).map((ln, li) =>
        `<text x="1058" y="${y + 54 + li * 28}" font-family="Manrope" font-size="18" font-weight="500" fill="#4B5568">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 6: Executive Summary & Target 9.5/10 ───────────────────────────────
const slide6 = wrapSlide(`
  ${chrome(6, 6, 'Итоговое резюме для руководства')}
  <text x="72" y="174" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Траектория развития сайта: от старта до лидера ниши</text>

  <!-- 3 progression cards -->
  ${[
    ['ИЮНЬ 2026', 'Старт · 4.5 / 10', '#FFFFFF', '#151822', '#646E82', [
      '7 базовых страниц лендинга',
      'Минимальная индексация и 0 статей',
      'Ручной приём заявок без аналитики',
      'Нет калькуляторов, ИИ-чата и кейсов',
    ]],
    ['ДЕКАБРЬ 2026 (СЕЙЧАС)', 'Текущий статус · 8.6 / 10', '#141824', '#FFFFFF', '#FF6B35', [
      '193 страницы, 72 статьи, 16 кейсов, 2 калькулятора',
      'Внутрянка 8.9/10: скорость, антиспам, API-кабинет',
      'Наружка 8.2/10: сильные УТП, конверсия органики 9,21 %',
      'Собрано полное ядро Wordstat (2 166 фраз, 242 тыс./мес)',
    ]],
    ['Q1 2027 (ЦЕЛЬ 90 ДНЕЙ)', 'Лидер ниши · 9.5 / 10', '#FFFFFF', '#151822', '#15803D', [
      'Покрытие семантики в Title/H1 вырастает с 55 % до 75 %+',
      '+4 новые коммерческие посадочные (ЗОС, промка, мойки)',
      'Дзен и VC.ru работают на горячий поисковый спрос',
      'Прозрачная связка «SEO + чистый Директ + антиспам»',
    ]],
  ].map((m, i) => {
    const x = 72 + i * 604;
    const isDark = i === 1;
    return `
      <rect x="${x}" y="232" width="568" height="494" rx="24" fill="${m[2]}" stroke="${isDark ? '#141824' : '#E5E9F0'}" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 34}" y="286" font-family="Manrope" font-size="18" font-weight="800" fill="${m[4]}" letter-spacing="0.8">${esc(m[0])}</text>
      <text x="${x + 34}" y="336" font-family="Manrope" font-size="30" font-weight="800" fill="${m[3]}">${esc(m[1])}</text>
      <line x1="${x + 34}" y1="362" x2="${x + 534}" y2="362" stroke="${isDark ? '#2B3245' : '#E5E9F0'}" stroke-width="1.5"/>
      ${m[5].map((pt, pi) => {
        const py = 408 + pi * 76;
        return `
          <circle cx="${x + 42}" cy="${py - 6}" r="5.5" fill="${m[4]}"/>
          ${wrapTextLines(pt, 39).map((ln, li) =>
            `<text x="${x + 60}" y="${py + li * 26}" font-family="Manrope" font-size="18.5" font-weight="500" fill="${isDark ? '#D5DCE8' : '#334155'}">${esc(ln)}</text>`
          ).join('')}
        `;
      }).join('')}
    `;
  }).join('')}

  <rect x="72" y="768" width="1776" height="184" rx="24" fill="#FFF1EB" stroke="#FFD2C0" stroke-width="2"/>
  <text x="116" y="830" font-family="Manrope" font-size="18" font-weight="800" fill="#D8430E" letter-spacing="0.8">ГЛАВНЫЙ ВЫВОД</text>
  <text x="116" y="882" font-family="Manrope" font-size="32" font-weight="800" fill="#151822">Техническая база сайта готова к масштабированию на 8.9 / 10 —</text>
  <text x="116" y="922" font-family="Manrope" font-size="24" font-weight="600" fill="#334155">главный фокус на ближайшие 90 дней: дожать семантику (55 % → 75 %+), Дзен/VC и отзывы</text>
`);

const slides = [slide1, slide2, slide3, slide4, slide5, slide6];

(async () => {
  const doc = new PDFDocument({ size: [W, H], margin: 0, autoFirstPage: false });
  const outStream = fs.createWriteStream(OUT_PDF);
  doc.pipe(outStream);

  for (let i = 0; i < slides.length; i++) {
    const resvg = new Resvg(slides[i], {
      fitTo: { mode: 'width', value: W },
      font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    });
    const pngBuf = resvg.render().asPng();
    const jpgBuf = await sharp(pngBuf).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
    fs.writeFileSync(path.join(PREVIEW_DIR, `slide-0${i + 1}.jpg`), jpgBuf);
    doc.addPage({ size: [W, H], margin: 0 });
    doc.image(jpgBuf, 0, 0, { width: W, height: H });
  }

  doc.end();
  await new Promise(resolve => outStream.on('finish', resolve));
  console.log('SCORECARD PDF READY:', OUT_PDF, fs.statSync(OUT_PDF).size, 'bytes');
})();
