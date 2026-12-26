#!/usr/bin/env node
/**
 * Генератор клиентской презентации PDF (7 слайдов 16:9, 1920x1080) в фирменном светлом стиле «Сфера»:
 * «SEO-план на 2027 год: выход на плато 750–800 уникальных страниц без потери качества и каннибализации».
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/pdf-studio';
const require = createRequire(`${STUDIO}/package.json`);
const { Resvg } = require('@resvg/resvg-js');
const PDFDocument = require('pdfkit');

const ROOT = '/home/agywork/projects/sfera';
const OUT_PDF = path.join(ROOT, 'docs/files/semantics/2026-12-26-seo-plan-2027-800-pages.pdf');
const PREVIEW_DIR = '/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/seo_2027_slides';
fs.mkdirSync(PREVIEW_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });

const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');
const FONT_FILES = [400, 500, 600, 700, 800].map(w => `${STUDIO}/fonts/Manrope-${w}.ttf`);

const W = 1920;
const H = 1080;
const TOTAL = 7;

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function gridBg() {
  return `
    <rect width="${W}" height="${H}" fill="#F7F8FC"/>
    <defs>
      <pattern id="gr" width="48" height="48" patternUnits="userSpaceOnUse">
        <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#EAEFF7" stroke-width="1"/>
      </pattern>
      <filter id="sh" x="-4%" y="-4%" width="108%" height="114%">
        <feDropShadow dx="0" dy="8" stdDeviation="14" flood-color="#151822" flood-opacity="0.05"/>
      </filter>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#gr)"/>
  `;
}

function chrome(slideNum, sectionLabel) {
  return `
    <image href="data:image/png;base64,${LOGO_B64}" x="72" y="42" width="44" height="44"/>
    <text x="128" y="75" font-family="Manrope" font-size="34" font-weight="800" fill="#151822" letter-spacing="-0.8">сфера</text>
    <line x1="254" y1="44" x2="254" y2="84" stroke="#D5DCE6" stroke-width="1.6"/>
    <text x="274" y="61" font-family="Manrope" font-size="13" font-weight="700" fill="#4A5365" letter-spacing="0.7">ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ</text>
    <text x="274" y="79" font-family="Manrope" font-size="13" font-weight="600" fill="#7D8699" letter-spacing="0.5">${esc(sectionLabel.toUpperCase())}</text>
    <text x="${W - 72}" y="70" text-anchor="end" font-family="Manrope" font-size="16" font-weight="800" fill="#646E82">0${slideNum} / 0${TOTAL}</text>
    <line x1="72" y1="${H - 62}" x2="${W - 72}" y2="${H - 62}" stroke="#E3E8F2" stroke-width="1.5"/>
    <text x="72" y="${H - 26}" font-family="Manrope" font-size="16" font-weight="500" fill="#7D8699">Стратегический SEO-план на 2027 год · Выход на плато 750–800 уникальных страниц</text>
    <text x="${W - 72}" y="${H - 26}" text-anchor="end" font-family="Manrope" font-size="17" font-weight="800" fill="#151822">проектирование-под-ключ.рф</text>
  `;
}

function wrapSlide(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${gridBg()}
    ${inner}
  </svg>`;
}

// ── SLIDE 1: ТИТУЛЬНЫЙ ───────────────────────────────────────────────────────
const slide1 = wrapSlide(`
  <circle cx="${W - 60}" cy="96" r="285" fill="none" stroke="#FF5A1F" stroke-width="14"/>
  <circle cx="${W - 60}" cy="96" r="248" fill="none" stroke="#FF5A1F" stroke-width="4"/>

  <image href="data:image/png;base64,${LOGO_B64}" x="88" y="72" width="60" height="60"/>
  <text x="164" y="118" font-family="Manrope" font-size="48" font-weight="800" fill="#151822" letter-spacing="-1">сфера</text>
  <line x1="336" y1="74" x2="336" y2="128" stroke="#D5DCE6" stroke-width="2"/>
  <text x="362" y="98" font-family="Manrope" font-size="17" font-weight="700" fill="#2A3040" letter-spacing="0.6">ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ</text>
  <text x="362" y="124" font-family="Manrope" font-size="16" font-weight="500" fill="#646E82">проектирование-под-ключ.рф · Москва, Московская область и Тверь</text>

  <rect x="88" y="206" width="460" height="44" rx="22" fill="#FFF0EA" stroke="#FFD2C0" stroke-width="1.5"/>
  <circle cx="114" cy="228" r="6" fill="#FF5A1F"/>
  <text x="132" y="234" font-family="Manrope" font-size="16" font-weight="800" fill="#D8430E" letter-spacing="0.7">СТРАТЕГИЯ SEO И АРХИТЕКТУРА САЙТА · 2027</text>

  <text x="88" y="346" font-family="Manrope" font-size="74" font-weight="800" fill="#151822" letter-spacing="-2">ПЛАН ВЫХОДА НА ПЛАТО</text>
  <text x="88" y="436" font-family="Manrope" font-size="74" font-weight="800" fill="#FF5A1F" letter-spacing="-2">750–800 УНИКАЛЬНЫХ СТРАНИЦ</text>
  <text x="88" y="504" font-family="Manrope" font-size="27" font-weight="500" fill="#4B5568">Системный рост с 206 до 786 страниц за 12 месяцев: без «воды», без шаблонного гео-спама и с пересечением &lt; 2 %</text>

  ${[
    ['206 → 786', 'индексируемых страниц', '+580 новых URL за 2027 год (~48/мес)'],
    ['7 кластеров', 'коммерции, гео и пользы', 'Подтипы зданий, РнС, ПП №87, ВРИ, кейсы'],
    ['< 2,0 %', 'пересечение по шинглам', 'Автоконтроль check-unique.py до выкладки'],
    ['4,0–5,0×', 'целевой рост органики', 'Яндекс + Google + ИИ-ответы (GEO/AEO)'],
  ].map((k, i) => {
    const x = 88 + i * 442;
    const dark = i === 3;
    return `
      <rect x="${x}" y="596" width="416" height="248" rx="24" fill="${dark ? '#151822' : '#FFFFFF'}" stroke="${dark ? '#151822' : '#E3E8F2'}" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 34}" y="692" font-family="Manrope" font-size="56" font-weight="800" fill="${dark ? '#FF6B35' : '#151822'}" letter-spacing="-1.5">${esc(k[0])}</text>
      <text x="${x + 34}" y="746" font-family="Manrope" font-size="22" font-weight="800" fill="${dark ? '#FFFFFF' : '#1E2433'}">${esc(k[1])}</text>
      <text x="${x + 34}" y="786" font-family="Manrope" font-size="18" font-weight="500" fill="${dark ? '#A0AABF' : '#646E82'}">${esc(k[2])}</text>
    `;
  }).join('')}

  <text x="88" y="${H - 42}" font-family="Manrope" font-size="18" font-weight="500" fill="#7D8699">Декабрь 2026 · На базе семантического ядра Wordstat API v2 и аудита 206 страниц сайта</text>
  <text x="${W - 88}" y="${H - 42}" text-anchor="end" font-family="Manrope" font-size="19" font-weight="800" fill="#151822">ООО «СФЕРА» · СРО-И-036-18122012</text>
`);

// ── SLIDE 2: СТРУКТУРА 786 СТРАНИЦ ПО 7 КЛАСТЕРАМ ───────────────────────────
const clusters = [
  ['A. Узкие подтипы зданий (/proektirovanie/*)', 15, 95, 110, '#FF5A1F', 'Холодильные склады, цеха ХАССП, СТО фур, мойки, ФОК, склады ЛВЖ, краны'],
  ['B. РнС, РнВ и ЗОС (/razreshenie-na-stroitelstvo/*)', 18, 65, 83, '#E04F16', 'РнС до и >1 500 м², продление, изменения, 2 очереди, аренда ДГИ/КУИ, ЗОС'],
  ['C. Разделы ПД (ПП №87) и ЗОУИТ (/uslugi/*)', 30, 75, 105, '#2563EB', 'Все разделы ПЗУ..СМ, изыскания, АГО, 257-ФЗ, 8 аэродромов МО/СЭЗ, ЗСО'],
  ['D. Фактологические гео-паспорта (/v-<округ>/)', 36, 115, 151, '#0D9488', '50+ округов МО, 12 округов Москвы (ТиНАО) и Тверь/М-11: ЗОУИТ и кейсы'],
  ['E. Реальные кейсы с РнС и РнВ (/proekty/*)', 18, 50, 68, '#16A34A', 'По 4 объекта в месяц из архива 1 500+ проектов: фото, ТЭП, № РнС/РнВ'],
  ['F. Прикладная энциклопедия ГИПа (/articles/*)', 78, 135, 213, '#4F46E5', 'Разборы ГПЗУ, отказов РПГУ, ст. 49 ГрК, ТУ и обмеров 5 % без дублей'],
  ['G. Калькуляторы и Справочник ВРИ (/instrumenty/*)', 2, 45, 47, '#D97706', '7 интерактивных инженерных калькуляторов + 38 карточек кодов ВРИ'],
];

const slide2 = wrapSlide(`
  ${chrome(2, 'Целевая структура плато · 786 страниц')}
  <text x="72" y="156" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">Из чего складывается плато 786 уникальных страниц (без «воды»)</text>
  <text x="72" y="198" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">Каждая новая страница закрывает самостоятельный коммерческий, локальный или расчётный запрос застройщика (+9 системных хабов)</text>

  <rect x="72" y="230" width="1776" height="750" rx="24" fill="#FFFFFF" stroke="#E3E8F2" stroke-width="1.5" filter="url(#sh)"/>
  <!-- Header row -->
  <rect x="96" y="252" width="1728" height="52" rx="12" fill="#F1F4FA"/>
  <text x="120" y="285" font-family="Manrope" font-size="15.5" font-weight="800" fill="#4A5365">КЛАСТЕР И URL-КОНТУР</text>
  <text x="780" y="285" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#4A5365">БАЗА 2026</text>
  <text x="905" y="285" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#FF5A1F">+ В 2027</text>
  <text x="1030" y="285" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#151822">ПЛАТО</text>
  <text x="1115" y="285" font-family="Manrope" font-size="15.5" font-weight="800" fill="#4A5365">ЗА СЧЁТ ЧЕГО СТРАНИЦЫ 100 % УНИКАЛЬНЫ И ПОЛЕЗНЫ</text>

  ${clusters.map((c, idx) => {
    const y = 320 + idx * 84;
    const barW = Math.round((c[3] / 220) * 180);
    return `
      <line x1="96" y1="${y + 72}" x2="1824" y2="${y + 72}" stroke="#EEF2F8" stroke-width="1.5"/>
      <rect x="116" y="${y + 14}" width="10" height="42" rx="5" fill="${c[4]}"/>
      <text x="140" y="${y + 42}" font-family="Manrope" font-size="19.5" font-weight="800" fill="#151822">${esc(c[0])}</text>
      <text x="780" y="${y + 43}" text-anchor="middle" font-family="Manrope" font-size="21" font-weight="700" fill="#646E82">${c[1]}</text>
      <rect x="853" y="${y + 14}" width="104" height="42" rx="12" fill="#FFF1EB"/>
      <text x="905" y="${y + 42}" text-anchor="middle" font-family="Manrope" font-size="21" font-weight="800" fill="#FF5A1F">+${c[2]}</text>
      <text x="1030" y="${y + 43}" text-anchor="middle" font-family="Manrope" font-size="23" font-weight="800" fill="#151822">${c[3]}</text>
      <text x="1115" y="${y + 34}" font-family="Manrope" font-size="17" font-weight="600" fill="#333C4E">${esc(c[5])}</text>
      <rect x="1115" y="${y + 46}" width="${barW}" height="8" rx="4" fill="${c[4]}" fill-opacity="0.85"/>
    `;
  }).join('')}

  <!-- Total row -->
  <rect x="96" y="908" width="1728" height="54" rx="14" fill="#151822"/>
  <text x="130" y="943" font-family="Manrope" font-size="20" font-weight="800" fill="#FFFFFF">ИТОГО С УЧЁТОМ 9 СИСТЕМНЫХ ХАБОВ:</text>
  <text x="780" y="943" text-anchor="middle" font-family="Manrope" font-size="21" font-weight="800" fill="#A0AABF">206 стр.</text>
  <text x="905" y="943" text-anchor="middle" font-family="Manrope" font-size="21" font-weight="800" fill="#FF6B35">+580 стр.</text>
  <text x="1030" y="943" text-anchor="middle" font-family="Manrope" font-size="23" font-weight="800" fill="#34D399">786 стр.</text>
  <text x="1115" y="942" font-family="Manrope" font-size="17.5" font-weight="700" fill="#E2E8F0">Выход на плато 750–800 стр. к Q4 2027 и удержание ТОП-3</text>
`);

// ── SLIDE 3: ГЛУБОКАЯ КОММЕРЦИЯ И ИНСТРУМЕНТЫ-МАГНИТЫ ───────────────────────
const slide3 = wrapSlide(`
  ${chrome(3, 'Коммерческие кластеры A, B, C и G')}
  <text x="72" y="156" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">Точки роста коммерческого трафика: узкие объекты, ВРИ и 7 калькуляторов</text>
  <text x="72" y="198" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">Уходим от общих фраз к точным задачам инвестора, где конверсия в заявку в 2,5–3 раза выше широких запросов</text>

  ${[
    {
      badge: 'КЛАСТЕР A · +95 СТРАНИЦ',
      title: 'Узкие подтипы зданий по технологии',
      color: '#FF5A1F',
      items: [
        'Склады (22 стр.): мультитемпературные, −24 °C, класс A/B+, ЛВЖ (кат. А/Б), GDP фармсклады, фулфилмент, СВХ',
        'Производства (28 стр.): пищевые цеха по ХАССП, металлообработка, краны до 10 т и >10 т (ОПО), ЖБИ, химия',
        'Ритейл и СТО (28 стр.): магазины под ТЗ «Пятёрочки»/«Магнита», грузовые СТО фур, мойки самообслуживания',
        'Спорт, медицина, АБК (17 стр.): ФОК, крытые падел-корты, клиники с КТ/рентгеном, АБК заводов, апарт-отели'
      ]
    },
    {
      badge: 'КЛАСТЕРЫ B + C · +140 СТРАНИЦ',
      title: 'РнС/РнВ, разделы ПП №87 и ЗОУИТ',
      color: '#2563EB',
      items: [
        'Пораздельные страницы ПП РФ № 87 (18 стр.): ПЗУ, КМ/КЖ, ИОС1–5, ТХ, ПОС, ООС, ПБ, СТУ, сметы',
        '8 персональных страниц приаэродромных зон: Шереметьево, Домодедово, Внуково, Жуковский, Чкаловский, Кубинка, Остафьево, Мигалово + СЭЗ',
        'Примыкания Мосавтодор/Росавтодор (257-ФЗ), пояса ЗСО Москвы, МОКТУ, ГУКН, ФСО, вынос сетей Россетей',
        'Сценарии РнС и РнВ (65 стр.): стройка в 2 очереди, продление, смена застройщика, получение ЗОС по типам зданий'
      ]
    },
    {
      badge: 'КЛАСТЕР G · +45 СТРАНИЦ-МАГНИТОВ',
      title: '7 микро-калькуляторов + 38 кодов ВРИ',
      color: '#16A34A',
      items: [
        'Калькулятор 1–2: Проверка обязательности экспертизы (ст. 49 ГрК + ОПО + СЗЗ) и Расчёт платы за смену ВРИ в МО',
        'Калькулятор 3–4: Сколько м² здания встанет на участок (отступы + парковки) и Нужны ли пожарные резервуары (СП 8.13130)',
        'Калькулятор 5–7: Класс и радиус СЗЗ (СанПиН 1200-03), График от ГПЗУ до РнВ, Объём геологии и топосъёмки',
        '38 страниц Справочника кодов ВРИ Росреестра (4.4, 6.9, 4.9.1.4, 6.0–6.8 и др.): что можно строить без отказа на РПГУ'
      ]
    }
  ].map((box, i) => {
    const x = 72 + i * 604;
    return `
      <rect x="${x}" y="242" width="568" height="732" rx="24" fill="#FFFFFF" stroke="#E3E8F2" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x + 32}" y="276" width="310" height="38" rx="19" fill="${box.color}" fill-opacity="0.12"/>
      <text x="${x + 187}" y="301" text-anchor="middle" font-family="Manrope" font-size="14.5" font-weight="800" fill="${box.color}">${esc(box.badge)}</text>
      <text x="${x + 32}" y="362" font-family="Manrope" font-size="27" font-weight="800" fill="#151822">${esc(box.title)}</text>
      <line x1="${x + 32}" y1="388" x2="${x + 536}" y2="388" stroke="#ECEFF6" stroke-width="1.5"/>
      ${box.items.map((it, idx) => {
        const words = it.split(' ');
        const lines = [];
        let cur = '';
        for (const w of words) {
          if ((cur + ' ' + w).trim().length > 42 && cur) { lines.push(cur); cur = w; }
          else cur = (cur + ' ' + w).trim();
        }
        if (cur) lines.push(cur);
        const yBase = 432 + idx * 134;
        return `
          <circle cx="${x + 46}" cy="${yBase - 7}" r="7" fill="${box.color}"/>
          ${lines.map((ln, li) => `<text x="${x + 68}" y="${yBase + li * 27}" font-family="Manrope" font-size="18.5" font-weight="600" fill="#2D3648">${esc(ln)}</text>`).join('')}
        `;
      }).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 4: АНТИ-ДОРВЕЙНЫЙ СТАНДАРТ ГЕО-СТРАНИЦ (151 СТРАНИЦА БЕЗ ШАБЛОНОВ) ─
const slide4 = wrapSlide(`
  ${chrome(4, 'Региональный кластер D · 151 гео-страница без дублей')}
  <text x="72" y="156" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">Как сделать 151 гео-страницу МО, Москвы и Твери уникальной на 98 %+</text>
  <text x="72" y="198" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">Вместо автозамены города в одном тексте — инженерный JSON-паспорт каждого городского округа с реальными ЗОУИТ и кейсами</text>

  <!-- Left: Bad vs Good -->
  <rect x="72" y="244" width="856" height="330" rx="24" fill="#261218" filter="url(#sh)"/>
  <text x="110" y="296" font-family="Manrope" font-size="17" font-weight="800" fill="#FCA5A5" letter-spacing="0.8">ЧЕГО МЫ КАТЕГОРИЧЕСКИ НЕ ДЕЛАЕМ (РИСК ФИЛЬТРА МПК ЯНДЕКСА)</text>
  <text x="110" y="346" font-family="Manrope" font-size="26" font-weight="800" fill="#FFFFFF">Шаблонные гео-дорвеи с заменой топонима</text>
  <text x="110" y="396" font-family="Manrope" font-size="19.5" font-weight="500" fill="#F8D7DA">× Одинаковый текст «Проектирование складов в Химках / Подольске / Клину»</text>
  <text x="110" y="438" font-family="Manrope" font-size="19.5" font-weight="500" fill="#F8D7DA">× Пересечение по шинглам 60–85 % → склейка и вылет из индекса Веги</text>
  <text x="110" y="480" font-family="Manrope" font-size="19.5" font-weight="500" fill="#F8D7DA">× Нулевая польза для застройщика → высокий отказ и просадка поведенческих</text>
  <text x="110" y="528" font-family="Manrope" font-size="18" font-weight="700" fill="#FCA5A5">Заблокировано нашим автотестом scripts/check-unique.py --limit 2</text>

  <rect x="964" y="244" width="884" height="330" rx="24" fill="#0B291E" filter="url(#sh)"/>
  <text x="1002" y="296" font-family="Manrope" font-size="17" font-weight="800" fill="#6EE7B7" letter-spacing="0.8">НАШ СТАНДАРТ «СФЕРЫ» (ФАКТОЛОГИЧЕСКИЙ ПАСПОРТ ОКРУГА)</text>
  <text x="1002" y="346" font-family="Manrope" font-size="26" font-weight="800" fill="#FFFFFF">Реальная градостроительная специфика территории</text>
  <text x="1002" y="396" font-family="Manrope" font-size="19.5" font-weight="600" fill="#D1FAE5">• Конкретный аэродром округа (Шереметьево / Домодедово / Чкаловский / Мигалово)</text>
  <text x="1002" y="438" font-family="Manrope" font-size="19.5" font-weight="600" fill="#D1FAE5">• Водные пояса ЗСО (канал им. Москвы, Москва-река, Клязьма, Иваньковское вдхр.)</text>
  <text x="1002" y="480" font-family="Manrope" font-size="19.5" font-weight="600" fill="#D1FAE5">• Трассы и промзоны округа (ЦКАД, М-1..М-11, технопарки, РЭС Россетей и ГРС)</text>
  <text x="1002" y="528" font-family="Manrope" font-size="18" font-weight="800" fill="#34D399">• Реальные кейсы РнС/РнВ «Сферы» в этом или соседнем округе + местные ПЗЗ</text>

  <!-- Bottom 3 Geo tiers -->
  ${[
    ['50+ городских округов МО', '96 страниц (Проектирование + РнС)', 'Раздельные страницы под проектирование и под получение РнС в самых ёмких пром-округах (Дмитров, Истра, Химки, Солнечногорск, Домодедово, Подольск, Раменское, Люберцы, Балашиха, Богородский, Ступино, Одинцово и др.).'],
    ['12 округов Москвы (акцент ТиНАО)', '28 страниц (АГР + Мосгосстройнадзор)', 'Новая Москва (ТиНАО — главный кластер складов и технопарков столицы) + редевелопмент промзон ЮВАО, ЮАО, САО, СВАО, ЗАО с регламентом Москомархитектуры (АГР) и ДГИ.'],
    ['Тверь и коридор трассы М-11', '27 страниц (ЦФО без конкуренции)', 'Тверь, Калининский округ, Конаково/Завидово, Торжок, Вышний Волочёк, Ржев, Кимры, Бологое — низкая конкуренция в выдаче при высоком спросе на промсклады и АПК вдоль М-11.']
  ].map((g, i) => {
    const x = 72 + i * 604;
    return `
      <rect x="${x}" y="608" width="568" height="360" rx="24" fill="#FFFFFF" stroke="#E3E8F2" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 34}" y="664" font-family="Manrope" font-size="26" font-weight="800" fill="#151822">${esc(g[0])}</text>
      <text x="${x + 34}" y="702" font-family="Manrope" font-size="18" font-weight="800" fill="#FF5A1F">${esc(g[1])}</text>
      <line x1="${x + 34}" y1="726" x2="${x + 534}" y2="726" stroke="#ECEFF6" stroke-width="1.5"/>
      ${(() => {
        const words = g[2].split(' ');
        const lines = [];
        let cur = '';
        for (const w of words) {
          if ((cur + ' ' + w).trim().length > 44 && cur) { lines.push(cur); cur = w; }
          else cur = (cur + ' ' + w).trim();
        }
        if (cur) lines.push(cur);
        return lines.map((ln, li) => `<text x="${x + 34}" y="${768 + li * 30}" font-family="Manrope" font-size="18.5" font-weight="500" fill="#3B4458">${esc(ln)}</text>`).join('');
      })()}
    `;
  }).join('')}
`);

// ── SLIDE 5: ПОМЕСЯЧНЫЙ ГРАФИК РОСТА 206 → 786 СТРАНИЦ В 2027 ГОДУ ──────────
const months = [
  ['Дек 26', 206, 'База'],
  ['Янв', 252, '+46'],
  ['Фев', 300, '+48'],
  ['Мар', 350, '+50'],
  ['Апр', 402, '+52'],
  ['Май', 454, '+52'],
  ['Июн', 504, '+50'],
  ['Июл', 556, '+52'],
  ['Авг', 608, '+52'],
  ['Сен', 660, '+52'],
  ['Окт', 710, '+50'],
  ['Ноя', 758, '+48'],
  ['Дек 27', 786, 'Плато'],
];

const slide5 = wrapSlide(`
  ${chrome(5, 'Дорожная карта 2027 · Помесячный график выпуска')}
  <text x="72" y="156" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">Помесячная траектория выхода на плато 750–800 страниц (2027 год)</text>
  <text x="72" y="198" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">Ритмичный выпуск по ~48–52 страницы в месяц (11–12 проверенных страниц в неделю) — естественная скорость для поисковых роботов</text>

  <!-- Bar chart card -->
  <rect x="72" y="236" width="1776" height="440" rx="24" fill="#FFFFFF" stroke="#E3E8F2" stroke-width="1.5" filter="url(#sh)"/>
  <!-- Target plateau band 700..800 -->
  <rect x="116" y="274" width="1688" height="58" rx="10" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1.5" stroke-dasharray="8,6"/>
  <text x="144" y="310" font-family="Manrope" font-size="16" font-weight="800" fill="#059669">ЦЕЛЕВОЙ КОРИДОР ПЛАТО: 700 – 800 УНИКАЛЬНЫХ СТРАНИЦ (ДОСТИГАЕТСЯ В Q4 2027)</text>

  ${months.map((m, i) => {
    const x = 134 + i * 128;
    const maxH = 310;
    const h = Math.round((m[1] / 820) * maxH);
    const y = 594 - h;
    const isPlateau = m[1] >= 700;
    const isStart = i === 0;
    const fill = isStart ? '#64748B' : (isPlateau ? '#10B981' : '#FF5A1F');
    return `
      <rect x="${x}" y="${y}" width="84" height="${h}" rx="12" fill="${fill}"/>
      <text x="${x + 42}" y="${y - 12}" text-anchor="middle" font-family="Manrope" font-size="21" font-weight="800" fill="#151822">${m[1]}</text>
      <text x="${x + 42}" y="${y + 28}" text-anchor="middle" font-family="Manrope" font-size="14" font-weight="800" fill="#FFFFFF">${m[2]}</text>
      <text x="${x + 42}" y="628" text-anchor="middle" font-family="Manrope" font-size="17" font-weight="700" fill="#4A5365">${m[0]}</text>
    `;
  }).join('')}

  <!-- 4 Quarterly milestones -->
  ${[
    ['Q1 (Янв–Мар): 206 → 350 стр.', 'Калькуляторы + Ядро типов и ПП №87', '3 микро-калькулятора, 8 приаэродромных зон, 18 разделов ПП №87, первые 18 карточек ВРИ, 28 подтипов складов/цехов и 12 кейсов.'],
    ['Q2 (Апр–Июн): 350 → 504 стр.', 'Москва (ТиНАО) + Согласования и ВРИ', 'Калькуляторы платы за ВРИ и СЗЗ, 12 округов Москвы, 18 округов ЦКАД, весь справочник 38 кодов ВРИ, 15 страниц ЗОС и РнВ.'],
    ['Q3 (Июл–Сен): 504 → 660 стр.', 'Тверь/М-11 + Все 50+ округов МО', 'ФОК/медцентры/АБК, 27 гео-страниц Твери и М-11, закрытие всех городских округов МО, ТЗ федеральных ритейл-сетей и реконструкция.'],
    ['Q4 (Окт–Дек): 660 → 786 стр.', 'Выход на плато и удержание ТОП-3', 'Переход через отметку 710 стр. в октябре, стабилизация на 786 стр. в декабре, дожим CTR позиций 4–12 и обновление норм на 2028 год.']
  ].map((q, i) => {
    const x = 72 + i * 452;
    return `
      <rect x="${x}" y="704" width="424" height="272" rx="22" fill="#FFFFFF" stroke="#E3E8F2" stroke-width="1.5" filter="url(#sh)"/>
      <text x="${x + 28}" y="752" font-family="Manrope" font-size="21" font-weight="800" fill="#FF5A1F">${esc(q[0])}</text>
      <text x="${x + 28}" y="788" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">${esc(q[1])}</text>
      <line x1="${x + 28}" y1="808" x2="${x + 396}" y2="808" stroke="#ECEFF6" stroke-width="1.5"/>
      ${(() => {
        const words = q[2].split(' ');
        const lines = [];
        let cur = '';
        for (const w of words) {
          if ((cur + ' ' + w).trim().length > 34 && cur) { lines.push(cur); cur = w; }
          else cur = (cur + ' ' + w).trim();
        }
        if (cur) lines.push(cur);
        return lines.map((ln, li) => `<text x="${x + 28}" y="${844 + li * 27}" font-family="Manrope" font-size="16.5" font-weight="500" fill="#4A5365">${esc(ln)}</text>`).join('');
      })()}
    `;
  }).join('')}
`);

// ── SLIDE 6: 6 ТЕХНИЧЕСКИХ ГЕЙТОВ КАЧЕСТВА И SEO-ПРОРАБОТКИ ─────────────────
const gates = [
  ['01 · Матрица интентов (0 каннибализации)', 'Скрипт check-temy.py блокирует дубли до написания: коммерция (/proektirovanie/, /uslugi/), право (/razreshenie-na-stroitelstvo/), гео (/v-*/), инфо (/articles/) и ВРИ строго разведены.'],
  ['02 · Порог уникальности < 2 % по шинглам', 'Автопроверка check-unique.py --limit 2 сверяет каждую новую страницу со всеми 786 URL сайта, а также со статьями Дзена и VC. При совпадении > 3 % публикация отклоняется.'],
  ['03 · Инженерный паспорт страницы (E-E-A-T)', 'Обязательный минимум: живые цены из единого ядра project-price.js, статьи ГрК РФ/СП/СанПиН, блок разбора ошибок ГИПа, карточка реального кейса РнС/РнВ + допуск СРО-И-036-18122012.'],
  ['04 · Хабовая перелинковка ≤ 3 кликов', 'Двусторонняя связка Статья — Услуга — Кейс — Округ МО + HTML-карта /karta-sayta/ и авто-sitemap.xml. Вес равномерно течёт к высокомаржинальным коммерческим страницам.'],
  ['05 · Schema.org + GEO под ИИ-поиск', 'Разметка Service, Offer, TechArticle, FAQPage, BreadcrumbList + прямой ответ-таблица в первых 350 знаках для попадания в ответы Яндекс Нейро, ChatGPT Search и Perplexity.'],
  ['06 · Статический HTML (< 1,2 с) + IndexNow', 'Сборка Next.js 14 static export без лишнего JS (strip-next-js.mjs) держит идеальный Core Web Vitals на мобильных, а IndexNow отправляет новые URL в поиск за секунды после деплоя.'],
];

