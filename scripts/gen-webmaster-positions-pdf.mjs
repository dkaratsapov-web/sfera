#!/usr/bin/env node
/**
 * Генератор максимально наглядной клиентской презентации PDF (8 слайдов 16:9, 1920x1080)
 * в фирменном светлом стиле «Сфера»:
 * «Яндекс.Вебмастер и позиции в поиске: отчёт с начала работы сайта (Июль — Декабрь 2026)».
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/pdf-studio';
const require = createRequire(`${STUDIO}/package.json`);
const { Resvg } = require('@resvg/resvg-js');
const PDFDocument = require('pdfkit');

const ROOT = '/home/agywork/projects/sfera';
const OUT_PDF = path.join(ROOT, 'docs/files/analytics/2026-12-26-webmaster-positions-report.pdf');
const PREVIEW_DIR = '/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/wm_slides';
fs.mkdirSync(PREVIEW_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });

const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');
const FONT_FILES = [400, 500, 600, 700, 800].map(w => `${STUDIO}/fonts/Manrope-${w}.ttf`);

const W = 1920;
const H = 1080;
const TOTAL = 8;

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function wrapWords(str = '', maxChars = 60, maxLines = 3) {
  const words = String(str).trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (cand.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cand;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

function bgAndRings(showRings = false) {
  return `
    <rect width="${W}" height="${H}" fill="#F7F8FC"/>
    <defs>
      <pattern id="gr" width="48" height="48" patternUnits="userSpaceOnUse">
        <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#EAEFF7" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#gr)"/>
    ${showRings ? `
      <circle cx="${W - 36}" cy="34" r="248" fill="none" stroke="#FF5A1F" stroke-width="14"/>
      <circle cx="${W - 36}" cy="34" r="212" fill="none" stroke="#FF5A1F" stroke-width="4"/>
    ` : ''}
  `;
}

function chrome(slideNum, sectionLabel, showRings = false) {
  return `
    ${bgAndRings(showRings)}
    <image href="data:image/png;base64,${LOGO_B64}" x="76" y="42" width="46" height="46"/>
    <text x="134" y="76" font-family="Manrope" font-size="35" font-weight="800" fill="#151822" letter-spacing="-0.8">сфера</text>
    <line x1="262" y1="44" x2="262" y2="85" stroke="#D5DCE6" stroke-width="1.8"/>
    <text x="282" y="61" font-family="Manrope" font-size="13.5" font-weight="700" fill="#4A5365" letter-spacing="0.7">ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ</text>
    <text x="282" y="80" font-family="Manrope" font-size="13" font-weight="600" fill="#7D8699" letter-spacing="0.4">${esc(sectionLabel.toUpperCase())}</text>
    ${!showRings ? `<text x="${W - 76}" y="70" text-anchor="end" font-family="Manrope" font-size="16" font-weight="800" fill="#646E82">0${slideNum} / 0${TOTAL}</text>` : ''}
    <line x1="76" y1="${H - 64}" x2="${W - 76}" y2="${H - 64}" stroke="#E2E8F0" stroke-width="1.5"/>
    <text x="76" y="${H - 26}" font-family="Manrope" font-size="15.5" font-weight="600" fill="#7D8699">Декабрь 2026 · Живые данные API Яндекс.Вебмастера v4 и Яндекс.Метрики с начала работы сайта</text>
    <text x="${W - 76}" y="${H - 26}" text-anchor="end" font-family="Manrope" font-size="17" font-weight="800" fill="#151822">проектирование-под-ключ.рф · ООО «СФЕРА»</text>
  `;
}

function pillBadge(x, y, text) {
  const w = Math.max(260, Math.round(text.length * 10.2 + 56));
  return `
    <rect x="${x}" y="${y}" width="${w}" height="38" rx="19" fill="#FFF1EB" stroke="#FFD5C2" stroke-width="1.5"/>
    <circle cx="${x + 22}" cy="${y + 19}" r="5.5" fill="#FF5A1F"/>
    <text x="${x + 40}" y="${y + 24.5}" font-family="Manrope" font-size="14" font-weight="800" fill="#D8430E" letter-spacing="0.6">${esc(text.toUpperCase())}</text>
  `;
}

// ── СЛАЙД 1: ОБЛОЖКА И 4 ГЛАВНЫЕ ЦИФРЫ ──────────────────────────────────────
function slide1() {
  const cards = [
    { num: '10 → 178', accent: false, title: 'страниц сайта в поиске Яндекса', sub: 'рост базы в 17,8 раза с июля · 0 ошибок Вебмастера' },
    { num: '8 921', accent: false, title: 'показ сайта в выдаче Яндекса', sub: 'рост со 199/мес на старте до 2 441 за 22 дня декабря' },
    { num: '61,6 %', accent: false, title: 'запросов уже на 1-й странице (ТОП-10)', sub: '361 из 586 запросов декабря (53 запроса — в ТОП-3)' },
    { num: '9,2 %', accent: true, title: 'конверсия поиска в заявку / звонок', sub: 'самый тёплый трафик · отказы всего 17,9 % · 96 сек чтения' },
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(1, 'Яндекс.Вебмастер · Отчёт с запуска сайта', true)}
    ${pillBadge(76, 152, 'ЯНДЕКС.ВЕБМАСТЕР API V4 · ИЮЛЬ — ДЕКАБРЬ 2026')}

    <text x="76" y="276" font-family="Manrope" font-size="68" font-weight="800" fill="#151822" letter-spacing="-1.6">ОТЧЁТ ПО ВЕБМАСТЕРУ</text>
    <text x="76" y="356" font-family="Manrope" font-size="68" font-weight="800" fill="#FF5A1F" letter-spacing="-1.6">И ПОЗИЦИЯМ САЙТА В ПОИСКЕ</text>
    <text x="76" y="418" font-family="Manrope" font-size="25" font-weight="600" fill="#4B5568">Наглядная картина с первого дня индексации (14.07.2026) до 26.12.2026: страницы, ключевые запросы и точки роста</text>

    ${cards.map((c, i) => {
      const cw = 420, ch = 276, gap = 29;
      const x = 76 + i * (cw + gap), y = 486;
      const bg = c.accent ? '#151822' : '#FFFFFF';
      const stroke = c.accent ? '#151822' : '#E2E8F0';
      const numCol = c.accent ? '#FF5A1F' : '#151822';
      const tCol = c.accent ? '#FFFFFF' : '#151822';
      const sCol = c.accent ? '#94A3B8' : '#64748B';
      const tLines = wrapWords(c.title, 29, 2);
      const sLines = wrapWords(c.sub, 36, 2);
      const subStartY = y + 150 + tLines.length * 26 + 10;
      return `
        <rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="24" fill="${bg}" stroke="${stroke}" stroke-width="2"/>
        <text x="${x + 32}" y="${y + 100}" font-family="Manrope" font-size="64" font-weight="800" fill="${numCol}" letter-spacing="-1.5">${esc(c.num)}</text>
        ${tLines.map((ln, li) => `<text x="${x + 32}" y="${y + 152 + li * 26}" font-family="Manrope" font-size="20" font-weight="800" fill="${tCol}">${esc(ln)}</text>`).join('')}
        ${sLines.map((ln, li) => `<text x="${x + 32}" y="${subStartY + li * 22}" font-family="Manrope" font-size="15.2" font-weight="600" fill="${sCol}">${esc(ln)}</text>`).join('')}
      `;
    }).join('')}

    <rect x="76" y="810" width="${W - 152}" height="136" rx="22" fill="#FFFFFF" stroke="#DCE3EE" stroke-width="2"/>
    <rect x="76" y="810" width="10" height="136" rx="5" fill="#FF5A1F"/>
    <text x="114" y="860" font-family="Manrope" font-size="21" font-weight="800" fill="#151822">Короткий вывод за первые 5,5 месяцев жизни сайта:</text>
    <text x="114" y="898" font-family="Manrope" font-size="19" font-weight="600" fill="#475569">Сайт прошёл «песочницу» Яндекса без единой санкции и технической ошибки, увеличил число проиндексированных страниц в 17,8 раза</text>
    <text x="114" y="926" font-family="Manrope" font-size="19" font-weight="600" fill="#475569">и уже вывел 33 страницы и 361 поисковый запрос на первую страницу выдачи Яндекса (ТОП-10).</text>
  </svg>`;
}

// ── СЛАЙД 2: ДИНАМИКА ПО МЕСЯЦАМ С ИЮЛЯ ПО ДЕКАБРЬ ──────────────────────────
function slide2() {
  const months = ['Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь*'];
  const pages = [11, 40, 106, 110, 117, 178];
  const shows = [199, 466, 1923, 1946, 1946, 2441];
  const orgVisits = [2, 6, 45, 46, 22, 53];

  function barChart(boxX, boxY, boxW, boxH, title, sub, vals, maxV, color, badgeSuffix = '') {
    const baseLine = boxY + boxH - 86;
    const maxBarH = boxH - 220;
    const colW = 86;
    const step = (boxW - 110) / vals.length;
    return `
      <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="24" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
      <text x="${boxX + 36}" y="${boxY + 52}" font-family="Manrope" font-size="25" font-weight="800" fill="#151822">${esc(title)}</text>
      <text x="${boxX + 36}" y="${boxY + 84}" font-family="Manrope" font-size="16" font-weight="600" fill="#64748B">${esc(sub)}</text>
      <line x1="${boxX + 36}" y1="${baseLine}" x2="${boxX + boxW - 36}" y2="${baseLine}" stroke="#E2E8F0" stroke-width="2"/>
      ${vals.map((v, i) => {
        const bh = Math.max(14, Math.round((v / maxV) * maxBarH));
        const cx = boxX + 64 + i * step + colW / 2;
        const bx = cx - colW / 2;
        const by = baseLine - bh;
        const isLast = i === vals.length - 1;
        const fill = isLast ? color : (color === '#FF5A1F' ? '#FED7AA' : '#BFDBFE');
        const txtCol = isLast ? color : '#1E293B';
        return `
          <rect x="${bx}" y="${by}" width="${colW}" height="${bh}" rx="12" fill="${fill}"/>
          <text x="${cx}" y="${by - 14}" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="${txtCol}">${v.toLocaleString('ru-RU')}${badgeSuffix}</text>
          <text x="${cx}" y="${baseLine + 34}" text-anchor="middle" font-family="Manrope" font-size="16.5" font-weight="${isLast ? '800' : '600'}" fill="${isLast ? '#151822' : '#64748B'}">${months[i]}</text>
        `;
      }).join('')}
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(2, 'Динамика роста с момента запуска')}
    <text x="76" y="156" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">КАК РОС САЙТ С ИЮЛЯ ПО ДЕКАБРЬ 2026 ГОДА</text>
    <text x="76" y="196" font-family="Manrope" font-size="20" font-weight="600" fill="#64748B">Два главных показателя Яндекс.Вебмастера по месяцам: сколько страниц вошло в поиск и сколько раз нас увидели клиенты</text>

    ${barChart(76, 232, 864, 570, '1. Страницы сайта в поиске Яндекса', 'Рост проиндексированной базы в 16,2 раза (с 11 до 178 страниц)', pages, 195, '#2563EB')}
    ${barChart(980, 232, 864, 570, '2. Показы сайта в выдаче Яндекса', 'Декабрь* — за 22 дня уже 2 441 показ (темп полного месяца ~3 400 показов)', shows, 2650, '#FF5A1F')}

    <rect x="76" y="828" width="${W - 152}" height="154" rx="22" fill="#151822"/>
    <text x="114" y="874" font-family="Manrope" font-size="20" font-weight="800" fill="#FF5A1F">ЖИВЫЕ ОРГАНИЧЕСКИЕ ПЕРЕХОДЫ ИЗ ПОИСКА (ЯНДЕКС + GOOGLE ПО МЕТРИКЕ):</text>
    <text x="114" y="914" font-family="Manrope" font-size="22" font-weight="700" fill="#FFFFFF">Июль: 2 визита   →   Август: 6 визитов   →   Сентябрь: 45 визитов   →   Октябрь: 46 визитов   →   Ноябрь: 22   →   Декабрь (по 26.12): 53 визита (рекорд!)</text>
    <text x="114" y="952" font-family="Manrope" font-size="16.5" font-weight="500" fill="#94A3B8">*Примечание: в декабре помимо Яндекса резко включился органический поиск Google — рост с 1 визита летом до 28 целевых визитов за декабрь.</text>
  </svg>`;
}

// ── СЛАЙД 3: РАСПРЕДЕЛЕНИЕ ПОЗИЦИЙ (СВЕТОФОР НА ОДНОМ ЭКРАНЕ) ───────────────
function slide3() {
  const pageBuckets = [
    { label: '1-я страница Яндекса (ТОП-1..10)', count: '33 стр.', pct: 49.3, col: '#16A34A', desc: 'Уже видны клиентам на первом экране поиска' },
    { label: '2-я страница Яндекса (места 11..20)', count: '24 стр.', pct: 35.8, col: '#FF5A1F', desc: 'Трамплин: подъём на 3–5 мест даст кратный рост кликов' },
    { label: 'Новые страницы на разгоне (21+)', count: '10 стр.', pct: 14.9, col: '#64748B', desc: 'Свежие разделы декабря, набирающие статистику' },
  ];
  const queryBuckets = [
    { label: 'ТОП-1..3 (первые три строчки Яндекса)', count: '53 запроса', pct: 9.0, col: '#15803D', desc: 'Максимальная кликабельность (брендовые + нишевые ключи)' },
    { label: 'ТОП-4..10 (первая страница Яндекса)', count: '308 запросов', pct: 52.6, col: '#22C55E', desc: 'Суммарно 61,6 % всех запросов (361 шт.) уже в ТОП-10!' },
    { label: 'Места 11..20 (вторая страница — резерв)', count: '161 запрос', pct: 27.5, col: '#FF5A1F', desc: 'В 1–4 строчках от выхода на первую страницу' },
    { label: 'Места 21+ (широкие ВЧ на старте)', count: '64 запроса', pct: 10.9, col: '#64748B', desc: 'Высокочастотные запросы новых коммерческих страниц' },
  ];

  function renderPanel(x, y, w, h, title, totalBadge, rows) {
    return `
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="24" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
      <text x="${x + 40}" y="${y + 56}" font-family="Manrope" font-size="27" font-weight="800" fill="#151822">${esc(title)}</text>
      <rect x="${x + w - 230}" y="${y + 26}" width="190" height="40" rx="20" fill="#F1F5F9"/>
      <text x="${x + w - 135}" y="${y + 52}" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#334155">${esc(totalBadge)}</text>

      ${rows.map((r, i) => {
        const ry = y + 112 + i * (rows.length === 3 ? 168 : 128);
        const barMax = w - 80;
        const barW = Math.max(28, Math.round(barMax * (r.pct / 100)));
        return `
          <text x="${x + 40}" y="${ry}" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">${esc(r.label)}</text>
          <text x="${x + w - 40}" y="${ry}" text-anchor="end" font-family="Manrope" font-size="22" font-weight="800" fill="${r.col}">${esc(r.count)} (${r.pct.toFixed(1).replace('.', ',')} %)</text>
          <rect x="${x + 40}" y="${ry + 16}" width="${barMax}" height="24" rx="12" fill="#F1F5F9"/>
          <rect x="${x + 40}" y="${ry + 16}" width="${barW}" height="24" rx="12" fill="${r.col}"/>
          <text x="${x + 40}" y="${ry + 66}" font-family="Manrope" font-size="15.5" font-weight="600" fill="#64748B">${esc(r.desc)}</text>
        `;
      }).join('')}
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(3, 'Распределение позиций в Яндексе')}
    <text x="76" y="156" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">ГДЕ СЕЙЧАС СТОЯТ НАШИ СТРАНИЦЫ И ЗАПРОСЫ В ЯНДЕКСЕ</text>
    <text x="76" y="196" font-family="Manrope" font-size="20" font-weight="600" fill="#64748B">Картина декабря 2026 года: половина активных страниц и более 61 % запросов уже закрепились на первой странице выдачи</text>

    ${renderPanel(76, 234, 864, 608, 'Позиции активных страниц', '67 страниц с показами', pageBuckets)}
    ${renderPanel(980, 234, 864, 608, 'Позиции ключевых запросов', '586 запросов в декабре', queryBuckets)}

    <rect x="76" y="868" width="${W - 152}" height="112" rx="20" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="2"/>
    <text x="114" y="916" font-family="Manrope" font-size="20" font-weight="800" fill="#065F46">Почему это сильный фундамент для молодого B2B-сайта (5,5 мес.):</text>
    <text x="114" y="950" font-family="Manrope" font-size="18" font-weight="600" fill="#047857">85 % страниц и 89 % запросов сайта уже находятся в первых двух страницах Яндекса (ТОП-20) — основной этап завоевания доверия поисковика пройден.</text>
  </svg>`;
}

// ── СЛАЙД 4: ТАБЛИЦА СТРАНИЦ-ЛИДЕРОВ В ТОП-10 ───────────────────────────────
function slide4() {
  const rows = [
    ['/razreshenie-na-stroitelstvo/v-solnechnogorske/', 'РнС в Солнечногорске (гео-страница)', '1,0', '1,0', 'Устойчиво № 1', 'ТОП-1 · CTR 100 %', true],
    ['/articles/blagoustroystvo-i-parkovka/', 'Благоустройство и парковки по разделу ПЗУ', '10,8', '5,0', '+5,8 поз. вверх', 'ТОП-5 Яндекса', true],
    ['/uslugi/tehnicheskiy-zakazchik/', 'Услуга: Технический заказчик в строительстве', '12,8', '5,3', '+7,5 поз. вверх', 'Выход в ТОП-5', true],
    ['/kontakty/', 'Контакты, телефон и реквизиты компании', '6,4', '5,9', '+0,5 поз. вверх', 'ТОП-6 · CTR 10 %', true],
    ['/articles/proekt-organizacii-stroitelstva/', 'Раздел ПОС (проект организации строительства)', '18,1', '6,5', '+11,6 поз. вверх', 'ТОП-7 · CTR 12,5 %', true],
    ['/razreshenie-na-stroitelstvo/otelya/', 'РнС для гостиницы и отеля (коммерческая)', '8,8', '6,6', '+2,2 поз. вверх', 'ТОП-7 · CTR 10 %', true],
    ['/razreshenie-na-stroitelstvo/sklada/', 'РнС для склада в МО (коммерческая)', '12,5', '8,3', '+4,2 поз. вверх', 'Выход в ТОП-9', true],
    ['/proektirovanie/administrativnogo-zdaniya/', 'Проектирование административных зданий', '9,0', '9,0', 'Стабильно в ТОП-10', 'ТОП-9 Яндекса', true],
    ['/uslugi/tu-na-primykanie/', 'Услуга: ТУ на примыкание к автодороге (257-ФЗ)', '15,8', '9,8', '+6,0 поз. вверх', 'Выход в ТОП-10', true],
    ['/proektirovanie/sklada/', 'Проектирование склада под ключ (330 показов!)', '29,2', '10,4', '+18,8 поз. за 2 нед.!', 'Рывок декабря', false],
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(4, 'Позиции страниц сайта · Лидеры')}
    <text x="76" y="152" font-family="Manrope" font-size="42" font-weight="800" fill="#151822" letter-spacing="-1">ПОЗИЦИИ СТРАНИЦ САЙТА: ЛИДЕРЫ ТОП-10 И РЫВОК ДЕКАБРЯ</text>
    <text x="76" y="190" font-family="Manrope" font-size="19.5" font-weight="600" fill="#64748B">Реальная динамика страниц после декабрьского SEO-обновления и открытия коммерческих разделов</text>

    <rect x="76" y="220" width="${W - 152}" height="760" rx="22" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <rect x="76" y="220" width="${W - 152}" height="58" rx="22" fill="#151822"/>
    <rect x="76" y="256" width="${W - 152}" height="22" fill="#151822"/>

    <text x="108" y="257" font-family="Manrope" font-size="14.5" font-weight="800" fill="#CBD5E1">АДРЕС СТРАНИЦЫ (URL)</text>
    <text x="650" y="257" font-family="Manrope" font-size="14.5" font-weight="800" fill="#CBD5E1">ТЕМА СТРАНИЦЫ</text>
    <text x="1185" y="257" text-anchor="middle" font-family="Manrope" font-size="14.5" font-weight="800" fill="#CBD5E1">БЫЛО</text>
    <text x="1315" y="257" text-anchor="middle" font-family="Manrope" font-size="14.5" font-weight="800" fill="#CBD5E1">СТАЛО</text>
    <text x="1505" y="257" text-anchor="middle" font-family="Manrope" font-size="14.5" font-weight="800" fill="#CBD5E1">ДИНАМИКА</text>
    <text x="1725" y="257" text-anchor="middle" font-family="Manrope" font-size="14.5" font-weight="800" fill="#CBD5E1">СТАТУС</text>

    ${rows.map((r, i) => {
      const y = 278 + i * 69;
      const bg = i % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      const stBg = r[6] ? '#DCFCE7' : '#FFEDD5';
      const stCol = r[6] ? '#166534' : '#C2410C';
      return `
        <rect x="78" y="${y}" width="${W - 156}" height="68" fill="${bg}"/>
        <line x1="96" y1="${y + 68}" x2="${W - 96}" y2="${y + 68}" stroke="#EEF2F7" stroke-width="1"/>
        <text x="108" y="${y + 41}" font-family="Manrope" font-size="15.5" font-weight="700" fill="#1E293B">${esc(r[0])}</text>
        <text x="650" y="${y + 41}" font-family="Manrope" font-size="16" font-weight="600" fill="#475569">${esc(r[1])}</text>
        <text x="1185" y="${y + 42}" text-anchor="middle" font-family="Manrope" font-size="18" font-weight="700" fill="#94A3B8">${esc(r[2])}</text>
        <text x="1315" y="${y + 42}" text-anchor="middle" font-family="Manrope" font-size="21" font-weight="800" fill="#151822">${esc(r[3])}</text>
        <text x="1505" y="${y + 41}" text-anchor="middle" font-family="Manrope" font-size="16.5" font-weight="800" fill="#15803D">${esc(r[4])}</text>
        <rect x="1625" y="${y + 16}" width="200" height="36" rx="18" fill="${stBg}"/>
        <text x="1725" y="${y + 40}" text-anchor="middle" font-family="Manrope" font-size="14.5" font-weight="800" fill="${stCol}">${esc(r[5])}</text>
      `;
    }).join('')}
  </svg>`;
}

// ── СЛАЙД 5: 6 СТРАНИЦ-ЛОКОМОТИВОВ С МАКСИМАЛЬНЫМ СПРОСОМ У ВХОДА В ТОП-10 ──
function slide5() {
  const cards = [
    { url: '/ (Главная страница)', title: 'Проектирование и РнС под ключ', shows: '471 показ', pos: '13,7 → 11,2', note: '7 кликов в декабре · осталась 1 строчка до 1-й страницы Яндекса' },
    { url: '/proektirovanie/sklada/', title: 'Проектирование складов в МО', shows: '330 показов', pos: '29,2 → 10,4', note: 'Главный прорыв декабря (+19 мест вверх сразу после открытия индексации)' },
    { url: '/articles/kak-poluchit-rns/', title: 'Как получить разрешение на строительство', shows: '320 показов', pos: '15,1 → 10,4', note: 'Мощный информационный магнит — в полушаге от первой десятки' },
    { url: '/proektirovanie/avtoservisa/', title: 'Проектирование автосервиса и СТО', shows: '90 показов', pos: '11,3 место', note: 'Высокий коммерческий спрос в МО · пара со страницей РнС автосервиса' },
    { url: '/articles/razreshenie-na-stroitelstvo/', title: 'Справочный гид по РнС', shows: '82 показа', pos: '12,4 место', note: 'Стабильно приводит информационный спрос и переводит в услуги' },
    { url: '/razreshenie-na-stroitelstvo/', title: 'Главный коммерческий раздел РнС', shows: '72 показа', pos: '14,0 → 13,2', note: 'Высокое время изучения страницы (более 6 минут в среднем!)' },
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(5, 'Точка кратного роста трафика')}
    <text x="76" y="152" font-family="Manrope" font-size="42" font-weight="800" fill="#151822" letter-spacing="-1">6 СТРАНИЦ С САМЫМ БОЛЬШИМ СПРОСОМ НА ПОРОГЕ ТОП-10</text>
    <text x="76" y="192" font-family="Manrope" font-size="20" font-weight="600" fill="#64748B">Простая механика поиска: 85 % всех кликов получают места с 1 по 7. Эти 6 страниц уже стоят на 10–13 местах и копят сотни показов</text>

    ${cards.map((c, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const cw = 568, ch = 286;
      const x = 76 + col * (cw + 32), y = 232 + row * (ch + 28);
      return `
        <rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="22" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
        <rect x="${x + 28}" y="${y + 26}" width="180" height="38" rx="19" fill="#FFF1EB"/>
        <text x="${x + 118}" y="${y + 51}" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="800" fill="#FF5A1F">${esc(c.shows)}</text>
        <rect x="${x + cw - 208}" y="${y + 26}" width="180" height="38" rx="19" fill="#F1F5F9"/>
        <text x="${x + cw - 118}" y="${y + 51}" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="800" fill="#151822">Позиция: ${esc(c.pos)}</text>

        <text x="${x + 28}" y="${y + 112}" font-family="Manrope" font-size="23" font-weight="800" fill="#151822">${esc(c.title)}</text>
        <text x="${x + 28}" y="${y + 144}" font-family="Manrope" font-size="15.5" font-weight="700" fill="#2563EB">${esc(c.url)}</text>
        <line x1="${x + 28}" y1="${y + 170}" x2="${x + cw - 28}" y2="${y + 170}" stroke="#EEF2F7" stroke-width="1.5"/>
        ${wrapWords(c.note, 52, 2).map((ln, li) => `<text x="${x + 28}" y="${y + 210 + li * 26}" font-family="Manrope" font-size="16" font-weight="600" fill="#475569">${esc(ln)}</text>`).join('')}
      `;
    }).join('')}

    <rect x="76" y="866" width="${W - 152}" height="114" rx="20" fill="#FFF7ED" stroke="#FED7AA" stroke-width="2"/>
    <text x="114" y="914" font-family="Manrope" font-size="20" font-weight="800" fill="#9A3412">Что даст подъём этих 6 страниц с 10–13 места в ТОП-5:</text>
    <text x="114" y="948" font-family="Manrope" font-size="18.5" font-weight="600" fill="#C2410C">Только эти 6 страниц уже дают более 1 360 показов за 2 недели (~2 800/мес). При CTR ТОП-5 (6–8 %) это сразу +170–220 бесплатных целевых визитов в месяц.</text>
  </svg>`;
}

// ── СЛАЙД 6: КЛЮЧЕВЫЕ ЗАПРОСЫ УЖЕ В ТОП-10 ЯНДЕКСА ──────────────────────────
function slide6() {
  const queries = [
    ['ооо сфера тверь / сфера проектная компания', 'Брендовый спрос', '1,0 – 3,2', '38 показов · CTR до 33 %', 'ТОП-1..3'],
    ['заказать рнс', 'Горячий коммерческий запрос', '3,5', 'Живые переходы на сайт', 'ТОП-4'],
    ['разрешение на строительство гостиницы', 'Коммерческий (отели / гостиницы)', '5,9', '134 показа · стабильно 1-я стр.', 'ТОП-6'],
    ['проектирование и реализация объекта под ключ', 'Коммерческий B2B-запрос', '6,1', '27 показов в поиске', 'ТОП-6'],
    ['проекты коммерческой недвижимости', 'Коммерческий B2B-запрос', '6,9', 'Целевые переходы в декабре', 'ТОП-7'],
    ['продление срока действия разрешения на строительство', 'Коммерческая услуга', '7,2', 'Высокий CTR 40 %', 'ТОП-7'],
    ['документы для разрешения на строительство склада', 'Складской сегмент', '7,7', 'Вырос с 10,5 → 7,7 в декабре', 'ТОП-8'],
    ['проектирование коммерческих зданий', 'Высокочастотный коммерческий', '8,0', '85 показов за 2 нед. декабря!', 'ТОП-8'],
    ['проектирование здания склада', 'Проектирование складов', '8,3', 'Вырос с 10,0 → 8,3 (31 показ)', 'ТОП-9'],
    ['разрешение на строительство под ключ / РнС Истра', 'Главный коммерческий + Гео МО', '9,0', 'Выход с 12,5 → 9,0 (102 показа)', 'ТОП-9'],
    ['проектирование склада цена', 'Запрос с ценой (транзакционный)', '9,4', '18 показов в декабре', 'ТОП-10'],
    ['проект примыкания к автомобильной дороге цена', 'Дороги 257-ФЗ (лидер конверсии)', '10,0', '69 показов · 11 кликов · 3 заявки!', 'ТОП-10'],
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(6, 'Ключевые запросы на 1-й странице Яндекса')}
    <text x="76" y="150" font-family="Manrope" font-size="42" font-weight="800" fill="#151822" letter-spacing="-1">КЛЮЧЕВЫЕ ЗАПРОСЫ, КОТОРЫЕ УЖЕ ВЫШЛИ В ТОП-10 ЯНДЕКСА</text>
    <text x="76" y="188" font-family="Manrope" font-size="19.5" font-weight="600" fill="#64748B">Целевые коммерческие, региональные и брендовые запросы покупателей (без учёта технических и мусорных фраз)</text>

    <rect x="76" y="214" width="${W - 152}" height="768" rx="22" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <rect x="76" y="214" width="${W - 152}" height="54" rx="22" fill="#151822"/>
    <rect x="76" y="246" width="${W - 152}" height="22" fill="#151822"/>

    <text x="108" y="248" font-family="Manrope" font-size="14" font-weight="800" fill="#CBD5E1">ПОИСКОВЫЙ ЗАПРОС В ЯНДЕКСЕ</text>
    <text x="735" y="248" font-family="Manrope" font-size="14" font-weight="800" fill="#CBD5E1">СЕГМЕНТ СПРОСА</text>
    <text x="1155" y="248" text-anchor="middle" font-family="Manrope" font-size="14" font-weight="800" fill="#CBD5E1">ПОЗИЦИЯ</text>
    <text x="1300" y="248" font-family="Manrope" font-size="14" font-weight="800" fill="#CBD5E1">ФАКТЫ И ОТДАЧА</text>
    <text x="1745" y="248" text-anchor="middle" font-family="Manrope" font-size="14" font-weight="800" fill="#CBD5E1">МЕСТО</text>

    ${queries.map((q, i) => {
      const y = 268 + i * 59;
      const bg = i % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      return `
        <rect x="78" y="${y}" width="${W - 156}" height="58" fill="${bg}"/>
        <line x1="96" y1="${y + 58}" x2="${W - 96}" y2="${y + 58}" stroke="#EEF2F7" stroke-width="1"/>
        <text x="108" y="${y + 36}" font-family="Manrope" font-size="15.8" font-weight="800" fill="#151822">${esc(q[0])}</text>
        <text x="735" y="${y + 36}" font-family="Manrope" font-size="15.2" font-weight="600" fill="#475569">${esc(q[1])}</text>
        <text x="1155" y="${y + 37}" text-anchor="middle" font-family="Manrope" font-size="20" font-weight="800" fill="#15803D">${esc(q[2])}</text>
        <text x="1300" y="${y + 36}" font-family="Manrope" font-size="15" font-weight="600" fill="#334155">${esc(q[3])}</text>
        <rect x="1675" y="${y + 13}" width="140" height="32" rx="16" fill="#DCFCE7"/>
        <text x="1745" y="${y + 34}" text-anchor="middle" font-family="Manrope" font-size="13.5" font-weight="800" fill="#166534">${esc(q[4])}</text>
      `;
    }).join('')}
  </svg>`;
}

// ── СЛАЙД 7: ЗАПРОСЫ НА РАЗГОНЕ (11–23 МЕСТА) И КАЧЕСТВО ЗАЯВОК ИЗ ПОИСКА ───
function slide7() {
  const rising = [
    ['что такое рнс в строительстве / рнс', '13,0 → 9,6 – 10,2', '120 показов', 'Вышел на границу 1-й страницы'],
    ['коммерческое проектирование', '13,3 → 11,2', '63 показа', 'В 1 строчке от входа в ТОП-10'],
    ['проектирование коммерческих помещений', '37,0 → 12,8', '16 показов', 'Рывок +24 позиции за декабрь!'],
    ['проектирование автосервиса', '13,1 место', '52 показа', 'Высокий спрос по автосервисам МО'],
    ['проект складского комплекса', '34,4 → 21,1', '43 показа', 'Рывок +13 позиций за 2 недели'],
    ['проектирование коммерческих объектов', '24,7 → 22,6', '56 показов', 'Широкий высокочастотный ключ'],
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(7, 'Ближайший резерв и конверсия в заявки')}
    <text x="76" y="152" font-family="Manrope" font-size="42" font-weight="800" fill="#151822" letter-spacing="-1">ЗАПРОСЫ НА РАЗГОНЕ (10–23 МЕСТА) И ОТДАЧА В ЗАЯВКАХ</text>
    <text x="76" y="192" font-family="Manrope" font-size="19.5" font-weight="600" fill="#64748B">Какие высокочастотные фразы активно растут прямо сейчас и почему каждый переход из поиска особенно ценен</text>

    <!-- Левая панель: Растущие запросы -->
    <rect x="76" y="230" width="1080" height="746" rx="24" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <text x="112" y="284" font-family="Manrope" font-size="25" font-weight="800" fill="#151822">Высокочастотные запросы у порога ТОП-10 (декабрь 2026)</text>
    ${rising.map((r, i) => {
      const y = 318 + i * 106;
      return `
        <rect x="112" y="${y}" width="1008" height="88" rx="16" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>
        <text x="138" y="${y + 36}" font-family="Manrope" font-size="19" font-weight="800" fill="#151822">${esc(r[0])}</text>
        <text x="138" y="${y + 66}" font-family="Manrope" font-size="15.5" font-weight="600" fill="#64748B">${esc(r[3])}</text>
        <rect x="730" y="${y + 24}" width="150" height="40" rx="20" fill="#FFF1EB"/>
        <text x="805" y="${y + 50}" text-anchor="middle" font-family="Manrope" font-size="15" font-weight="800" fill="#FF5A1F">${esc(r[2])}</text>
        <rect x="896" y="${y + 24}" width="198" height="40" rx="20" fill="#151822"/>
        <text x="995" y="${y + 50}" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#FFFFFF">${esc(r[1])}</text>
      `;
    }).join('')}

    <!-- Правая панель: Качество и заявки из поиска -->
    <rect x="1188" y="230" width="656" height="746" rx="24" fill="#151822"/>
    <text x="1228" y="286" font-family="Manrope" font-size="25" font-weight="800" fill="#FFFFFF">Чем ценен поисковый визит</text>
    <text x="1228" y="318" font-family="Manrope" font-size="16" font-weight="600" fill="#94A3B8">Данные Яндекс.Метрики (счётчик 110089691)</text>

    <rect x="1228" y="352" width="576" height="132" rx="18" fill="#1E2433"/>
    <text x="1258" y="408" font-family="Manrope" font-size="46" font-weight="800" fill="#FF5A1F">9,21 %</text>
    <text x="1438" y="396" font-family="Manrope" font-size="18" font-weight="800" fill="#FFFFFF">Конверсия в заявку / звонок</text>
    <text x="1438" y="424" font-family="Manrope" font-size="15" font-weight="600" fill="#94A3B8">В 8,8 раза выше холодного</text>
    <text x="1438" y="448" font-family="Manrope" font-size="15" font-weight="600" fill="#94A3B8">рекламного трафика (1,05 %)</text>

    <rect x="1228" y="504" width="576" height="132" rx="18" fill="#1E2433"/>
    <text x="1258" y="560" font-family="Manrope" font-size="46" font-weight="800" fill="#22C55E">17,9 %</text>
    <text x="1438" y="548" font-family="Manrope" font-size="18" font-weight="800" fill="#FFFFFF">Низкий процент отказов</text>
    <text x="1438" y="576" font-family="Manrope" font-size="15" font-weight="600" fill="#94A3B8">По Яндексу отказы ещё ниже —</text>
    <text x="1438" y="600" font-family="Manrope" font-size="15" font-weight="600" fill="#94A3B8">всего 12–16,5 %, чтение 96 сек</text>

    <rect x="1228" y="656" width="576" height="280" rx="18" fill="#1E2433"/>
    <text x="1258" y="700" font-family="Manrope" font-size="18.5" font-weight="800" fill="#FF5A1F">Страницы-лидеры по живым обращениям из поиска:</text>
    <text x="1258" y="742" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">• Главная страница (/)</text>
    <text x="1276" y="768" font-family="Manrope" font-size="14.5" font-weight="500" fill="#94A3B8">66 визитов → 2 заявки + 5 целевых звонков + MAX</text>
    <text x="1258" y="806" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">• Статья про примыкание к дороге (257-ФЗ)</text>
    <text x="1276" y="832" font-family="Manrope" font-size="14.5" font-weight="500" fill="#94A3B8">4 визита → 3 прямые заявки (среднее чтение 11 минут!)</text>
    <text x="1258" y="870" font-family="Manrope" font-size="16" font-weight="700" fill="#FFFFFF">• РнС автосервиса + Контакты</text>
    <text x="1276" y="896" font-family="Manrope" font-size="14.5" font-weight="500" fill="#94A3B8">32 визита → заявка, 3 целевых звонка и 5 чатов MAX/TG</text>
  </svg>`;
}

// ── СЛАЙД 8: ТЕХНИЧЕСКОЕ СОСТОЯНИЕ И 4 ПРОСТЫХ ШАГА ДОЖИМА В ТОП-5 ──────────
function slide8() {
  const steps = [
    { num: '01', title: 'Усилить заголовки (сниппеты) страниц на 8–12 местах', desc: 'Добавить в видимый заголовок выдачи расчёт цены на калькуляторе, льготу до 1 500 м² без экспертизы и допуск СРО — это поднимет кликабельность (CTR) тех же показов с 1,3 % до 5–8 %.' },
    { num: '02', title: 'Дожать 24 страницы со 2-й страницы Яндекса в ТОП-5', desc: 'Связать статьи и новые микро-калькуляторы Q1 2027 внутренними ссылками с коммерческими страницами складов, автосервисов, магазинов и главного раздела РнС.' },
    { num: '03', title: 'Укрепить коммерческие страницы свежими реальными кейсами', desc: 'Добавить на посадочные по типам объектов и округам МО факты введённых объектов конца 2026 года (Дмитров, Семёновское, Истра, Кудрино) — Яндекс высоко поднимает страницы с документами.' },
    { num: '04', title: 'Разгонять ИКС (10 → 30+) и поведенческие сигналы', desc: 'Регулярные переходы реальных предпринимателей из MAX, Telegram, Дзена и личной колонки ГИПа на VC.ru ускоряют закрепление коммерческих ключей в первой пятёрке.' },
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${chrome(8, 'Технический паспорт и план роста кликов')}
    <text x="76" y="152" font-family="Manrope" font-size="42" font-weight="800" fill="#151822" letter-spacing="-1">ЗДОРОВЬЕ САЙТА В ВЕБМАСТЕРЕ И 4 ШАГА РОСТА ПЕРЕХОДОВ</text>
    <text x="76" y="192" font-family="Manrope" font-size="19.5" font-weight="600" fill="#64748B">Техническая база полностью вычищена — дальше работаем над переводом накопленных показов в ежедневные клики и заявки</text>

    <!-- Левая карточка: Паспорт Вебмастера -->
    <rect x="76" y="232" width="600" height="744" rx="24" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <text x="114" y="288" font-family="Manrope" font-size="25" font-weight="800" fill="#151822">Паспорт Яндекс.Вебмастера</text>
    <text x="114" y="318" font-family="Manrope" font-size="15.5" font-weight="600" fill="#64748B">Срез на 26 декабря 2026 года</text>

    ${[
      ['Фатальные и критические ошибки', '0 ошибок', '#16A34A', 'Все проверки диагностики Вебмастера чистые'],
      ['Страниц в поиске Яндекса', '178 страниц', '#151822', '+58 страниц добавилось за декабрь 2026'],
      ['Индекс качества сайта (ИКС)', '10 (базовый)', '#2563EB', 'Присвоен с августа, цель 2027 года — 30–50'],
      ['Карта сайта sitemap.xml и SSL', '100 % в норме', '#16A34A', 'IndexNow подключён, Clean-param настроен'],
      ['Второй поисковик (Google)', '28 визитов / дек.', '#FF5A1F', 'Обогнал прошлые месяцы в 2,8 раза без затрат'],
    ].map((m, idx) => {
      const y = 352 + idx * 118;
      return `
        <rect x="114" y="${y}" width="524" height="98" rx="16" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>
        <text x="138" y="${y + 34}" font-family="Manrope" font-size="15" font-weight="700" fill="#64748B">${esc(m[0])}</text>
        <text x="614" y="${y + 38}" text-anchor="end" font-family="Manrope" font-size="21" font-weight="800" fill="${m[2]}">${esc(m[1])}</text>
        <text x="138" y="${y + 72}" font-family="Manrope" font-size="15" font-weight="600" fill="#334155">${esc(m[3])}</text>
      `;
    }).join('')}

    <!-- Правая колонка: 4 шага -->
    ${steps.map((s, idx) => {
      const y = 232 + idx * 190;
      return `
        <rect x="712" y="${y}" width="1132" height="170" rx="22" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
        <rect x="744" y="${y + 36}" width="64" height="64" rx="16" fill="${idx === 0 ? '#FF5A1F' : '#151822'}"/>
        <text x="776" y="${y + 78}" text-anchor="middle" font-family="Manrope" font-size="25" font-weight="800" fill="#FFFFFF">${s.num}</text>
        <text x="834" y="${y + 52}" font-family="Manrope" font-size="22.5" font-weight="800" fill="#151822">${esc(s.title)}</text>
        ${wrapWords(s.desc, 94, 3).map((ln, li) => `<text x="834" y="${y + 88 + li * 26}" font-family="Manrope" font-size="16.8" font-weight="600" fill="#475569">${esc(ln)}</text>`).join('')}
      `;
    }).join('')}
  </svg>`;
}

async function main() {
  const slides = [slide1(), slide2(), slide3(), slide4(), slide5(), slide6(), slide7(), slide8()];
  const doc = new PDFDocument({ size: [W, H], margin: 0, autoFirstPage: false });
  const stream = fs.createWriteStream(OUT_PDF);
  doc.pipe(stream);

  for (let i = 0; i < slides.length; i++) {
    const png = new Resvg(slides[i], {
      font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
      fitTo: { mode: 'width', value: W },
    }).render().asPng();

    const pPath = path.join(PREVIEW_DIR, `slide-${i + 1}.png`);
    fs.writeFileSync(pPath, png);
    doc.addPage({ size: [W, H], margin: 0 });
    doc.image(png, 0, 0, { width: W, height: H });
    console.log(`✓ Rendered slide ${i + 1}/${slides.length}`);
  }

  doc.end();
  await new Promise((res, rej) => { stream.on('finish', res); stream.on('error', rej); });
  console.log(`READY: ${OUT_PDF} (${Math.round(fs.statSync(OUT_PDF).size / 1024)} KB)`);
}

main().catch(err => { console.error(err); process.exit(1); });
