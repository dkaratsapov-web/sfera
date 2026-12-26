#!/usr/bin/env node
/**
 * Генератор 5 премиальных объёмных креативов 4:5 (1080x1350) для админки /admin/max/:
 * - ВЕРХНЯЯ ЧАСТЬ (строго в фирменном светлом стиле «Сферы»):
 *   официальный знак «сфера | ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ», двойная оранжевая дуга
 *   в правом верхнем углу, персиковая плашка-бейдж с точкой, тёмный + оранжевый заголовок.
 * - ОСНОВНАЯ ЧАСТЬ:
 *   фотореалистичная изометрическая 3D-диорама участка с геологическим срезом,
 *   4 парящие карточки-выноски 01..04 с 3D-бейджами и пунктирными пинами к узлам макета,
 *   объёмная оранжевая CTA-пилюля и подвал.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/reels-studio';
const require = createRequire(`${STUDIO}/package.json`);
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');

const ROOT = '/home/agywork/projects/sfera';
const FONT_DIR = '/home/agywork/.local/pdf-studio/fonts';
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));
const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');

const DIO_DIR = path.join(ROOT, 'public/admin/max/dioramas');
const OUT_DIR = path.join(ROOT, 'public/bot/import/proposals');
fs.mkdirSync(OUT_DIR, { recursive: true });

function esc(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 4 фиксированных слота карточек-выносок (чуть ниже светлой шапки 256px)
const BOX_SLOTS = [
  { x: 42,  y: 274, w: 410, h: 88, anchorY: 'bottom' }, // 01: верх-лево
  { x: 628, y: 274, w: 410, h: 88, anchorY: 'bottom' }, // 02: верх-право
  { x: 42,  y: 1046, w: 410, h: 88, anchorY: 'top' },   // 03: низ-лево
  { x: 628, y: 1046, w: 410, h: 88, anchorY: 'top' },   // 04: низ-право
];

async function renderDioramaCard(card, dioJpgPath, outJpgPath) {
  const accent = card.accent || '#FF5A1F';
  const darkInk = '#151822';
  const dioB64 = fs.readFileSync(dioJpgPath).toString('base64');
  const callouts = (card.callouts || []).slice(0, 4);

  let linesSvg = '';
  let boxesSvg = '';

  callouts.forEach((co, idx) => {
    const slot = BOX_SLOTS[idx];
    const startX = slot.x + Math.round(slot.w * (idx % 2 === 0 ? 0.56 : 0.44));
    const startY = slot.anchorY === 'bottom' ? (slot.y + slot.h - 2) : (slot.y + 2);
    const px = Number(co.pinX || 540);
    const py = Number(co.pinY || 680);
    const num = String(idx + 1).padStart(2, '0');

    linesSvg += `
      <line x1="${startX}" y1="${startY}" x2="${px}" y2="${py}" stroke="#FFFFFF" stroke-width="5.5" stroke-opacity="0.84" stroke-linecap="round"/>
      <line x1="${startX}" y1="${startY}" x2="${px}" y2="${py}" stroke="${accent}" stroke-width="3.2" stroke-dasharray="9,6" stroke-linecap="round"/>
      <circle cx="${px}" cy="${py + 3}" r="12" fill="#10141E" fill-opacity="0.22"/>
      <circle cx="${px}" cy="${py}" r="11.5" fill="#FFFFFF"/>
      <circle cx="${px}" cy="${py}" r="6.8" fill="${accent}"/>
    `;

    boxesSvg += `
      <g transform="translate(${slot.x}, ${slot.y})">
        <rect x="0" y="10" width="${slot.w}" height="${slot.h}" rx="18" fill="#141824" fill-opacity="0.07"/>
        <rect x="2" y="5" width="${slot.w - 4}" height="${slot.h}" rx="18" fill="#141824" fill-opacity="0.06"/>
        <rect x="0" y="0" width="${slot.w}" height="${slot.h}" rx="18" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="1"/>
        <rect x="16" y="23" width="52" height="47" rx="12" fill="${accent}"/>
        <rect x="16" y="18" width="52" height="47" rx="12" fill="#222631"/>
        <text x="42" y="49" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">${num}</text>
        <text x="82" y="41" font-family="Manrope" font-size="20.5" font-weight="800" fill="#181B22">${esc(co.title)}</text>
        <text x="82" y="66" font-family="Manrope" font-size="15" font-weight="600" fill="#5D6474">${esc(co.sub)}</text>
      </g>
    `;
  });

  // Ширина персиковой плашки-бейджа под длину текста
  const badgeText = String(card.badge || '').toUpperCase();
  const badgeW = Math.min(680, Math.max(300, Math.round(badgeText.length * 10.6 + 64)));
  const hLine1 = [card.h1Accent, card.h1Rest].filter(Boolean).join(' ').trim();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
    <defs>
      <clipPath id="hdrClip">
        <rect x="0" y="0" width="1080" height="256"/>
      </clipPath>
      <linearGradient id="hdrFade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1"/>
        <stop offset="86%" stop-color="#FFFFFF" stop-opacity="0.98"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <!-- 1. Базовая фотореалистичная 3D-диорама (чуть опущена на +18px под светлую шапку) -->
    <rect width="1080" height="1350" fill="#ECEEF2"/>
    <image href="data:image/jpeg;base64,${dioB64}" x="0" y="18" width="1080" height="1350"/>

    <!-- 2. ФИРМЕННАЯ СВЕТЛАЯ ШАПКА «СФЕРЫ» (логотип + подпись + двойная дуга справа сверху) -->
    <rect x="0" y="0" width="1080" height="266" fill="url(#hdrFade)"/>
    <g clip-path="url(#hdrClip)">
      <!-- Фирменные двойные оранжевые кольца в правом верхнем углу -->
      <circle cx="1056" cy="14" r="178" fill="none" stroke="${accent}" stroke-width="12"/>
      <circle cx="1056" cy="14" r="151" fill="none" stroke="${accent}" stroke-width="3.2"/>
    </g>

    <!-- Официальный логотип Сфера + вертикальный разделитель + ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ -->
    <image href="data:image/png;base64,${LOGO_B64}" x="44" y="26" width="48" height="48"/>
    <text x="104" y="62" font-family="Manrope" font-size="38" font-weight="800" fill="${darkInk}" letter-spacing="-0.9">сфера</text>
    <line x1="238" y1="30" x2="238" y2="72" stroke="#D5DCE6" stroke-width="1.8"/>
    <text x="256" y="48" font-family="Manrope" font-size="14" font-weight="700" fill="#4A5365" letter-spacing="0.7">ПРОЕКТИРОВАНИЕ</text>
    <text x="256" y="68" font-family="Manrope" font-size="14" font-weight="700" fill="#4A5365" letter-spacing="0.7">И РНС ПОД КЛЮЧ</text>

    <!-- Персиковая капсула-бейдж с оранжевой точкой -->
    <rect x="44" y="88" width="${badgeW}" height="36" rx="18" fill="#FFF1EB" stroke="#FFD6C4" stroke-width="1.5"/>
    <circle cx="65" cy="106" r="5.5" fill="${accent}"/>
    <text x="82" y="111.5" font-family="Manrope" font-size="14.5" font-weight="800" fill="#D8430E" letter-spacing="0.6">${esc(badgeText)}</text>

    <!-- Двухстрочный заголовок: 1-я строка тёмная (#151822), 2-я строка фирменная оранжевая -->
    <text x="44" y="168" font-family="Manrope" font-size="44" font-weight="800" fill="${darkInk}" letter-spacing="-0.8">${esc(hLine1)}</text>
    <text x="44" y="216" font-family="Manrope" font-size="43" font-weight="800" fill="${accent}" letter-spacing="-0.8">${esc(card.h2)}</text>
    <text x="44" y="245" font-family="Manrope" font-size="17.5" font-weight="600" fill="#555E70">${esc(card.sub)}</text>

    <!-- 3. Пунктирные выноски с пинами и 4 парящие карточки 01..04 на 3D-макете -->
    ${linesSvg}
    ${boxesSvg}

    <!-- 4. Объёмная оранжевая CTA-пилюля внизу -->
    <rect x="154" y="1182" width="772" height="60" rx="30" fill="#141824" fill-opacity="0.13"/>
    <rect x="154" y="1175" width="772" height="60" rx="30" fill="${accent}"/>
    <text x="540" y="1213" text-anchor="middle" font-family="Manrope" font-size="20.5" font-weight="800" fill="#FFFFFF" letter-spacing="0.5">${esc(card.pill)}</text>

    <!-- 5. Чистый фирменный подвал -->
    <rect x="0" y="1274" width="1080" height="76" fill="#222631"/>
    <text x="44" y="1319" font-family="Manrope" font-size="18.5" font-weight="500" fill="#D5DAE4">${esc(card.footerLeft || 'ООО «СФЕРА» — проектирование и разрешение на строительство')}</text>
    <text x="1036" y="1319" text-anchor="end" font-family="Manrope" font-size="19.5" font-weight="800" fill="${accent}">проектирование-под-ключ.рф</text>
  </svg>`;

  const png = new Resvg(svg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: 1080 },
  }).render().asPng();
  await sharp(png).jpeg({ quality: 93, mozjpeg: true }).toFile(outJpgPath);
}

const PROPOSALS = [
  {
    id: 'prop-1',
    slotLabel: 'Предложенный пост № 1 · Кран-балка в цеху и экспертиза ПД',
    diorama: 'crane',
    image: 'prop-1.jpg',
    text: `🏗️ **Кран-балка в цеху до 1 500 м²: где проходит граница экспертизы**

В проект цеха на 950 м² заложили мостовой кран на 12,5 тонны с расчётом пройти без экспертизы — «площадь ведь меньше 1 500 квадратов и один этаж».

**На проверке комплекта всплыл статус ОПО: льгота по площади аннулирована, без экспертизы ПД разрешение на строительство не выдадут.**

По ФЗ-116 и ФНП Ростехнадзора стационарные краны грузоподъёмностью **свыше 10 т** (а также любые краны с кабиной управления) переводят здание в опасный производственный объект. А для ОПО ч. 2 ст. 49 ГрК РФ требует обязательную экспертизу проекта независимо от площади — это **+1,1–1,4 млн ₽** и **+3 месяца** к старту стройки.

> • Кран-балка до 10 т с пультом с пола / радиопультом — не ОПО, до 1 500 м² без экспертизы
> • Кран свыше 10 т или с кабиной — статус ОПО и обязательная экспертиза ПД

🔶 Планируете цех или склад с краном? Пришлите ТЗ или кадастровый номер — подберём схему каркаса и грузоподъёмности до старта проекта: https://проектирование-под-ключ.рф/proektirovanie/proizvodstva/{utm}`,
    card: {
      theme: 'light',
      accent: '#FF5A1F',
      diorama: 'crane',
      badge: 'ПРОМПРОЕКТИРОВАНИЕ · СТ. 49 ГРК РФ И ФЗ-116',
      h1Accent: 'КРАН-БАЛКА В ЦЕХУ:',
      h1Rest: 'КОГДА',
      h2: 'ВКЛЮЧАЕТСЯ ЭКСПЕРТИЗА ПД',
      sub: 'Даже здание до 1 500 м² теряет льготу при выходе крана за порог ОПО',
      callouts: [
        { title: 'Порог 10 тонн и кабина', sub: 'свыше 10 т — статус ОПО (ФЗ-116)', pinX: 495, pinY: 523 },
        { title: 'До 10 т с пульта с пола', sub: 'без учёта ОПО и без экспертизы', pinX: 485, pinY: 623 },
        { title: 'Подкрановые сваи и колонны', sub: 'расчёт динамических нагрузок КЖ/КМ', pinX: 470, pinY: 808 },
        { title: 'Цена ошибки: +1,2 млн ₽', sub: 'обязательная экспертиза и +3 мес.', pinX: 845, pinY: 1005 },
      ],
      pill: 'КАК ЗАЛОЖИТЬ КРАН БЕЗ СТАТУСА ОПО — РАЗБОР В ПОСТЕ',
      footerLeft: 'ООО «СФЕРА» — проектирование и разрешение на строительство',
    },
  },
  {
    id: 'prop-2',
    slotLabel: 'Предложенный пост № 2 · Автосервис, мойка и радиус СЗЗ',
    diorama: 'szz',
    image: 'prop-2.jpg',
    text: `🚧 **50 метров до соседнего забора: почему СТО и мойки получают отказ в РнС**

Готовый проект автосервиса на 4 поста в Московской области уходит в Главгосстройнадзор — и через 5 рабочих дней возвращается с отказом из-за полосы СНТ через дорогу.

**Ориентировочная санитарно-защитная зона накрыла соседний участок с жилым ВРИ — выдача РнС заблокирована до решения Роспотребнадзора.**

По СанПиН 2.2.1/2.1.1.1200-03 для СТО и автомоек от 3–5 постов базовая СЗЗ составляет **50–100 м**. Если она выходит за границы вашего участка, срабатывают сразу два последствия: нужен проект расчётного сокращения СЗЗ с замерами и по ч. 2.1 ст. 49 ГрК РФ автоматически включается **обязательная экспертиза ПД** даже для здания 450 м². В сумме это **от +1,6 до 2,2 млн ₽**.

> • СЗЗ укладывается в границы участка (или сокращена до РнС) — без лишней экспертизы
> • Контур СЗЗ задевает жильё / СНТ без решения РПН — отказ в РнС по ст. 51 ГрК РФ

🔶 Проверим радиусы СЗЗ и соседние ВРИ по кадастровому номеру бесплатно ещё до покупки земли или старта ПД: https://проектирование-под-ключ.рф/uslugi/szz/{utm}`,
    card: {
      theme: 'light',
      accent: '#FF5A1F',
      diorama: 'szz',
      badge: 'САНИТАРНЫЕ ЗОНЫ · ПРАКТИКА РНС В МО',
      h1Accent: 'РАДИУС СЗЗ 50–100 М:',
      h1Rest: '',
      h2: 'РИСК ОТКАЗА В РНС НА СТО И СКЛАД',
      sub: 'СанПиН 1200-03 и ст. 49 ГрК РФ: что будет, если контур задел соседнее жильё',
      callouts: [
        { title: 'СТО, мойка или производство', sub: 'базовый класс и радиус 50–100 м', pinX: 475, pinY: 623 },
        { title: 'Наезд контура на ИЖС / СНТ', sub: 'блокирует выдачу РнС по ст. 51 ГрК', pinX: 878, pinY: 668 },
        { title: 'Выход СЗЗ за кадастр участка', sub: 'включает экспертизу даже на 450 м²', pinX: 255, pinY: 808 },
        { title: 'Бюджет от +1,6 млн ₽', sub: 'расчёт сокращения СЗЗ + решение РПН', pinX: 840, pinY: 1005 },
      ],
      pill: 'КАК ПРОВЕРИТЬ РАДИУС СЗЗ ДО СДЕЛКИ — ЧИТАЙТЕ В ПОСТЕ',
      footerLeft: 'ООО «СФЕРА» — проектирование и разрешение на строительство',
    },
  },
  {
    id: 'prop-3',
    slotLabel: 'Предложенный пост № 3 · Пожарные резервуары на участке (+2,5–4 млн ₽)',
    diorama: 'fire',
    image: 'prop-3.jpg',
    text: `💧 **«Вода по границе участка есть» — фраза, которая потом стоит 3,5 млн ₽ на стройке**

В объявлении о продаже промучастка в МО указан центральный водопровод. При расчёте бизнеса закладывают обычную врезку на санузлы, покупают землю и заказывают ТУ.

**Водоканал выдаёт трубу Ø50 мм на хозбыт с припиской: «напор на наружное пожаротушение не обеспечен».**

По СП 8.13130 для склада или магазина 1 000–1 500 м² расход на наружное тушение — **10–15 л/с в течение 3 часов** (это **108–162 м³** запаса воды). Без городского гидранта в проект ПЗУ приходится закладывать два подземных пожарных резервуара, насосную и площадку **12×12 м** для разворота спецтехники. Это минус **1,5–2 сотки** полезной земли и **+2,5–4 млн ₽** к смете стройки.

> • В ТУ подтверждён расход 10–15 л/с и гидрант в радиусе до 200 м — строим без резервуаров
> • Сеть даёт только хозбыт — закладываем в ПЗУ подземные резервуары и пирс 12×12 м

🔶 Разберём ГПЗУ, сети и посадку здания до сделки с землёй, чтобы смета не выросла вдвое: https://проектирование-под-ключ.рф/kalkulyator-proektirovaniya/{utm}`,
    card: {
      theme: 'light',
      accent: '#FF5A1F',
      diorama: 'fire',
      badge: 'СЕТИ И СМЕТА СТРОЙКИ · СП 8.13130',
      h1Accent: 'ПОЖАРНЫЕ РЕЗЕРВУАРЫ:',
      h1Rest: '',
      h2: '+2,5–4 МЛН ₽ К СМЕТЕ УЧАСТКА',
      sub: 'Почему труба «по границе» без напора 10–15 л/с съедает бюджет и 2 сотки земли',
      callouts: [
        { title: 'Склад или ТЦ 1 000–1 500 м²', sub: 'требует 10–15 л/с на тушение 3 часа', pinX: 480, pinY: 513 },
        { title: 'Пожарный пирс 12×12 метров', sub: 'площадка разворота и забора воды', pinX: 642, pinY: 770 },
        { title: '2 подземных резервуара', sub: 'запас 108–162 м³ + насосная камера', pinX: 472, pinY: 883 },
        { title: '+2,5–4 млн ₽ и −2 сотки', sub: 'проверяем ТУ водоканала до покупки', pinX: 810, pinY: 1003 },
      ],
      pill: 'ЧТО ПРОВЕРИТЬ В ТУ ВОДОКАНАЛА ДО СДЕЛКИ — В ПОСТЕ',
      footerLeft: 'ООО «СФЕРА» — проектирование и разрешение на строительство',
    },
  },
  {
    id: 'prop-4',
    slotLabel: 'Предложенный пост № 4 · Обмеры здания перед вводом (допуск 5 %)',
    diorama: 'bti',
    image: 'prop-4.jpg',
    text: `📐 **Лишние 38 м² на финальных обмерах: почему готовый магазин не вводят в эксплуатацию**

Здание магазина на 600 м² полностью достроено, фасад смонтирован, сетевой арендатор готов завозить оборудование. Приезжает кадастровый инженер делать техплан — и по факту намеряет **638 м²**.

**Расхождение с площадью в РнС составило 6,3 % — Главгосстройнадзор МО выдаёт отказ в разрешении на ввод (ст. 55 ГрК РФ).**

Причина банальная: на стройке решили «чуть раздвинуть шаг крайних колонн» и закрыли разгрузочный навес тёплым контуром без сверки с ГИПом. При отклонении основных параметров свыше допустимых **5 %** (или заступе за отступы ГПЗУ) ввести объект «как есть» нельзя — нужно корректировать проектную документацию и вносить изменения в действующее РнС до подачи на ввод.

> • Фактические обмеры в пределах ≤ 5 % и строго в пятне ГПЗУ — штатный ввод за 5–10 раб. дней
> • Прирост > 5 %, лишний тамбур или антресоль — корректировка ПД и РнС (+2–3 мес. простоя)

🔶 Сопровождаем стройку и проверяем обмеры до подачи в ГСН МО, чтобы сдать объект с первого раза: https://проектирование-под-ключ.рф/uslugi/vvod-v-ekspluataciyu/{utm}`,
    card: {
      theme: 'light',
      accent: '#FF5A1F',
      diorama: 'bti',
      badge: 'ВВОД В ЭКСПЛУАТАЦИЮ (РНВ) · СТ. 55 ГРК РФ',
      h1Accent: 'ЛИШНИЕ 38 М² НА ОБМЕРАХ:',
      h1Rest: '',
      h2: 'ПОЧЕМУ ОТКАЗЫВАЮТ ВО ВВОДЕ',
      sub: 'Граница 5 % между проектными цифрами в РнС и фактическим техпланом КИ',
      callouts: [
        { title: 'Основной корпус по РнС', sub: 'проектные 600 м² в пятне ГПЗУ', pinX: 470, pinY: 578 },
        { title: 'Утеплённый тамбур +38 м²', sub: 'прирост 6,3 % — выше допуска 5 %', pinX: 755, pinY: 663 },
        { title: 'Контрольный обмер КИ', sub: 'тахеометр фиксирует контур для ЕГРН', pinX: 665, pinY: 753 },
        { title: 'Пауза +2–3 мес. до аренды', sub: 'корректировка ПД и изменения в РнС', pinX: 805, pinY: 1003 },
      ],
      pill: 'КАК СДАТЬ ЗДАНИЕ В ГСН МО С ПЕРВОГО РАЗА — В ПОСТЕ',
      footerLeft: 'ООО «СФЕРА» — проектирование и разрешение на строительство',
    },
  },
  {
    id: 'prop-5',
    slotLabel: 'Предложенный пост № 5 · Стройка в 2 очереди по одному РнС',
    diorama: 'stages',
    image: 'prop-5.jpg',
    text: `🔑 **Два корпуса на одном участке: как запустить аренду первого на 7 месяцев раньше**

На участке в МО строят складскую базу на 2 400 м² из двух корпусов по 1 200 м². Первый корпус полностью готов уже к ноябрю, есть арендатор — но второй корпус достроят только к лету.

**Подать первый корпус на ввод отдельно не вышло: в проекте и РнС оба здания записаны одним неделимым этапом.**

По ст. 51 и 55 ГрК РФ Главгосстройнадзор вводит объект строго так, как выдано разрешение на строительство. Чтобы первый корпус официально получил РнВ, встал в ЕГРН и начал приносить **900 тыс. – 1,2 млн ₽/мес.** аренды уже осенью, этапы строительства выделяют в ПД (ПП РФ № 87) заранее: с автономными сетями, парковкой 1-й очереди и ограждением зоны стройки 2-го корпуса в разделе ПОС.

> • Общий проект без этапов — первый корпус ждёт окончания всей стройки 6–8 месяцев
> • Выделены 1-й и 2-й этапы в ПД и РнС — отдельный ввод и законная аренда сразу

🔶 Просчитаем разбивку комплекса на очереди или отдельные участки ещё на старте ТЗ: https://проектирование-под-ключ.рф/uslugi/razreshenie-na-stroitelstvo/{utm}`,
    card: {
      theme: 'light',
      accent: '#FF5A1F',
      diorama: 'stages',
      badge: 'ДЕВЕЛОПМЕНТ И РНС · ПП РФ № 87',
      h1Accent: 'СТРОЙКА В 2 ОЧЕРЕДИ:',
      h1Rest: '',
      h2: 'ВВОД 1-ГО КОРПУСА НА 7 МЕС. РАНЬШЕ',
      sub: 'Как официально сдать первую очередь в ЕГРН, пока рядом идёт монтаж второй',
      callouts: [
        { title: '1-й этап: РнВ и арендаторы', sub: 'свои сети, въезд и расчётная парковка', pinX: 405, pinY: 583 },
        { title: '2-й этап: активный монтаж', sub: 'изолирован ограждением в разделе ПОС', pinX: 660, pinY: 563 },
        { title: 'Разбивка этапов в ПД и РнС', sub: 'закладывается до подачи по ПП № 87', pinX: 225, pinY: 973 },
        { title: 'Выручка на 7 мес. раньше', sub: '1-й корпус финансирует достройку 2-го', pinX: 645, pinY: 843 },
      ],
      pill: '3 УСЛОВИЯ ГСН МО ДЛЯ ПОЭТАПНОГО ВВОДА — В ПОСТЕ',
      footerLeft: 'ООО «СФЕРА» — проектирование и разрешение на строительство',
    },
  },
];

async function main() {
  for (const prop of PROPOSALS) {
    const dioPath = path.join(DIO_DIR, `dio-${prop.diorama}.jpg`);
    const outJpg = path.join(OUT_DIR, prop.image);
    await renderDioramaCard(prop.card, dioPath, outJpg);
    console.log(`PREMIUM CARD V3 READY: ${outJpg} (${Math.round(fs.statSync(outJpg).size / 1024)} KB)`);
  }
  const jsonPath = path.join(OUT_DIR, 'proposals.json');
  fs.writeFileSync(jsonPath, JSON.stringify({ version: 3, items: PROPOSALS }, null, 2));
  console.log(`PROPOSALS V3 JSON READY: ${jsonPath}`);
}

main().catch(err => { console.error(err); process.exit(1); });