const slide6 = wrapSlide(`
  ${chrome(6, 'Контроль качества · Техническое SEO и GEO')}
  <text x="72" y="156" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">6 автоматических барьеров качества перед выкладкой каждой страницы</text>
  <text x="72" y="198" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">Вся проверка уже автоматизирована в репозитории «Сферы» — слабая или неуникальная страница технически не попадает в прод</text>

  ${gates.map((g, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 72 + col * 904;
    const y = 242 + row * 246;
    const words = g[1].split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > 64 && cur) { lines.push(cur); cur = w; }
      else cur = (cur + ' ' + w).trim();
    }
    if (cur) lines.push(cur);
    return `
      <rect x="${x}" y="${y}" width="872" height="220" rx="24" fill="#FFFFFF" stroke="#E3E8F2" stroke-width="1.5" filter="url(#sh)"/>
      <rect x="${x + 28}" y="${y + 28}" width="8" height="164" rx="4" fill="${idx % 2 === 0 ? '#FF5A1F' : '#10B981'}"/>
      <text x="${x + 58}" y="${y + 66}" font-family="Manrope" font-size="25" font-weight="800" fill="#151822">${esc(g[0])}</text>
      ${lines.map((ln, li) => `<text x="${x + 58}" y="${y + 112 + li * 30}" font-family="Manrope" font-size="19" font-weight="500" fill="#434D63">${esc(ln)}</text>`).join('')}
    `;
  }).join('')}
`);

