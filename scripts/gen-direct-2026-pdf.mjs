#!/usr/bin/env node
/**
 * Генератор клиентского PDF «Годовая аналитика Яндекс.Директа ООО «СФЕРА» за 2026 год»
 * 6 слайдов 16:9 (1920x1080) в фирменном стиле «Сфера».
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
const OUT_PDF = path.join(ROOT, 'docs/files/direct/2026-12-22-direct-2026-year-analytics.pdf');
const PREV_DIR = '/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/direct_2026_pdf';
fs.mkdirSync(PREV_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });

const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');
const FONT_DIR = path.join(STUDIO, 'fonts');
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));
const W = 1920, H = 1080;
const FOOTER = 'Годовая аналитика Яндекс.Директа «Сфера» · 01.01–21.12.2026 (с НДС 22 %)';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function wrapTextLines(str, maxChars) {
  const words = String(str).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      if (cur.trim()) lines.push(cur.trim());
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

function chrome(num, total, section) {
  return `
    <image href="data:image/png;base64,${LOGO_B64}" x="72" y="44" width="44" height="44"/>
    <text x="128" y="78" font-family="Manrope" font-size="34" font-weight="800" fill="#151822" letter-spacing="-0.8">сфера</text>
    <line x1="256" y1="46" x2="256" y2="86" stroke="#D5DCE6" stroke-width="1.5"/>
    <text x="276" y="72" font-family="Manrope" font-size="16" font-weight="700" fill="#646E82" letter-spacing="0.8">${esc(section.toUpperCase())}</text>
    <text x="${W - 72}" y="72" text-anchor="end" font-family="Manrope" font-size="16" font-weight="700" fill="#646E82">0${num} / 0${total}</text>
    <line x1="72" y1="${H - 64}" x2="${W - 72}" y2="${H - 64}" stroke="#E5E9F0" stroke-width="1.5"/>
    <text x="72" y="${H - 28}" font-family="Manrope" font-size="17" font-weight="500" fill="#7D8699">${esc(FOOTER)}</text>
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

// SLIDE 1: Cover
const slide1 = wrapSlide(`
  <circle cx="${W - 70}" cy="110" r="280" fill="none" stroke="#FF5A1F" stroke-width="14"/>
  <circle cx="${W - 70}" cy="110" r="244" fill="none" stroke="#FF5A1F" stroke-width="4"/>

  <image href="data:image/png;base64,${LOGO_B64}" x="88" y="72" width="58" height="58"/>
  <text x="162" y="116" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">сфера</text>
  <line x1="332" y1="74" x2="332" y2="128" stroke="#D5DCE6" stroke-width="2"/>
  <text x="358" y="98" font-family="Manrope" font-size="18" font-weight="700" fill="#2A3040" letter-spacing="0.6">ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ</text>
  <text x="358" y="124" font-family="Manrope" font-size="17" font-weight="500" fill="#646E82">Итоговая аналитика контекстной рекламы за 2026 год</text>

  <rect x="88" y="196" width="540" height="44" rx="22" fill="#FFF0EA" stroke="#FFD2C0" stroke-width="1.5"/>
  <text x="358" y="224" text-anchor="middle" font-family="Manrope" font-size="15" font-weight="700" fill="#D8430E" letter-spacing="0.8">ЯНДЕКС.ДИРЕКТ + МЕТРИКА · 01.01 — 21.12.2026</text>

  <text x="88" y="332" font-family="Manrope" font-size="66" font-weight="800" fill="#151822" letter-spacing="-1.8">ИТОГИ ЯНДЕКС.ДИРЕКТА</text>
  <text x="88" y="414" font-family="Manrope" font-size="66" font-weight="800" fill="#FF5A1F" letter-spacing="-1.8">ЗА 2026 ГОД</text>
  <text x="88" y="476" font-family="Manrope" font-size="24" font-weight="500" fill="#4B5568">Полный срез за 12 месяцев с НДС 22 %: бюджет, динамика по месяцам,</text>
  <text x="88" y="510" font-family="Manrope" font-size="24" font-weight="500" fill="#4B5568">результаты на новом сайте и план масштабирования на 2027 год.</text>

  <rect x="1310" y="196" width="522" height="338" rx="28" fill="#141824" filter="url(#sh)"/>
  <text x="1352" y="250" font-family="Manrope" font-size="16" font-weight="700" fill="#9AA3B5" letter-spacing="1">ГОДОВОЙ БЮДЖЕТ (С НДС 22 %)</text>
  <text x="1352" y="366" font-family="Manrope" font-size="78" font-weight="800" fill="#FFFFFF" letter-spacing="-2.5">928 803 ₽</text>
  <text x="1352" y="408" font-family="Manrope" font-size="20" font-weight="600" fill="#FF6B35">761 314 ₽ без НДС · ~77 400 ₽ / мес</text>
  <line x1="1352" y1="436" x2="1790" y2="436" stroke="#2A3142" stroke-width="1.5"/>
  <circle cx="1358" cy="466" r="5" fill="#4ADE80"/>
  <text x="1374" y="472" font-family="Manrope" font-size="18" font-weight="700" fill="#4ADE80">42 лида на новом сайте (июль–дек)</text>
  <circle cx="1358" cy="498" r="5" fill="#FBBF24"/>
  <text x="1374" y="504" font-family="Manrope" font-size="18" font-weight="700" fill="#FBBF24">Отказы снизились с 52 % до 24 %</text>

  ${[
    ['2,77 млн', 'показов за 2026 год', '17 490 кликов по Поиску (1 458) и РСЯ (16 032)'],
    ['77,4 %', 'бюджета — в Поиск', '719 198 ₽ в горячий Поиск, 209 605 ₽ в тест РСЯ'],
    ['42 лида', '27 форм + 15 звонков', 'На новом сайте с июля + 13 MAX, 21 кальк., 20 квизов'],
    ['6 086 ₽', 'CPL в декабре (Поиск)', 'Выход коммерческих РК на рабочий CPL с НДС'],
  ].map((k, i) => {
    const x = 88 + i * 442;
    return `
      <rect x="${x}" y="592" width="414" height="252" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 32}" y="680" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1.2">${esc(k[0])}</text>
      <text x="${x + 32}" y="730" font-family="Manrope" font-size="21" font-weight="700" fill="#FF5A1F">${esc(k[1])}</text>
      ${wrapTextLines(k[2], 32).map((ln, li) =>
        `<text x="${x + 32}" y="${768 + li * 26}" font-family="Manrope" font-size="17" font-weight="500" fill="#646E82">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}

  <line x1="88" y1="${H - 72}" x2="${W - 88}" y2="${H - 72}" stroke="#E5E9F0" stroke-width="1.5"/>
  <text x="88" y="${H - 32}" font-family="Manrope" font-size="18" font-weight="600" fill="#646E82">${esc(FOOTER)}</text>
  <text x="${W - 88}" y="${H - 32}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="700" fill="#151822">проектирование-под-ключ.рф</text>
`);

// SLIDE 2: 12-Month Spend Bar Chart + H1 vs H2
const months = [
  ['Янв', 110.2, false], ['Фев', 95.1, false], ['Мар', 74.2, false], ['Апр', 90.3, false],
  ['Май', 79.4, false], ['Июн', 90.3, false], ['Июл', 78.4, true], ['Авг', 62.3, true],
  ['Сен', 93.5, true], ['Окт', 87.3, true], ['Ноя', 32.9, true], ['Дек*', 34.9, true],
];
const slide2 = wrapSlide(`
  ${chrome(2, 6, 'Помесячная динамика бюджета 2026')}
  <text x="72" y="154" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">Динамика расходов Директа по месяцам (тыс. ₽ с НДС)</text>
  <text x="72" y="194" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">Тёмные столбцы — I полугодие (старый сайт, 539 тыс. ₽) · Оранжевые — II полугодие (новый сайт, 389 тыс. ₽)</text>

  <rect x="72" y="232" width="1776" height="536" rx="26" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  ${[0, 30, 60, 90, 120].map(v => {
    const y = 696 - Math.round((v / 120) * 380);
    return `
      <line x1="146" y1="${y}" x2="1804" y2="${y}" stroke="#EDF0F5" stroke-width="1.5"/>
      <text x="132" y="${y + 6}" text-anchor="end" font-family="Manrope" font-size="15" font-weight="600" fill="#7D8699">${v} тыс.</text>
    `;
  }).join('')}

  ${months.map((m, idx) => {
    const x = 186 + idx * 134;
    const h = Math.round((m[1] / 120) * 380);
    const y = 696 - h;
    const fill = m[2] ? '#FF5A1F' : '#141824';
    return `
      <rect x="${x}" y="${y}" width="84" height="${h}" rx="12" fill="${fill}"/>
      <text x="${x + 42}" y="${y - 12}" text-anchor="middle" font-family="Manrope" font-size="17" font-weight="800" fill="${fill}">${m[1].toFixed(1)}</text>
      <text x="${x + 42}" y="732" text-anchor="middle" font-family="Manrope" font-size="18" font-weight="700" fill="#151822">${m[0]}</text>
    `;
  }).join('')}

  <rect x="72" y="800" width="870" height="164" rx="22" fill="#141824" filter="url(#sh)"/>
  <text x="108" y="848" font-family="Manrope" font-size="16" font-weight="700" fill="#9AA3B5" letter-spacing="0.8">I ПОЛУГОДИЕ (ЯНВАРЬ — ИЮНЬ 2026)</text>
  <text x="108" y="902" font-family="Manrope" font-size="36" font-weight="800" fill="#FFFFFF">539 446 ₽ · 14 580 кликов</text>
  <text x="108" y="938" font-family="Manrope" font-size="17" font-weight="500" fill="#C7CFDF">Широкий охват (Поиск + РСЯ). С мая очищены цели — 29 лидов за май–июнь.</text>

  <rect x="978" y="800" width="870" height="164" rx="22" fill="#FFFFFF" stroke="#FFD2C0" stroke-width="2" filter="url(#sh)"/>
  <text x="1014" y="848" font-family="Manrope" font-size="16" font-weight="700" fill="#D8430E" letter-spacing="0.8">II ПОЛУГОДИЕ (ИЮЛЬ — 21 ДЕКАБРЯ 2026 · НОВЫЙ САЙТ)</text>
  <text x="1014" y="902" font-family="Manrope" font-size="36" font-weight="800" fill="#151822">389 357 ₽ · 42 лида (27 форм + 15 зв.)</text>
  <text x="1014" y="938" font-family="Manrope" font-size="17" font-weight="500" fill="#525D70">Фокус на Поиск МО, рост CTR до 4,09 % и снижение отказов до 24,0 % (*дек. за 21 дн.).</text>
`);

// SLIDE 3: H2 Monthly Leads & Quality Table (Metrika 110089691)
const slide3 = wrapSlide(`
  ${chrome(3, 6, 'Результаты на новом сайте (июль–декабрь)')}
  <text x="72" y="154" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">Обращения и качество трафика на новом сайте (II полугодие)</text>
  <text x="72" y="194" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">Сверка Яндекс.Директа (с НДС) и Метрики 110089691 (автоматическая атрибуция ya_direct)</text>

  <rect x="72" y="226" width="1776" height="584" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <rect x="72" y="226" width="1776" height="62" rx="24" fill="#141824"/>
  <rect x="72" y="264" width="1776" height="24" fill="#141824"/>
  ${[
    ['МЕСЯЦ', 104, 'start'], ['РАСХОД С НДС', 440, 'end'], ['ВИЗИТЫ', 630, 'end'], ['ОТКАЗЫ', 820, 'end'],
    ['ФОРМЫ', 1010, 'end'], ['ЗВОНКИ', 1190, 'end'], ['ВСЕГО ЛИДОВ', 1420, 'end'], ['MAX / КАЛЬК / КВИЗ', 1808, 'end'],
  ].map(c => `<text x="${c[1]}" y="264" text-anchor="${c[2]}" font-family="Manrope" font-size="15" font-weight="700" fill="#D2D9E6">${c[0]}</text>`).join('')}

  ${[
    ['Июль 2026', '78 410 ₽', '295', '39,3 %', '1', '2', '3 лида', '4 MAX · 2 кальк. · 0 квиз'],
    ['Август 2026', '62 301 ₽', '257', '54,5 %', '3', '0', '3 лида', '1 MAX · 1 кальк. · 2 квиз'],
    ['Сентябрь 2026', '93 496 ₽', '1 234', '44,7 %', '8', '2', '10 лидов', '4 MAX · 4 кальк. · 4 квиз'],
    ['Октябрь 2026', '87 333 ₽', '990', '52,1 %', '5', '6', '11 лидов', '1 MAX · 8 кальк. · 4 квиз'],
    ['Ноябрь 2026', '32 882 ₽', '591', '47,7 %', '7', '4', '11 лидов', '0 MAX · 5 кальк. · 7 квиз'],
    ['Декабрь (1–21)', '34 935 ₽', '125', '24,0 %', '3', '1', '4 лида', '3 MAX · 1 кальк. · 3 квиз'],
    ['Итого II полугодие', '389 357 ₽', '3 492', '46,8 %', '27', '15', '42 лида', '13 MAX · 21 кальк. · 20 квиз'],
  ].map((r, ri) => {
    const y = 288 + ri * 72;
    const isTot = ri === 6;
    const bg = isTot ? '#FFF4EE' : (ri % 2 === 1 ? '#F7F8FB' : '#FFFFFF');
    return `
      <rect x="74" y="${y}" width="1772" height="72" fill="${bg}"/>
      <line x1="96" y1="${y + 72}" x2="1824" y2="${y + 72}" stroke="#EDF0F5" stroke-width="1"/>
      <text x="104" y="${y + 44}" font-family="Manrope" font-size="18" font-weight="${isTot ? 800 : 700}" fill="#151822">${r[0]}</text>
      <text x="440" y="${y + 44}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="${isTot ? 800 : 600}" fill="#151822">${r[1]}</text>
      <text x="630" y="${y + 44}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="500" fill="#151822">${r[2]}</text>
      <text x="820" y="${y + 44}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="700" fill="${ri === 5 ? '#16A34A' : '#151822'}">${r[3]}</text>
      <text x="1010" y="${y + 44}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="600" fill="#151822">${r[4]}</text>
      <text x="1190" y="${y + 44}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="600" fill="#151822">${r[5]}</text>
      <text x="1420" y="${y + 44}" text-anchor="end" font-family="Manrope" font-size="19" font-weight="800" fill="#FF5A1F">${r[6]}</text>
      <text x="1808" y="${y + 44}" text-anchor="end" font-family="Manrope" font-size="16" font-weight="500" fill="#525D70">${r[7]}</text>
    `;
  }).join('')}

  <rect x="72" y="844" width="1776" height="114" rx="20" fill="#141824" filter="url(#sh)"/>
  <text x="110" y="892" font-family="Manrope" font-size="21" font-weight="800" fill="#4ADE80">Главный тренд осени–зимы 2026:</text>
  <text x="110" y="928" font-family="Manrope" font-size="18" font-weight="500" fill="#D2D9E6">В сентябре–ноябре вышли на стабильные 10–11 лидов/мес, а в ноябре–декабре при снижении бюджета вдвое качество трафика улучшилось: отказы упали до 24,0 %.</text>
`);

// SLIDE 4: Network x Device bars
const slide4 = wrapSlide(`
  ${chrome(4, 6, 'Структура бюджета: Поиск, РСЯ и устройства')}
  <text x="72" y="154" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">Распределение годового бюджета по площадкам и устройствам</text>
  <text x="72" y="194" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">Поиск (77,4 % бюджета) формирует основное ядро коммерческих заявок и целевых звонков</text>

  <rect x="72" y="236" width="1100" height="726" rx="26" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  ${[
    { label: 'Поиск · Десктоп (ПК)', val: '472 937 ₽ (50,9 %)', pct: 95, color: '#141824', note: '925 кликов · ср. CPC 511 ₽ · отказы 33,6 % — главный источник заявок с форм' },
    { label: 'Поиск · Смартфоны', val: '237 668 ₽ (25,6 %)', pct: 52, color: '#FF5A1F', note: '521 клик · ср. CPC 456 ₽ · отказы 39,7 % — главный источник целевых звонков' },
    { label: 'РСЯ · Смартфоны', val: '127 076 ₽ (13,7 %)', pct: 28, color: '#F59E0B', note: '13 350 кликов · ср. CPC 10 ₽ · отказы 51,2 % — охватные тесты 2026 года' },
    { label: 'РСЯ · Десктоп', val: '81 704 ₽ (8,8 %)', pct: 18, color: '#64748B', note: '2 378 кликов · ср. CPC 34 ₽ · отказы 50,6 % — ретаргетинг и охватные РК' },
    { label: 'Планшеты и SmartTV (Поиск + РСЯ)', val: '9 417 ₽ (1,0 %)', pct: 4, color: '#94A3B8', note: 'Уже отключены (-100 %) во всех 6 новых черновиках 2027 года' },
  ].map((b, i) => {
    const y = 286 + i * 130;
    const w = Math.max(24, Math.round(b.pct * 9.8));
    return `
      <text x="112" y="${y}" font-family="Manrope" font-size="21" font-weight="800" fill="#151822">${esc(b.label)}</text>
      <text x="1130" y="${y}" text-anchor="end" font-family="Manrope" font-size="20" font-weight="800" fill="${b.color}">${esc(b.val)}</text>
      <rect x="112" y="${y + 18}" width="1018" height="26" rx="13" fill="#EEF1F6"/>
      <rect x="112" y="${y + 18}" width="${w}" height="26" rx="13" fill="${b.color}"/>
      <text x="112" y="${y + 72}" font-family="Manrope" font-size="16" font-weight="500" fill="#646E82">${esc(b.note)}</text>
    `;
  }).join('')}

  <rect x="1208" y="236" width="640" height="726" rx="26" fill="#141824" filter="url(#sh)"/>
  <text x="1248" y="300" font-family="Manrope" font-size="24" font-weight="800" fill="#FFFFFF">Выводы для 2027 года</text>
  <line x1="1248" y1="326" x2="1808" y2="326" stroke="#2A3142" stroke-width="1.5"/>
  ${[
    ['Поиск — основа лидогенерации', 'Коммерческий Поиск даёт самую высокую концентрацию реальных застройщиков и низкий процент отказов.'],
    ['Баланс ПК и смартфонов', 'Десктоп закрывает длинные формы и калькулятор, смартфоны дают живые звонки — оба сегмента держим в фокусе.'],
    ['Чистая экономия на устройствах', 'Исключение планшетов, SmartTV и аудитории до 18 лет (-100 %) уже заложено в новых черновиках.'],
    ['РСЯ — только точечно', 'Возвращаться в сети имеет смысл только на тёплый ретаргетинг и прогрев в канал MAX.'],
  ].map((it, i) => {
    const y = 376 + i * 134;
    return `
      <text x="1248" y="${y}" font-family="Manrope" font-size="20" font-weight="800" fill="#FF6B35">${esc(it[0])}</text>
      ${wrapTextLines(it[1], 48).slice(0, 3).map((ln, li) =>
        `<text x="1248" y="${y + 30 + li * 26}" font-family="Manrope" font-size="17" font-weight="500" fill="#D2D9E6">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}
`);

// SLIDE 5: Top Campaigns 2026
const slide5 = wrapSlide(`
  ${chrome(5, 6, 'Ключевые кампании 2026 года')}
  <text x="72" y="154" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">Топ кампаний 2026 года по объёму бюджета и вкладу</text>
  <text x="72" y="194" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">Сверка кампаний II полугодия (новый сайт, действующие) и крупнейших архивных РК I полугодия</text>

  <rect x="72" y="226" width="1776" height="632" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <rect x="72" y="226" width="1776" height="62" rx="24" fill="#141824"/>
  <rect x="72" y="264" width="1776" height="24" fill="#141824"/>
  ${[
    ['КАМПАНИЯ (ID И НАЗВАНИЕ)', 104, 'start'], ['ПЛОЩАДКА', 920, 'start'], ['КЛИКИ', 1170, 'end'],
    ['РАСХОД С НДС', 1390, 'end'], ['СР. CPC', 1550, 'end'], ['ИТОГ / СТАТУС', 1808, 'end'],
  ].map(c => `<text x="${c[1]}" y="264" text-anchor="${c[2]}" font-family="Manrope" font-size="15" font-weight="700" fill="#D2D9E6">${c[0]}</text>`).join('')}

  ${[
    ['707961224 · [ПОИСК] NEW_Разрешение / МО', 'Поиск', '202', '186 493 ₽', '923 ₽', 'I полуг. · Архив'],
    ['712821190 · [поиск] NS_Проектирование / МО', 'Поиск', '310', '169 847 ₽', '548 ₽', '16 лидов · Активна'],
    ['712821579 · [поиск] NS_Разрешение / МО', 'Поиск', '108', '73 967 ₽', '685 ₽', '8 лидов · Активна'],
    ['706741597 · [РСЯ] Разрешение - на сайт', 'РСЯ', '3 692', '68 588 ₽', '19 ₽', 'I полуг. · Архив'],
    ['713339911 · [поиск] На статьи', 'Поиск', '136', '60 511 ₽', '445 ₽', '2 лида + 2 MAX · Активна'],
    ['704864177 · Поиск Проект Россия (ПКЗ)', 'Поиск', '116', '48 491 ₽', '418 ₽', 'I полуг. · Архив'],
    ['707146503 · [РСЯ] Проектирование', 'РСЯ', '3 727', '43 619 ₽', '12 ₽', 'I полуг. · Архив'],
    ['714152238 · РСЯ - Новый сайт', 'РСЯ', '1 737', '21 062 ₽', '12 ₽', 'На паузе (0 форм/зв.)'],
  ].map((r, ri) => {
    const y = 288 + ri * 70;
    const isAct = r[5].includes('Активна');
    const bg = ri % 2 === 1 ? '#F7F8FB' : '#FFFFFF';
    return `
      <rect x="74" y="${y}" width="1772" height="70" fill="${bg}"/>
      <line x1="96" y1="${y + 70}" x2="1824" y2="${y + 70}" stroke="#EDF0F5" stroke-width="1"/>
      <text x="104" y="${y + 42}" font-family="Manrope" font-size="17" font-weight="${isAct ? 800 : 600}" fill="#151822">${esc(r[0])}</text>
      <text x="920" y="${y + 42}" font-family="Manrope" font-size="16" font-weight="600" fill="#646E82">${r[1]}</text>
      <text x="1170" y="${y + 42}" text-anchor="end" font-family="Manrope" font-size="17" font-weight="500" fill="#151822">${r[2]}</text>
      <text x="1390" y="${y + 42}" text-anchor="end" font-family="Manrope" font-size="17" font-weight="800" fill="#151822">${r[3]}</text>
      <text x="1550" y="${y + 42}" text-anchor="end" font-family="Manrope" font-size="17" font-weight="500" fill="#525D70">${r[4]}</text>
      <text x="1808" y="${y + 42}" text-anchor="end" font-family="Manrope" font-size="16" font-weight="700" fill="${isAct ? '#FF5A1F' : '#646E82'}">${esc(r[5])}</text>
    `;
  }).join('')}

  <rect x="72" y="888" width="1776" height="74" rx="18" fill="#FFF4EE" stroke="#FFD2C0" stroke-width="1.5"/>
  <text x="104" y="932" font-family="Manrope" font-size="19" font-weight="700" fill="#B8380B">Важный итог: средняя цена клика в Поиске снизилась с 923 ₽ (весна, РК 707961224) до 548–685 ₽ (осень–зима, NS-кампании).</text>
`);

// SLIDE 6: 2027 Plan & Targets
const slide6 = wrapSlide(`
  ${chrome(6, 6, 'План масштабирования на 2027 год')}
  <text x="72" y="154" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">Точки роста и ориентиры контекстной рекламы на 2027 год</text>
  <text x="72" y="194" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">Опираемся на проверенный фундамент 2026 года и 6 готовых сегментированных черновиков</text>

  ${[
    ['Ориентир CPL 2027', '4 800–5 500 ₽', 'с НДС по Поиску', 'За счёт чистки ~18 % нецелевых кликов и новых горячих групп'],
    ['Объём лидов', '12–16 / мес', 'формы + звонки', 'В рамках комфортного бюджета 50–65 тыс. ₽/мес'],
    ['Новый контур MAX', '25–40 / мес', 'подписчиков в канал', 'Отдельная РК 717841446 для прогрева застройщиков'],
    ['Антиспам + ритм', '1 раз / нед.', 'контроль и чистка', 'Защита от ботов уже работает + еженедельный автоотчёт'],
  ].map((c, i) => {
    const x = 72 + i * 452;
    return `
      <rect x="${x}" y="232" width="424" height="252" rx="24" fill="${i === 0 ? '#141824' : '#FFFFFF'}" stroke="${i === 0 ? '#141824' : '#E5E9F0'}" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 30}" y="280" font-family="Manrope" font-size="15" font-weight="700" fill="${i === 0 ? '#9AA3B5' : '#646E82'}" letter-spacing="0.8">${esc(c[0].toUpperCase())}</text>
      <text x="${x + 30}" y="356" font-family="Manrope" font-size="48" font-weight="800" fill="${i === 0 ? '#FFFFFF' : '#FF5A1F'}">${esc(c[1])}</text>
      <text x="${x + 30}" y="400" font-family="Manrope" font-size="19" font-weight="700" fill="${i === 0 ? '#4ADE80' : '#151822'}">${esc(c[2])}</text>
      ${wrapTextLines(c[3], 34).slice(0, 2).map((ln, li) =>
        `<text x="${x + 30}" y="${432 + li * 24}" font-family="Manrope" font-size="16" font-weight="500" fill="${i === 0 ? '#C7CFDF' : '#646E82'}">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}

  <rect x="72" y="520" width="1776" height="446" rx="26" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
  <text x="112" y="576" font-family="Manrope" font-size="24" font-weight="800" fill="#151822">План действий на январь–март 2027</text>
  <line x1="112" y1="598" x2="1808" y2="598" stroke="#EDF0F5" stroke-width="1.5"/>
  ${[
    ['Волна 1 · Калькулятор (717533514) и MAX (717841446)', 'Запускаем горячие ценовые запросы на калькулятор и отдельный трафик на приглашение в канал MAX.'],
    ['Волна 2 · Сегментация по типам объектов и РНС', 'Подключаем черновики 717313394, 717313399, 717313406 (ВРИ/ГПЗУ/ЗОС) и Тверь (717313409).'],
    ['Сквозная аналитика в /admin/analytics/', 'Привязываем числовые ID кампаний и CRM-статусы заявок, чтобы видеть окупаемость по каждой РК.'],
    ['Еженедельный контроль и дочистка', 'Раз в неделю снимаем отчёт (weekly-report.py), обновляем минус-слова и перераспределяем ставки.'],
  ].map((s, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 112 + col * 860;
    const y = 656 + row * 116;
    return `
      <rect x="${x}" y="${y - 26}" width="40" height="40" rx="12" fill="#FFF0EA"/>
      <text x="${x + 20}" y="${y + 1}" text-anchor="middle" font-family="Manrope" font-size="19" font-weight="800" fill="#FF5A1F">${i + 1}</text>
      <text x="${x + 56}" y="${y - 4}" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">${esc(s[0])}</text>
      ${wrapTextLines(s[1], 66).slice(0, 2).map((ln, li) =>
        `<text x="${x + 56}" y="${y + 26 + li * 24}" font-family="Manrope" font-size="16" font-weight="500" fill="#525D70">${esc(ln)}</text>`
      ).join('')}
    `;
  }).join('')}
`);

async function main() {
  const slides = [slide1, slide2, slide3, slide4, slide5, slide6];
  const doc = new PDFDocument({ size: [W, H], margin: 0, autoFirstPage: false });
  const stream = fs.createWriteStream(OUT_PDF);
  doc.pipe(stream);

  for (let i = 0; i < slides.length; i++) {
    const resvg = new Resvg(slides[i], {
      font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
      fitTo: { mode: 'width', value: W },
    });
    const pngBuf = resvg.render().asPng();
    const jpgBuf = await sharp(pngBuf).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
    fs.writeFileSync(path.join(PREV_DIR, `slide-${i + 1}.jpg`), jpgBuf);
    doc.addPage({ size: [W, H], margin: 0 });
    doc.image(jpgBuf, 0, 0, { width: W, height: H });
  }
  doc.end();
  await new Promise(resolve => stream.on('finish', resolve));
  console.log(`PDF READY: ${OUT_PDF} (${slides.length} slides, ${Math.round(fs.statSync(OUT_PDF).size / 1024)} KB)`);
}

main().catch(err => { console.error(err); process.exit(1); });
