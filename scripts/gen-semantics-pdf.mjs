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
const OUT_PDF = path.join(ROOT, 'docs/files/semantics/2026-12-24-sfera-semantics-roadmap.pdf');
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
    <text x="72" y="${H - 28}" font-family="Manrope" font-size="17" font-weight="500" fill="#7D8699">Актуальный аудит семантического ядра и дорожная карта SEO · 24.12.2026</text>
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
  <text x="88" y="520" font-family="Manrope" font-size="28" font-weight="500" fill="#4B5568">Актуальный срез на 24.12.2026: покрытие выросло с 55,1 % до 79,2 % — этапы 1 и 2 выполнены</text>

  <!-- 4 KPI tiles -->
  ${[
    ['2 166', 'чистых запросов в ядре', '11 бизнес-кластеров (от 5/мес)'],
    ['242 283', 'показов в месяц', 'Москва + МО (+ срез по Твери)'],
    ['79,2 %', 'спроса уже в Title/H1', '206 страниц сайта (рост с 55,1 %)'],
    ['2 из 4', 'этапов уже закрыто', 'В работе: Директ, Дзен и VC.ru'],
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

  <text x="88" y="${H - 44}" font-family="Manrope" font-size="19" font-weight="500" fill="#7D8699">24 декабря 2026 · Данные: Яндекс.Вордстат (Yandex Cloud Search API v2) и аудит 206 страниц сайта</text>
  <text x="${W - 88}" y="${H - 44}" text-anchor="end" font-family="Manrope" font-size="20" font-weight="700" fill="#151822">ООО «СФЕРА»</text>
`);

// ── SLIDE 2: Current Optimization ────────────────────────────────────────────
const slide2 = wrapSlide(`
  ${chrome(2, 7, 'Актуальная оптимизация · 24.12.2026')}
  <text x="72" y="176" font-family="Manrope" font-size="50" font-weight="800" fill="#151822" letter-spacing="-1">Оптимизация сайта под ядро: 79,2 % уже в Title/H1</text>
  <text x="72" y="220" font-family="Manrope" font-size="23" font-weight="500" fill="#5A6478">Перерасчёт всех 206 страниц сайта после Этапов 1–2 против 2 166 запросов Wordstat (242 283 показов/мес)</text>

  <!-- Big stacked progress bar card -->
  <rect x="72" y="264" width="1776" height="230" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <text x="112" y="316" font-family="Manrope" font-size="18" font-weight="700" fill="#646E82" letter-spacing="0.8">РАСПРЕДЕЛЕНИЕ ПОИСКОВОГО СПРОСА НА 24.12.2026 (242 283 ПОКАЗОВ / МЕС)</text>

  <!-- Bar segments: total width 1696px: 79.2% = 1343, 20.4% = 340, 0.4% = 13 -->
  <rect x="112" y="344" width="1338" height="58" rx="12" fill="#15803D"/>
  <text x="781" y="381" text-anchor="middle" font-family="Manrope" font-size="24" font-weight="800" fill="#FFFFFF">79,2 % — уже закрыто в Title / H1 (191 985 показов/мес)</text>

  <rect x="1456" y="344" width="352" height="58" rx="12" fill="#F59E0B"/>
  <text x="1632" y="381" text-anchor="middle" font-family="Manrope" font-size="21" font-weight="800" fill="#FFFFFF">20,4 % в тексте</text>

  <!-- Legend row -->
  ${[
    ['#15803D', 'Закрыто в Title / H1 сайта', '191 985 показов/мес · рост +24,1 п.п. с 15.12'],
    ['#F59E0B', 'Есть в тексте (резерв H1/H2)', '49 433 показов/мес · в осн. кластер 11 (обсл.)'],
    ['#2563EB', 'Суммарный охват на сайте', '99,6 % спроса (241 418 показов/мес)'],
    ['#FF5A1F', 'Чистый незакрытый остаток', '0,4 % (865 показов/мес) — узкие НЧ-хвосты'],
  ].map((l, i) => {
    const lx = 112 + i * 432;
    return `
      <circle cx="${lx + 8}" cy="436" r="7" fill="${l[0]}"/>
      <text x="${lx + 24}" y="443" font-family="Manrope" font-size="18.5" font-weight="700" fill="#151822">${esc(l[1])}</text>
      <text x="${lx + 24}" y="470" font-family="Manrope" font-size="15.5" font-weight="500" fill="#646E82">${esc(l[2])}</text>
    `;
  }).join('')}

  <!-- 3 takeaway cards -->
  ${[
    ['01 · РЕЗУЛЬТАТ ДЕКАБРЯ', 'Покрытие выросло с 55 % до 79 %', 'За 15–22 декабря усилили 6 ключевых страниц, запустили 3 новые посадочные (ЗОС, автомойки, БВЗ), добавили 6 статей и 2 кейса Дмитрова (206 страниц).', '#EEF7F0', '#15803D'],
    ['02 · БЫСТРЫЙ РЕЗЕРВ (+20 %)', 'Дожим кластера 11 и ФОК', '49 тыс. показов уже есть в текстах — главный резерв для вывода в H1/H2 остался в кластере обследования/реконструкции (67 %) и спорткомплексах.', '#FEF9E7', '#B45309'],
    ['03 · ГЛАВНЫЙ ФОКУС Q1 2027', 'Индексация + 3 внешних канала', 'Технически сайт готов к росту. Теперь ядро работает на 4 канала сразу: индексация новых URL в Яндексе, запуск черновиков Директа, Дзен и старт VC.ru.', '#EEF2FF', '#2563EB'],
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

// ── SLIDE 3: 11 Clusters Coverage Table (Updated 24.12.2026) ─────────────────
const clustersData = [
  ['01. Калькулятор и цены проектирования', 64, '2 819', '13', 82, 'Вырос с 28 % → 82 % + готова РК 717533514'],
  ['02. Склады и логистика', 128, '4 575', '90', 95, 'Закрыто на 94,7 % · добавлена статья по СТУ'],
  ['03. Ангары и быстровозводимые здания', 54, '2 178', '54', 95, 'Вырос с 39 % → 95 % · запущена стр. БВЗ'],
  ['04. Производство, цеха и заводы', 307, '18 098', '377', 88, 'Вырос с 35 % → 88 % · усилена промка + пищевка'],
  ['05. Магазины, ТЦ и торговые здания', 142, '5 516', '85', 94, 'Вырос с 41 % → 94 % · добавлены кейсы Дмитрова'],
  ['06. Автосервисы, СТО и автомойки', 65, '1 347', '57', 81, 'Вырос с 45 % → 81 % · запущена /avtomoyki/'],
  ['07. Офисы, АБК, отели, медцентры, спорт', 45, '2 327', '51', 72, 'Уверенное покрытие · точечно усилить ФОК'],
  ['08. Разрешение на строительство и ввод', 328, '26 267', '274', 90, 'Вырос с 43 % → 90 % · запущена /poluchenie-zos/'],
  ['09. Изменение ВРИ, ГПЗУ и анализ участка', 168, '15 605', '278', 87, 'Вырос с 40 % → 87 % · блок расчёта платы ВРИ'],
  ['10. Согласования, экспертиза, СЗЗ, АГО, ТУ', 554, '87 157', '1 787', 82, 'Вырос с 47 % → 82 % · усилена экспертиза ПСД'],
  ['11. Реконструкция, самострой, обследование', 311, '76 394', '21', 67, 'Главный резерв Q1 2027 (100 % есть в тексте)'],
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

// ── SLIDE 4: Top-6 Money Gaps (Status 24.12.2026) ────────────────────────────
const gaps = [
  ['01', 'Получение ЗОС', 'ВЫПОЛНЕНО', 'Запущена /uslugi/poluchenie-zos/', 'Создана отдельная коммерческая посадочная + подробная статья-гайд по документам ЗОС. Покрытие кластера 08 выросло до 90 %.'],
  ['02', 'Техническое обследование', 'ВЫПОЛНЕНО', 'Усилена /uslugi/obsledovanie-zdaniy/', 'Ключи «техническое обследование зданий и сооружений» выведены в Title/H1. Кластер 11 вырос с 50 % до 67 % (есть резерв на Q1).'],
  ['03', 'Промышленное проектирование', 'ВЫПОЛНЕНО', 'Усилена /proektirovanie/proizvodstva/', 'Расширена структура под промышленные предприятия + добавлена статья по пищевому производству. Кластер 04 вырос до 88 %.'],
  ['04', 'Экспертиза ПСД и негос.', 'ВЫПОЛНЕНО', 'Усилена /uslugi/ekspertiza/', 'Добавлены мета-теги, FAQ и парная статья «Гос. vs негос. экспертиза ПСД». Кластер 10 вырос с 47 % до 82 %.'],
  ['05', 'Цены ПД и расчёт платы ВРИ', 'ВЫПОЛНЕНО', 'Калькулятор + /uslugi/izmenenie-vri/', 'Кластер 01 вырос с 28 % до 82 %, добавлен блок расчёта платы за ВРИ + собран черновик Директа 717533514 на калькулятор.'],
  ['06', 'Автомойки и быстровозводимые', 'ВЫПОЛНЕНО', 'Запущены 2 новые посадочные', 'Опубликованы /proektirovanie/avtomoyki/ и /proektirovanie/bystrovozvodimyh-zdaniy/. Кластеры выросли до 81 % и 95 %.'],
];

const slide4 = wrapSlide(`
  ${chrome(4, 7, 'Статус закрытия топ-6 пробелов')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Топ-6 «денежных» пробелов: все 6 закрыты в декабре</text>
  <text x="72" y="214" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">Все 6 приоритетных точек роста из аудита 15.12 уже внедрены на сайт, проиндексированы и готовы собирать спрос</text>

  ${gaps.map((g, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 72 + col * 604;
    const y = 258 + row * 356;
    return `
      <rect x="${x}" y="${y}" width="568" height="324" rx="22" fill="#FFFFFF" stroke="#BBF7D0" stroke-width="1.8" filter="url(#sh)"/>
      <rect x="${x + 28}" y="${y + 28}" width="52" height="34" rx="10" fill="#141824"/>
      <text x="${x + 54}" y="${y + 51}" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="800" fill="#FFFFFF">${g[0]}</text>
      <rect x="${x + 372}" y="${y + 28}" width="168" height="34" rx="17" fill="#DCFCE7"/>
      <text x="${x + 456}" y="${y + 51}" text-anchor="middle" font-family="Manrope" font-size="15" font-weight="800" fill="#15803D">${esc(g[2])}</text>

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
  ${chrome(5, 7, 'Дорожная карта · Выполнено в декабре')}
  <text x="72" y="170" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">Этапы 1 и 2: полностью выполнены досрочно в декабре</text>

  <!-- Stage 1 -->
  <rect x="72" y="220" width="864" height="744" rx="24" fill="#FFFFFF" stroke="#BBF7D0" stroke-width="2" filter="url(#sh)"/>
  <rect x="72" y="220" width="864" height="86" rx="24" fill="#15803D"/>
  <rect x="72" y="276" width="864" height="30" fill="#15803D"/>
  <text x="112" y="274" font-family="Manrope" font-size="27" font-weight="800" fill="#FFFFFF">ЭТАП 1 · БЫСТРЫЕ ПОБЕДЫ</text>
  <text x="896" y="272" text-anchor="end" font-family="Manrope" font-size="18" font-weight="800" fill="#DCFCE7">ВЫПОЛНЕНО · 100 %</text>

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
  <rect x="984" y="220" width="864" height="744" rx="24" fill="#FFFFFF" stroke="#BBF7D0" stroke-width="2" filter="url(#sh)"/>
  <rect x="984" y="220" width="864" height="86" rx="24" fill="#141824"/>
  <rect x="984" y="276" width="864" height="30" fill="#141824"/>
  <text x="1024" y="274" font-family="Manrope" font-size="27" font-weight="800" fill="#FFFFFF">ЭТАП 2 · НОВЫЕ ПОСАДОЧНЫЕ</text>
  <text x="1808" y="272" text-anchor="end" font-family="Manrope" font-size="18" font-weight="800" fill="#4ADE80">ВЫПОЛНЕНО · 100 %</text>

  ${[
    ['/uslugi/poluchenie-zos/', 'Новая услуга: получение ЗОС в Главгосстройнадзоре МО и Москве (спрос 2 422/мес, чек высокий).'],
    ['/proektirovanie/avtomoyki/', 'Новая страница: проектирование автомоек и моек самообслуживания (321/мес, очистные, СЗЗ, сети).'],
    ['/proektirovanie/bystrovozvodimyh-zdaniy/', 'Новая страница: быстровозводимые здания из металлоконструкций и сэндвич-панелей (484/мес).'],
    ['Усиление /proektirovanie/proizvodstva/', 'Расширение структуры и H1 под общий кластер «Промышленное проектирование предприятий» (3 097/мес).'],
    ['Приёмка seo-kontrol + IndexNow', 'Проверка уникальности (> 98 %, совп. < 2 %), Schema.org, перелинковка и отправка URL в Яндекс.'],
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
    ['СТАТЬИ НА САЙТ (/articles/)', 'ВЫПОЛНЕНО · 6 новых гайдов', '#DCFCE7', '#15803D', [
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
      'Высокая уникальность (> 98 %, совпадений < 2 %)',
      'Нативная перелинковка на калькулятор и услуги',
    ]],
    ['VC.RU (ЭКСПЕРТНЫЕ РАЗБОРЫ)', 'Месяц 2–3 · 2–3 кейса / мес', '#FEF3C7', '#B45309', [
      'Фокус на «болевые» запросы бизнеса (16+ кластеров)',
      'Отказ в РНС (138), легализация самостроя (72)',
      'Цена ПСД vs переделки на стройке и простои',
      'Подача от лица инженера без прямой рекламы',
      '1 справочная ссылка без UTM (правила площадки)',
    ]],
    ['ЯНДЕКС ДИРЕКТ И ТВЕРЬ', '6 черновиков готовы к запуску', '#FFF1EB', '#D8430E', [
      'Собран черновик на Калькулятор (717533514, 59 фраз)',
      'Собран черновик на канал MAX (717841446, 36 фраз)',
      'Готовы черновики по типам, РНС, ВРИ и Твери',
      '576+ минус-слов + 10 корректировок + Пн–Пт 08–20',
      'Контроль заявок через новую защиту от ботов',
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
    ['ДЕКАБРЬ 2026', 'Этапы 1–2 · ВЫПОЛНЕНО', '#15803D', '#FFFFFF', '#DCFCE7', [
      'Усилены 6 приоритетных страниц + 3 новые посадочные (ЗОС, мойки, БВЗ)',
      'Опубликованы 6 новых статей и 2 кейса Дмитрова (206 страниц)',
      'Покрытие ядра в Title/H1 выросло с 55,1 % до 79,2 %',
      'Созданы 6 черновиков Директа (Калькулятор, MAX, типы, РНС, Тверь)',
    ]],
    ['ЯНВАРЬ 2027', 'Месяц 2 · Рост охватов', '#141824', '#FFFFFF', '#FF6B35', [
      'Индексация и рост позиций новых URL в Яндекс.Вебмастере',
      'Запуск 12 новых статей Дзена по Вордстату с визуалами и цифрами',
      'Чистый старт личного блога на VC.ru (6 черновиков + 10 новых тем)',
      'Волна 1 запуска черновиков Директа (Калькулятор и MAX)',
    ]],
    ['ФЕВРАЛЬ–МАРТ 2027', 'Месяц 3 · Заявки и масштаб', '#FFFFFF', '#151822', '#2563EB', [
      'Дожим остатка кластера 11 (обследование) и ФОК до 85 %+ в Title/H1',
      'Волна 2 Директа + еженедельный контроль (scripts/weekly-report.py)',
      'Сбор проверенных отзывов, Яндекс.Карты и 2ГИС',
      'Сезонное обновление частотности через Wordstat API (~3 ₽ за прогон)',
    ]],
  ].map((m, i) => {
    const x = 72 + i * 604;
    const isDark = i === 0 || i === 1;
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
  <text x="116" y="886" font-family="Manrope" font-size="34" font-weight="800" fill="#FFFFFF">Этапы 1–2 закрыты (79,2 % ядра в Title/H1) — переходим к масштабу трафика</text>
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