// ── SLIDE 7: РЕЖИМ ПЛАТО И KPI 2027 ─────────────────────────────────────────
const slide7 = wrapSlide(`
  ${chrome(7, 'Экономика и удержание плато · Итоги 2027')}
  <text x="72" y="156" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">Что происходит после выхода на плато 750–800 страниц и целевые KPI</text>
  <text x="72" y="198" font-family="Manrope" font-size="22" font-weight="500" fill="#5A6478">В Q4 2027 фокус переключается с количества URL на удержание ТОП-3, рост конверсии калькуляторов и обновление кейсов</text>

  <!-- KPI Comparison Table -->
  <rect x="72" y="242" width="1140" height="726" rx="24" fill="#FFFFFF" stroke="#E3E8F2" stroke-width="1.5" filter="url(#sh)"/>
  <text x="112" y="298" font-family="Manrope" font-size="24" font-weight="800" fill="#151822">Целевая динамика ключевых метрик сайта в 2027 году</text>

  <rect x="104" y="326" width="1076" height="50" rx="12" fill="#F1F4FA"/>
  <text x="128" y="358" font-family="Manrope" font-size="15.5" font-weight="800" fill="#4A5365">МЕТРИКА ПРОЕКТА</text>
  <text x="650" y="358" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#646E82">ДЕКАБРЬ 2026</text>
  <text x="845" y="358" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#FF5A1F">ИЮНЬ 2027 (Q2)</text>
  <text x="1055" y="358" text-anchor="middle" font-family="Manrope" font-size="15.5" font-weight="800" fill="#059669">ДЕКАБРЬ 2027</text>

  ${[
    ['Индексируемых страниц сайта', '206 стр.', '504 стр.', '786 стр.'],
    ['Охват целевых запросов (МСК + МО + Тверь)', '2 166 фраз', '~4 800 фраз', '8 500+ фраз'],
    ['Интерактивных инженерных калькуляторов', '2 шт.', '6 шт.', '9 шт.'],
    ['Упакованных реальных кейсов с РнС / РнВ', '18 объектов', '42 объекта', '68 объектов'],
    ['Фактологических гео-паспортов округов', '36 стр.', '88 стр.', '151 стр.'],
    ['Попарное пересечение текстов (шинглы)', '< 2,0 %', '< 2,0 %', '< 2,0 %'],
    ['Органический B2B-трафик (к базе дек. 2026)', '1,0× (база)', '2,2× – 2,6×', '4,0× – 5,0×'],
  ].map((r, idx) => {
    const y = 398 + idx * 78;
    return `
      <line x1="104" y1="${y + 56}" x2="1180" y2="${y + 56}" stroke="#EEF2F8" stroke-width="1.5"/>
      <text x="128" y="${y + 34}" font-family="Manrope" font-size="19.5" font-weight="700" fill="#1E2433">${esc(r[0])}</text>
      <text x="650" y="${y + 34}" text-anchor="middle" font-family="Manrope" font-size="19.5" font-weight="600" fill="#646E82">${esc(r[1])}</text>
      <text x="845" y="${y + 34}" text-anchor="middle" font-family="Manrope" font-size="20" font-weight="800" fill="#FF5A1F">${esc(r[2])}</text>
      <rect x="975" y="${y + 6}" width="160" height="40" rx="12" fill="#ECFDF5"/>
      <text x="1055" y="${y + 33}" text-anchor="middle" font-family="Manrope" font-size="20" font-weight="800" fill="#059669">${esc(r[3])}</text>
    `;
  }).join('')}

  <!-- Right dark action card -->
  <rect x="1244" y="242" width="604" height="726" rx="24" fill="#151822" filter="url(#sh)"/>
  <rect x="1284" y="282" width="290" height="40" rx="20" fill="#FF5A1F"/>
  <text x="1429" y="308" text-anchor="middle" font-family="Manrope" font-size="15" font-weight="800" fill="#FFFFFF">РЕЖИМ ПЛАТО (С Q4 2027)</text>
  <text x="1284" y="374" font-family="Manrope" font-size="31" font-weight="800" fill="#FFFFFF">Как удерживать лидерство</text>
  <text x="1284" y="414" font-family="Manrope" font-size="31" font-weight="800" fill="#FF6B35">без раздувания сайта</text>

  ${[
    ['1. Дожим позиций 4–15 в ТОП-3', 'Ежемесячная выгрузка Яндекс.Вебмастера: точечное усиление Title, таблиц цен и FAQ на страницах в шаге от ТОП-3.'],
    ['2. Обновление кейсов и законов', 'Подстановка свежих выданных РнС/РнВ 2027 года и актуальных ставок МО в уже проиндексированные посадочные.'],
    ['3. Санитарная ревизия индекса', 'Если узкий URL за 90 дней не набрал показов — обогащаем фактурой или объединяем (301/контент) с родительским хабом.'],
    ['4. Дистрибуция без дублей', 'Каждая ключевая страница сайта получает уникальный спутник в Дзене, VC.ru, MAX и Reels для омниканального охвата.']
  ].map((b, idx) => {
    const y = 472 + idx * 120;
    const words = b[1].split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > 44 && cur) { lines.push(cur); cur = w; }
      else cur = (cur + ' ' + w).trim();
    }
    if (cur) lines.push(cur);
    return `
      <text x="1284" y="${y}" font-family="Manrope" font-size="20" font-weight="800" fill="#34D399">${esc(b[0])}</text>
      ${lines.map((ln, li) => `<text x="1284" y="${y + 30 + li * 25}" font-family="Manrope" font-size="16.5" font-weight="500" fill="#CBD5E1">${esc(ln)}</text>`).join('')}
    `;
  }).join('')}
`);

const slides = [slide1, slide2, slide3, slide4, slide5, slide6, slide7];

async function build() {
  const doc = new PDFDocument({ size: [W, H], margin: 0, info: { Title: 'SEO-план 2027: выход на плато 750–800 уникальных страниц — ООО СФЕРА' } });
  const outStream = fs.createWriteStream(OUT_PDF);
  doc.pipe(outStream);

  slides.forEach((svg, i) => {
    const png = new Resvg(svg, {
      font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
      fitTo: { mode: 'width', value: W },
    }).render().asPng();

    const prevPath = path.join(PREVIEW_DIR, `slide-${i + 1}.png`);
    fs.writeFileSync(prevPath, png);

    if (i > 0) doc.addPage({ size: [W, H], margin: 0 });
    doc.image(png, 0, 0, { width: W, height: H });
  });

  doc.end();
  await new Promise(resolve => outStream.on('finish', resolve));
  console.log(`SEO 2027 PDF READY: ${OUT_PDF} (${Math.round(fs.statSync(OUT_PDF).size / 1024)} KB)`);
}

build().catch(err => { console.error(err); process.exit(1); });
