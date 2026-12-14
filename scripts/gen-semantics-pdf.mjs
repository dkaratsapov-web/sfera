#!/usr/bin/env node
/**
 * Генератор клиентской PDF-презентации (7 слайдов 16:9) в фирменном стиле «Сфера»:
 * Аудит оптимизации сайта под новое семантическое ядро (2 166 фраз, 242 283 показов/мес)
 * и дорожная карта внедрения на 90 дней.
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
const OUT_PDF = path.join(ROOT, 'docs/files/semantics/2026-12-15-sfera-semantics-roadmap.pdf');
const PREVIEW_DIR = '/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/slides_sem';
fs.mkdirSync(PREVIEW_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });

const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');
const FONT_DIR = path.join(STUDIO, 'fonts');
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));

const W = 1920, H = 1080;

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
    <text x="72" y="${H - 28}" font-family="Manrope" font-size="17" font-weight="500" fill="#7D8699">Аудит семантического ядра и дорожная карта SEO · Декабрь 2026</text>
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

// ── SLIDE 1: Cover ───────────────────────────────────────────────────────────
const slide1 = wrapSlide(`
  <circle cx="${W - 70}" cy="110" r="280" fill="none" stroke="#FF5A1F" stroke-width="14"/>
  <circle cx="${W - 70}" cy="110" r="244" fill="none" stroke="#FF5A1F" stroke-width="4"/>

  <image href="data:image/png;base64,${LOGO_B64}" x="88" y="76" width="60" height="60"/>
  <text x="164" y="122" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">сфера</text>
  <line x1="336" y1="78" x2="336" y2="132" stroke="#D5DCE6" stroke-width="2"/>
  <text x="364" y="102" font-family="Manrope" font-size="18" font-weight="700" fill="#2A3040" letter-spacing="0.6">ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ</text>
  <text x="364" y="128" font-family="Manrope" font-size="17" font-weight="500" fill="#646E82">проектирование-под-ключ.рф · Москва, МО и Тверь</text>

  <rect x="88" y="218" width="376" height="44" rx="22" fill="#FFF0EA" stroke="#FFD2C0" stroke-width="1.5"/>
  <text x="276" y="246" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="700" fill="#D8430E" letter-spacing="0.8">WORDSTAT API V2 · АУДИТ И ПЛАН РОСТА</text>

  <text x="88" y="362" font-family="Manrope" font-size="76" font-weight="800" fill="#151822" letter-spacing="-2">СЕМАНТИЧЕСКОЕ ЯДРО</text>
  <text x="88" y="452" font-family="Manrope" font-size="76" font-weight="800" fill="#FF5A1F" letter-spacing="-2">И ДОРОЖНАЯ КАРТА SEO</text>
  <text x="88" y="520" font-family="Manrope" font-size="28" font-weight="500" fill="#4B5568">Насколько сайт уже оптимизирован под реальный спрос и как забрать ещё +45 % трафика за 90 дней</text>

  <!-- 4 KPI tiles -->
  ${[
    ['2 166', 'чистых запросов в ядре', '11 бизнес-кластеров (от 5/мес)'],
    ['242 283', 'показов в месяц', 'Москва + МО (+ срез по Твери)'],
    ['55,1 %', 'спроса уже в Title/H1', 'просканировано 193 страницы сайта'],
    ['4 этапа', 'план на 90 дней', 'SEO + Директ + Дзен + VC.ru'],
  ].map((k, i) => {
    const x = 88 + i * 442;
    const isDark = i === 3;
    return `
      <rect x="${x}" y="610" width="414" height="236" rx="24" fill="${isDark ? '#141824' : '#FFFFFF'}" stroke="${isDark ? '#141824' : '#E5E9F0'}" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 34}" y="704" font-family="Manrope" font-size="60" font-weight="800" fill="${isDark ? '#FF6B35' : '#151822'}" letter-spacing="-1.5">${esc(k[0])}</text>
      <text x="${x + 34}" y="756" font-family="Manrope" font-size="22" font-weight="700" fill="${isDark ? '#FFFFFF' : '#1E2433'}">${esc(k[1])}</text>
      <text x="${x + 34}" y="794" font-family="Manrope" font-size="18" font-weight="500" fill="${isDark ? '#9AA3B5' : '#646E82'}">${esc(k[2])}</text>
    `;
  }).join('')}

  <text x="88" y="${H - 44}" font-family="Manrope" font-size="19" font-weight="500" fill="#7D8699">Декабрь 2026 · Данные: Яндекс.Вордстат (Yandex Cloud Search API v2) и аудит HTML-сборки сайта</text>
  <text x="${W - 88}" y="${H - 44}" text-anchor="end" font-family="Manrope" font-size="20" font-weight="700" fill="#151822">ООО «СФЕРА»</text>
`);

// ── SLIDE 2: Current Optimization ────────────────────────────────────────────
const slide2 = wrapSlide(`
  ${chrome(2, 7, 'Текущая оптимизация сайта')}
  <text x="72" y="176" font-family="Manrope" font-size="50" font-weight="800" fill="#151822" letter-spacing="-1">Оптимизация сайта под новое ядро: 55 % уже в работе</text>
  <text x="72" y="220" font-family="Manrope" font-size="23" font-weight="500" fill="#5A6478">Сравнение всех 193 страниц сайта с 2 166 запросами из Wordstat (суммарный спрос 242 283 показов/мес)</text>

  <!-- Big stacked progress bar card -->
  <rect x="72" y="264" width="1776" height="230" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <text x="112" y="316" font-family="Manrope" font-size="18" font-weight="700" fill="#646E82" letter-spacing="0.8">РАСПРЕДЕЛЕНИЕ ПОИСКОВОГО СПРОСА (242 283 ПОКАЗОВ / МЕС)</text>

  <!-- Bar segments: total width 1696px -->
  <!-- 26.3% = 446, 28.8% = 488, 18.4% = 312, 26.5% = 450 -->
  <rect x="112" y="344" width="446" height="58" rx="12" fill="#15803D"/>
  <text x="335" y="381" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">26,3 %</text>

  <rect x="564" y="344" width="482" height="58" rx="12" fill="#2563EB"/>
  <text x="805" y="381" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">28,8 %</text>

  <rect x="1052" y="344" width="308" height="58" rx="12" fill="#F59E0B"/>
  <text x="1206" y="381" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">18,4 %</text>

  <rect x="1366" y="344" width="442" height="58" rx="12" fill="#FF5A1F"/>
  <text x="1587" y="381" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">26,5 %</text>

  <!-- Legend row -->
  ${[
    ['#15803D', 'В Title/H1 целевой страницы', '102 ВЧ-фразы · 63 720 показов'],
    ['#2563EB', 'В Title/H1 других страниц', '848 фраз · 69 777 показов'],
    ['#F59E0B', 'Только в тексте (нет в H1)', '363 фразы · 44 580 показов'],
    ['#FF5A1F', 'Прямые пробелы (точки роста)', '853 фразы · 64 206 показов'],
  ].map((l, i) => {
    const lx = 112 + i * 432;
    return `
      <circle cx="${lx + 8}" cy="436" r="7" fill="${l[0]}"/>
      <text x="${lx + 24}" y="443" font-family="Manrope" font-size="19" font-weight="700" fill="#151822">${esc(l[1])}</text>
      <text x="${lx + 24}" y="470" font-family="Manrope" font-size="16" font-weight="500" fill="#646E82">${esc(l[2])}</text>
    `;
  }).join('')}

  <!-- 3 takeaway cards -->
  ${[
    ['01 · КРЕПКИЙ ФУНДАМЕНТ', '55,1 % спроса уже закрыто', 'Базовые коммерческие разделы (/proektirovanie/, /uslugi/, /razreshenie-na-stroitelstvo/) уже охватывают большую часть ВЧ-спроса. Сайт не нужно переделывать с нуля.', '#EEF7F0', '#15803D'],
    ['02 · БЫСТРЫЕ ПОБЕДЫ (+18,4 %)', '363 фразы «спят» в текстах', 'Запросы уже упоминаются на страницах, но не вынесены в Title, H1 и H2. Точечная правка мета-тегов на 5 страницах даст рост позиций за 2–4 недели.', '#FEF9E7', '#B45309'],
    ['03 · ГЛАВНЫЙ РЕЗЕРВ (+26,5 %)', 'Нет 4 «денежных» посадочных', 'Самый крупный коммерческий спрос без отдельных страниц: получение ЗОС (2 422/мес), промышленное проектирование (3 097/мес), автомойки и быстровозводимые здания.', '#FFF1EB', '#D8430E'],
  ].map((c, i) => {
    const x = 72 + i * 604;
    return `
      <rect x="${x}" y="534" width="568" height="420" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x + 32}" y="566" width="310" height="36" rx="18" fill="${c[3]}"/>
      <text x="${x + 48}" y="590" font-family="Manrope" font-size="14" font-weight="800" fill="${c[4]}" letter-spacing="0.6">${esc(c[0])}</text>
      <text x="${x + 32}" y="656" font-family="Manrope" font-size="30" font-weight="800" fill="#151822">${esc(c[1])}</text>
      ${wrapTextLines(c[2], 34).map((ln, li) =>
        `<text x="${x + 32}" y="${708 + li * 36}" font-family="Manrope" font-size="21" font-weight="500" fill="#4B5568">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}
`);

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

// ── SLIDE 3: 11 Clusters Coverage Table ──────────────────────────────────────
const clustersData = [
  ['01. Калькулятор и цены проектирования', 64, '2 819', '13', 28, 'Самый низкий % — приоритет №1'],
  ['02. Склады и логистика', 128, '4 575', '90', 48, 'Усилить склады металлоконструкций'],
  ['03. Ангары и быстровозводимые здания', 54, '2 178', '54', 39, 'Выделить быстровозводимые / сэндвич'],
  ['04. Производство, цеха и заводы', 307, '18 098', '377', 35, 'Усилить «промышленное проектирование»'],
  ['05. Магазины, ТЦ и торговые здания', 142, '5 516', '85', 41, 'Дожать коммерческие хвосты ритейла'],
  ['06. Автосервисы, СТО и автомойки', 65, '1 347', '57', 45, 'Создать страницу под автомойки (321/м)'],
  ['07. Офисы, АБК, отели, медцентры, спорт', 45, '2 327', '51', 62, 'Лучшее покрытие — добавить ФОК'],
  ['08. Разрешение на строительство и ввод', 328, '26 267', '274', 43, 'Создать /uslugi/poluchenie-zos/ (2 422/м)'],
  ['09. Изменение ВРИ, ГПЗУ и анализ участка', 168, '15 605', '278', 40, 'Блок «Расчёт платы за ВРИ» (705/м)'],
  ['10. Согласования, экспертиза, СЗЗ, АГО, ТУ', 554, '87 157', '1 787', 47, 'Негос. экспертиза и ПСД (2 090+/м)'],
  ['11. Реконструкция, самострой, обследование', 311, '76 394', '21', 50, 'Дожать «тех. обследование сооружений»'],
];

const slide3 = wrapSlide(`
  ${chrome(3, 7, 'Анализ 11 бизнес-кластеров')}
  <text x="72" y="170" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">Покрытие нового ядра по 11 направлениям «Сферы»</text>

  <rect x="72" y="206" width="1776" height="768" rx="22" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <!-- Table header -->
  <rect x="72" y="206" width="1776" height="56" rx="22" fill="#141824"/>
  <rect x="72" y="236" width="1776" height="26" fill="#141824"/>
  <text x="104" y="242" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">КЛАСТЕР</text>
  <text x="640" y="242" text-anchor="end" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">ФРАЗ</text>
  <text x="805" y="242" text-anchor="end" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">МСК + МО</text>
  <text x="935" y="242" text-anchor="end" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">ТВЕРЬ</text>
  <text x="1000" y="242" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">В TITLE/H1</text>
  <text x="1310" y="242" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">ГЛАВНАЯ ТОЧКА РОСТА</text>

  ${clustersData.map((row, idx) => {
    const y = 262 + idx * 64;
    const bg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
    const pct = row[4];
    const barColor = pct < 38 ? '#FF5A1F' : (pct < 50 ? '#F59E0B' : '#15803D');
    const barW = Math.round((pct / 100) * 180);
    return `
      <rect x="73" y="${y}" width="1774" height="63" fill="${bg}"/>
      <line x1="73" y1="${y + 63}" x2="1847" y2="${y + 63}" stroke="#EDF0F5" stroke-width="1"/>
      <text x="104" y="${y + 39}" font-family="Manrope" font-size="19" font-weight="700" fill="#151822">${esc(row[0])}</text>
      <text x="640" y="${y + 39}" text-anchor="end" font-family="Manrope" font-size="19" font-weight="600" fill="#334155">${row[1]}</text>
      <text x="805" y="${y + 39}" text-anchor="end" font-family="Manrope" font-size="19" font-weight="700" fill="#151822">${esc(row[2])}</text>
      <text x="935" y="${y + 39}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="500" fill="#646E82">${esc(row[3])}</text>
      <rect x="1000" y="${y + 25}" width="180" height="14" rx="7" fill="#E6EBF2"/>
      <rect x="1000" y="${y + 25}" width="${barW}" height="14" rx="7" fill="${barColor}"/>
      <text x="1194" y="${y + 39}" font-family="Manrope" font-size="18" font-weight="800" fill="${barColor}">${pct} %</text>
      <text x="1310" y="${y + 39}" font-family="Manrope" font-size="18" font-weight="500" fill="#334155">${esc(row[5])}</text>
    `;
  }).join('')}
`);

// ── SLIDE 4: Top-6 Money Gaps ────────────────────────────────────────────────
const gaps = [
  ['01', 'Получение ЗОС', '2 422 / мес', 'Новая стр. /uslugi/poluchenie-zos/', '«получение зос» (1 134), «документы для зос» (140). Обязательно для ввода зданий > 1 500 м². Сейчас отдельной посадочной нет.'],
  ['02', 'Техническое обследование', '5 600+ / мес', 'Дожим /uslugi/obsledovanie-zdaniy/', '«техническое обследование зданий и сооружений» (3 218), «обследование тех. состояния» (2 407). Нужно вывести в Title и H1.'],
  ['03', 'Промышленное проектирование', '3 097 / мес', 'Усиление /proektirovanie/proizvodstva/', '«проектирование промышленных предприятий» (239), «пищевое производство» (107). Высокий средний чек сделки.'],
  ['04', 'Экспертиза ПСД и негос.', '2 090+ / мес', 'Дожим /uslugi/ekspertiza/', '«проведение экспертизы ПД» (1 750), «экспертиза ПСД» (1 105), «негосударственная экспертиза цена» (63).'],
  ['05', 'Цены ПД и расчёт платы ВРИ', '1 875 / мес', 'Калькулятор + /uslugi/izmenenie-vri/', 'Кластер 01 закрыт лишь на 28 %. Горячие запросы «цена проектной документации» (454) и «расчёт платы за ВРИ» (705).'],
  ['06', 'Автомойки и быстровозводимые', '805 / мес', '2 новые посадочные в /proektirovanie/', '«автомойки и мойки самообслуживания» (321/мес) и «быстровозводимые / металлоконструкции / сэндвич» (484/мес).'],
];

const slide4 = wrapSlide(`
  ${chrome(4, 7, 'Главные коммерческие пробелы')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Топ-6 «денежных» пробелов: где трафик лежит прямо сейчас</text>
  <text x="72" y="214" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">Высокомаржинальные коммерческие направления с подтверждённым спросом в Москве и МО</text>

  ${gaps.map((g, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 72 + col * 604;
    const y = 258 + row * 356;
    return `
      <rect x="${x}" y="${y}" width="568" height="324" rx="22" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x + 28}" y="${y + 28}" width="52" height="34" rx="10" fill="#141824"/>
      <text x="${x + 54}" y="${y + 51}" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="800" fill="#FFFFFF">${g[0]}</text>
      <rect x="${x + 372}" y="${y + 28}" width="168" height="34" rx="17" fill="#FFF0EA"/>
      <text x="${x + 456}" y="${y + 51}" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="800" fill="#D8430E">${esc(g[2])}</text>

      <text x="${x + 28}" y="${y + 108}" font-family="Manrope" font-size="27" font-weight="800" fill="#151822">${esc(g[1])}</text>
      <text x="${x + 28}" y="${y + 144}" font-family="Manrope" font-size="17" font-weight="700" fill="#2563EB">${esc(g[3])}</text>
      ${wrapTextLines(g[4], 42).map((ln, li) =>
        `<text x="${x + 28}" y="${y + 190 + li * 30}" font-family="Manrope" font-size="18" font-weight="500" fill="#4B5568">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 5: Roadmap Stages 1 & 2 ────────────────────────────────────────────
const slide5 = wrapSlide(`
  ${chrome(5, 7, 'Дорожная карта · Месяц 1')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Этапы 1 и 2 (Недели 1–4): быстрый рост и новые посадочные</text>

  <!-- Stage 1 -->
  <rect x="72" y="220" width="864" height="744" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <rect x="72" y="220" width="864" height="86" rx="24" fill="#141824"/>
  <rect x="72" y="276" width="864" height="30" fill="#141824"/>
  <text x="112" y="274" font-family="Manrope" font-size="28" font-weight="800" fill="#FFFFFF">ЭТАП 1 · НЕДЕЛИ 1–2: БЫСТРЫЕ ПОБЕДЫ</text>
  <text x="896" y="272" text-anchor="end" font-family="Manrope" font-size="18" font-weight="700" fill="#FF6B35">+18 % СПРОСА</text>

  ${[
    ['/uslugi/obsledovanie-zdaniy/', 'Вывести в Title/H1 «Техническое обследование зданий и сооружений» и «обследование технического состояния» (+8 000/мес).'],
    ['/uslugi/ekspertiza/', 'Расширить мета-теги и FAQ под «проведение государственной и негосударственной экспертизы ПСД», цены и сроки.'],
    ['/kalkulyator-proektirovaniya/ + Стадия П', 'Вшить ценовые запросы «цена проектной документации», «стоимость ПСД» (поднять кластер 01 с 28 % до 75 %+).'],
    ['/uslugi/izmenenie-vri/', 'Добавить блок и H2 «Расчёт платы за изменение ВРИ в Московской области» (+705 горячих запросов/мес).'],
    ['/uslugi/gpzu/', 'Добавить коммерческие ключи «помощь в получении ГПЗУ» и «проверка ГПЗУ перед покупкой участка».'],
  ].map((it, idx) => {
    const y = 336 + idx * 120;
    return `
      <circle cx="122" cy="${y + 14}" r="7" fill="#FF5A1F"/>
      <text x="146" y="${y + 22}" font-family="Manrope" font-size="22" font-weight="800" fill="#151822">${esc(it[0])}</text>
      ${wrapTextLines(it[1], 58).map((ln, li) =>
        `<text x="146" y="${y + 54 + li * 28}" font-family="Manrope" font-size="18" font-weight="500" fill="#4B5568">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}

  <!-- Stage 2 -->
  <rect x="984" y="220" width="864" height="744" rx="24" fill="#FFFFFF" stroke="#FFD6C7" stroke-width="2" filter="url(#sh)"/>
  <rect x="984" y="220" width="864" height="86" rx="24" fill="#FF5A1F"/>
  <rect x="984" y="276" width="864" height="30" fill="#FF5A1F"/>
  <text x="1024" y="274" font-family="Manrope" font-size="28" font-weight="800" fill="#FFFFFF">ЭТАП 2 · НЕДЕЛИ 3–4: НОВЫЕ ПОСАДОЧНЫЕ</text>
  <text x="1808" y="272" text-anchor="end" font-family="Manrope" font-size="18" font-weight="700" fill="#FFFFFF">+6 300 / МЕС</text>

  ${[
    ['/uslugi/poluchenie-zos/', 'Новая услуга: получение ЗОС в Главгосстройнадзоре МО и Москве (спрос 2 422/мес, чек высокий).'],
    ['/proektirovanie/avtomoyki/', 'Новая страница: проектирование автомоек и моек самообслуживания (321/мес, очистные, СЗЗ, сети).'],
    ['/proektirovanie/bystrovozvodimyh-zdaniy/', 'Новая страница: быстровозводимые здания из металлоконструкций и сэндвич-панелей (484/мес).'],
    ['Усиление /proektirovanie/proizvodstva/', 'Расширение структуры и H1 под общий кластер «Промышленное проектирование предприятий» (3 097/мес).'],
    ['Приёмка seo-kontrol + IndexNow', 'Проверка уникальности (< 2 %), Schema.org, двусторонняя перелинковка и мгновенная отправка URL в Яндекс.'],
  ].map((it, idx) => {
    const y = 336 + idx * 120;
    return `
      <circle cx="1034" cy="${y + 14}" r="7" fill="#141824"/>
      <text x="1058" y="${y + 22}" font-family="Manrope" font-size="22" font-weight="800" fill="#151822">${esc(it[0])}</text>
      ${wrapTextLines(it[1], 58).map((ln, li) =>
        `<text x="1058" y="${y + 54 + li * 28}" font-family="Manrope" font-size="18" font-weight="500" fill="#4B5568">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 6: Stages 3 & 4 (Articles, Dzen, VC, Direct) ───────────────────────
const slide6 = wrapSlide(`
  ${chrome(6, 7, 'Дорожная карта · Месяцы 2–3')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Этапы 3 и 4: работа ядра сразу на 4 канала привлечения</text>

  ${[
    ['СТАТЬИ НА САЙТ (/articles/)', 'Месяц 2 · 6 новых гайдов', '#EEF7F0', '#15803D', [
      'Как получить ЗОС в МО: документы и чек-лист',
      'Расчёт платы за изменение ВРИ в МО',
      'Гос. vs негос. экспертиза ПСД: сроки и цена',
      'Пищевое производство: СанПиН и ХАССП',
      'Склады категорий А/Б: нормы и СТУ',
      '9 оснований отказа в РНС по ст. 51 ГрК РФ',
    ]],
    ['ЯНДЕКС ДЗЕН (ОРГАНИКА)', 'Месяц 2–3 · 3 статьи / нед', '#EEF2FF', '#3730A3', [
      'Опора на 224 инфо-запроса из Вордстата',
      'Темы с макс. спросом: ГПЗУ (891), РНС (846), ВРИ (2 744)',
      'Формат «ситуация + цифры + разбор ошибки»',
      'Строгая уникализация (< 2 % повторов с сайтом)',
      'Нативная перелинковка на калькулятор и услуги',
    ]],
    ['VC.RU (ЭКСПЕРТНЫЕ РАЗБОРЫ)', 'Месяц 2–3 · 2–3 кейса / мес', '#FEF3C7', '#B45309', [
      'Фокус на «болевые» запросы бизнеса (16+ кластеров)',
      'Отказ в РНС (138), легализация самостроя (72)',
      'Цена ПСД vs переделки на стройке и простои',
      'Подача от лица инженера без прямой рекламы',
      '1 справочная ссылка без UTM (правила площадки)',
    ]],
    ['ЯНДЕКС ДИРЕКТ И ТВЕРЬ', 'Месяц 3 · трафик и минусация', '#FFF1EB', '#D8430E', [
      '199 горячих ценовых фраз в поисковые черновики',
      'Отдельные группы: цена ПД, плата ВРИ, ЗОС',
      '54+ мусорных паттерна в общий список минус-слов',
      'Усиление тверских посадочных (срез Тверь 14)',
      'Контроль конверсий через новую защиту от ботов',
    ]],
  ].map((b, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 72 + col * 912;
    const y = 224 + row * 380;
    return `
      <rect x="${x}" y="${y}" width="864" height="348" rx="22" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x + 28}" y="${y + 26}" width="320" height="36" rx="18" fill="${b[2]}"/>
      <text x="${x + 44}" y="${y + 50}" font-family="Manrope" font-size="14" font-weight="800" fill="${b[3]}" letter-spacing="0.6">${esc(b[0])}</text>
      <text x="${x + 834}" y="${y + 50}" text-anchor="end" font-family="Manrope" font-size="17" font-weight="700" fill="#646E82">${esc(b[1])}</text>
      ${b[4].map((ln, li) => `
        <circle cx="${x + 40}" cy="${y + 102 + li * 40}" r="5" fill="${b[3]}"/>
        <text x="${x + 58}" y="${y + 109 + li * 40}" font-family="Manrope" font-size="19" font-weight="500" fill="#1E2433">${esc(ln)}</text>
      `).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 7: 90-Day Timeline & Expected Impact ───────────────────────────────
const slide7 = wrapSlide(`
  ${chrome(7, 7, 'Итоги и контрольные точки 30 / 60 / 90')}
  <text x="72" y="174" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Ожидаемый результат и контрольные точки за 90 дней</text>

  <!-- 3 milestone cards -->
  ${[
    ['30 ДНЕЙ', 'Месяц 1 · Быстрый эффект', '#141824', '#FFFFFF', '#FF6B35', [
      'Дожаты Title/H1/H2 на 5 ключевых страницах',
      'Запущены 4 новые коммерческие посадочные (ЗОС, автомойки, быстровозводимые, промка)',
      'Покрытие коммерческого ядра в Title/H1 растёт с 55 % до 75 %+',
      'Все обновлённые URL проиндексированы через IndexNow',
    ]],
    ['60 ДНЕЙ', 'Месяц 2 · Рост органики', '#FFFFFF', '#151822', '#2563EB', [
      'Опубликованы 6 глубоких статей на сайте с перелинковкой на услуги',
      'Дзен переведён на живые запросы Вордстата (12 статей за месяц)',
      'Вышли первые 2–3 экспертных разбора на VC.ru',
      'Рост показов и кликов по НЧ/СЧ-хвостам в Яндекс.Вебмастере',
    ]],
    ['90 ДНЕЙ', 'Месяц 3 · Заявки и масштаб', '#FFFFFF', '#151822', '#15803D', [
      'Горячие ценовые запросы и минусация синхронизированы с Директом',
      'Усилен региональный контур Твери и округов МО',
      'Устойчивый приток целевых заявок из органики + чистая аналитика без ботов',
      'Сезонное обновление частотности через Wordstat API (~3 ₽ за прогон)',
    ]],
  ].map((m, i) => {
    const x = 72 + i * 604;
    const isDark = i === 0;
    return `
      <rect x="${x}" y="230" width="568" height="494" rx="24" fill="${m[2]}" stroke="${isDark ? '#141824' : '#E5E9F0'}" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 34}" y="294" font-family="Manrope" font-size="40" font-weight="800" fill="${m[4]}">${esc(m[0])}</text>
      <text x="${x + 34}" y="334" font-family="Manrope" font-size="22" font-weight="700" fill="${m[3]}">${esc(m[1])}</text>
      <line x1="${x + 34}" y1="358" x2="${x + 534}" y2="358" stroke="${isDark ? '#2B3245' : '#E5E9F0'}" stroke-width="1.5"/>
      ${m[5].map((pt, pi) => {
        const py = 400 + pi * 78;
        return `
          <circle cx="${x + 42}" cy="${py - 6}" r="5.5" fill="${m[4]}"/>
          ${wrapTextLines(pt, 39).map((ln, li) =>
            `<text x="${x + 60}" y="${py + li * 26}" font-family="Manrope" font-size="18.5" font-weight="500" fill="${isDark ? '#D5DCE8' : '#334155'}">${esc(ln)}</text>`
          ).join('')}
        `;
      }).join('')}
    `;
  }).join('')}

  <!-- Bottom CTA / Summary banner -->
  <rect x="72" y="766" width="1776" height="186" rx="24" fill="#141824"/>
  <text x="116" y="832" font-family="Manrope" font-size="18" font-weight="700" fill="#FF6B35" letter-spacing="0.8">СЛЕДУЮЩИЙ ШАГ</text>
  <text x="116" y="886" font-family="Manrope" font-size="34" font-weight="800" fill="#FFFFFF">Запускаем Этап 1: дожимаем 5 приоритетных страниц уже на этой неделе</text>
  <text x="116" y="924" font-family="Manrope" font-size="20" font-weight="500" fill="#9AA3B5">Все 2 166 запросов доступны в Excel (2026-12-15-sfera-deep-semantics.xlsx) · Контроль позиций — через Вебмастер и Метрику</text>
`);

const slides = [slide1, slide2, slide3, slide4, slide5, slide6, slide7];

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
    const prevPath = path.join(PREVIEW_DIR, `slide-0${i + 1}.jpg`);
    fs.writeFileSync(prevPath, jpgBuf);
    doc.addPage({ size: [W, H], margin: 0 });
    doc.image(jpgBuf, 0, 0, { width: W, height: H });
  }

  doc.end();
  await new Promise(resolve => outStream.on('finish', resolve));
  console.log('PDF READY:', OUT_PDF, fs.statSync(OUT_PDF).size, 'bytes');
})();
