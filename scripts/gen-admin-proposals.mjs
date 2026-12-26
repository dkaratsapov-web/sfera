#!/usr/bin/env node
/**
 * Генератор стартового набора из 5 предложенных постов с эталонными креативами 1080x1080
 * для раздела админки /admin/max/ (вкладка «MAX и Telegram»):
 *   - public/admin/max/iso/iso-1.png .. iso-5.png (3D-изометрические схемы правой колонки для живого Canvas-редактора в браузере)
 *   - public/bot/import/proposals/prop-1.jpg .. prop-5.jpg (готовые карточки 1080x1080 по эталону max-card-reference.jpg)
 *   - public/bot/import/proposals/proposals.json (тексты + редактируемые параметры оформления каждой карточки)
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

const ISO_DIR = path.join(ROOT, 'public/admin/max/iso');
const OUT_DIR = path.join(ROOT, 'public/bot/import/proposals');
fs.mkdirSync(ISO_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

function esc(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── 5 чистых архитектурных 3D-изометрий (520x460, прозрачный фон) ─────────────
function buildIsoSvg(kind, accent = '#FF5A1F') {
  const baseBox = `
    <!-- Тень и площадка -->
    <polygon points="260,395 65,282 260,170 455,282" fill="#E5E9F0"/>
    <polygon points="260,403 65,290 65,282 260,395" fill="#CBD2DF"/>
    <polygon points="260,403 455,290 455,282 260,395" fill="#B8C1D1"/>
  `;
  if (kind === 'crane') {
    // Цех в разрезе с выделенной оранжевой мостовой кран-балкой внутри
    return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="460" viewBox="0 0 520 460">
      ${baseBox}
      <!-- Левая и правая стены цеха -->
      <polygon points="110,268 260,182 260,92 110,178" fill="#F1F4F9" stroke="#94A3B8" stroke-width="1.5"/>
      <polygon points="260,182 410,268 410,178 260,92" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1.5"/>
      <polygon points="110,268 260,354 260,264 110,178" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.5"/>
      <polygon points="260,354 410,268 410,178 260,264" fill="#D5DCE6" stroke="#94A3B8" stroke-width="1.5"/>
      <!-- Ворота -->
      <polygon points="145,288 180,308 180,262 145,242" fill="#334155"/>
      <polygon points="200,320 235,340 235,294 200,274" fill="#334155"/>
      <!-- Вырез кровли и оранжевая мостовая кран-балка с тельфером -->
      <polygon points="260,92 410,178 260,264 110,178" fill="#F8FAFC" fill-opacity="0.38" stroke="#64748B" stroke-width="2"/>
      <!-- Подкрановые пути -->
      <line x1="145" y1="176" x2="275" y2="102" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
      <line x1="245" y1="234" x2="375" y2="160" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
      <!-- Мост крана -->
      <line x1="198" y1="146" x2="302" y2="206" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
      <line x1="206" y1="141" x2="310" y2="201" stroke="#EA580C" stroke-width="4" stroke-linecap="round"/>
      <!-- Таль и груз -->
      <rect x="242" y="168" width="24" height="18" rx="4" fill="#151822" stroke="${accent}" stroke-width="3"/>
      <line x1="254" y1="186" x2="254" y2="224" stroke="${accent}" stroke-width="3"/>
      <polygon points="254,244 234,232 254,220 274,232" fill="${accent}"/>
      <!-- Размерные линии и бейдж -->
      <line x1="95" y1="162" x2="250" y2="72" stroke="${accent}" stroke-width="1.4" stroke-dasharray="4,3"/>
      <rect x="120" y="64" width="124" height="28" rx="14" fill="#151822"/>
      <text x="182" y="83" text-anchor="middle" font-family="Manrope" font-size="13.5" font-weight="800" fill="#FFFFFF">Q &gt; 10 т → ОПО</text>
    </svg>`;
  }
  if (kind === 'szz') {
    // Автосервис + оранжевый радиус СЗЗ 50-100 м, задевающий соседний жилой дом
    return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="460" viewBox="0 0 520 460">
      ${baseBox}
      <!-- Оранжевый контур СЗЗ 50-100 м -->
      <ellipse cx="225" cy="278" rx="185" ry="106" fill="${accent}" fill-opacity="0.13" stroke="${accent}" stroke-width="3" stroke-dasharray="8,5"/>
      <!-- Здание СТО -->
      <polygon points="145,282 225,328 225,268 145,222" fill="#FFFFFF" stroke="#64748B" stroke-width="1.5"/>
      <polygon points="225,328 300,285 300,225 225,268" fill="#D5DCE6" stroke="#64748B" stroke-width="1.5"/>
      <polygon points="225,180 300,225 225,268 145,222" fill="#F1F5F9" stroke="#64748B" stroke-width="1.5"/>
      <polygon points="162,292 184,304 184,274 162,262" fill="#1E293B"/>
      <polygon points="194,310 216,322 216,292 194,280" fill="#1E293B"/>
      <!-- Соседний жилой дом на границе СЗЗ (подсвечен оранжевым) -->
      <polygon points="338,242 384,268 384,228 338,202" fill="#FFF7ED" stroke="${accent}" stroke-width="2.5"/>
      <polygon points="384,268 424,244 424,204 384,228" fill="#FED7AA" stroke="${accent}" stroke-width="2.5"/>
      <polygon points="381,176 424,204 384,228 338,202" fill="${accent}"/>
      <!-- Стрелка радиуса -->
      <line x1="230" y1="268" x2="358" y2="236" stroke="${accent}" stroke-width="2.5"/>
      <circle cx="230" cy="268" r="5" fill="${accent}"/>
      <circle cx="358" cy="236" r="5" fill="${accent}"/>
      <rect x="252" y="222" width="88" height="26" rx="13" fill="#151822"/>
      <text x="296" y="240" text-anchor="middle" font-family="Manrope" font-size="13" font-weight="800" fill="#FFFFFF">R = 50–100 м</text>
    </svg>`;
  }
  if (kind === 'fire') {
    // Склад + два оранжевых подземных пожарных резервуара и пирс 12x12
    return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="460" viewBox="0 0 520 460">
      ${baseBox}
      <!-- Основное здание склада на заднем плане -->
      <polygon points="165,228 275,292 275,218 165,154" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.5"/>
      <polygon points="275,292 395,222 395,148 275,218" fill="#D5DCE6" stroke="#94A3B8" stroke-width="1.5"/>
      <polygon points="285,86 395,148 275,218 165,154" fill="#F1F5F9" stroke="#94A3B8" stroke-width="1.5"/>
      <!-- Подземные пожарные резервуары (2 шт., оранжевые) -->
      <g>
        <ellipse cx="185" cy="306" rx="44" ry="22" fill="#EA580C"/>
        <rect x="141" y="280" width="88" height="26" fill="${accent}"/>
        <ellipse cx="185" cy="280" rx="44" ry="22" fill="#FB923C" stroke="#FFFFFF" stroke-width="1.5"/>
        <circle cx="185" cy="278" r="9" fill="#151822"/>
      </g>
      <g>
        <ellipse cx="268" cy="348" rx="44" ry="22" fill="#EA580C"/>
        <rect x="224" y="322" width="88" height="26" fill="${accent}"/>
        <ellipse cx="268" cy="322" rx="44" ry="22" fill="#FB923C" stroke="#FFFFFF" stroke-width="1.5"/>
        <circle cx="268" cy="320" r="9" fill="#151822"/>
      </g>
      <!-- Пожарная трасса к зданию -->
      <line x1="215" y1="272" x2="255" y2="248" stroke="${accent}" stroke-width="4" stroke-dasharray="6,4"/>
      <rect x="132" y="362" width="142" height="26" rx="13" fill="#151822"/>
      <text x="203" y="380" text-anchor="middle" font-family="Manrope" font-size="13" font-weight="800" fill="#FFFFFF">2 × резервуара + пирс</text>
    </svg>`;
  }
  if (kind === 'bti') {
    // Здание магазина + оранжевый контур превышения площади > 5% (пристроенный пояс)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="460" viewBox="0 0 520 460">
      ${baseBox}
      <!-- Проектный корпус -->
      <polygon points="125,264 245,334 245,248 125,178" fill="#FFFFFF" stroke="#64748B" stroke-width="1.5"/>
      <polygon points="245,334 365,264 365,178 245,248" fill="#DCE3EE" stroke="#64748B" stroke-width="1.5"/>
      <polygon points="245,110 365,178 245,248 125,178" fill="#F1F5F9" stroke="#64748B" stroke-width="1.5"/>
      <!-- Витражи магазина -->
      <polygon points="145,266 225,312 225,264 145,218" fill="#BAE6FD" stroke="#38BDF8" stroke-width="1.5"/>
      <!-- Оранжевое фактическое расширение > 5% (+38 м²) -->
      <polygon points="245,334 292,361 292,275 245,248" fill="#FDBA74" stroke="${accent}" stroke-width="2.5"/>
      <polygon points="292,361 412,291 412,205 292,275" fill="${accent}" fill-opacity="0.85" stroke="${accent}" stroke-width="2.5"/>
      <polygon points="365,178 412,205 292,275 245,248" fill="#FB923C" stroke="${accent}" stroke-width="2.5"/>
      <!-- Размерная выноска -->
      <line x1="292" y1="376" x2="418" y2="302" stroke="${accent}" stroke-width="2"/>
      <rect x="310" y="330" width="118" height="28" rx="14" fill="#151822"/>
      <text x="369" y="349" text-anchor="middle" font-family="Manrope" font-size="13.5" font-weight="800" fill="#FFFFFF">+38 м² (&gt; 5 %)</text>
    </svg>`;
  }
  // stages — Два корпуса на одном участке: Корпус 1 (готов, сдаётся) + Корпус 2 (строится за ограждением)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="460" viewBox="0 0 520 460">
    ${baseBox}
    <!-- Корпус 1 (1-й этап — введён и работает) -->
    <polygon points="105,274 205,332 205,262 105,204" fill="#FFFFFF" stroke="#16A34A" stroke-width="2"/>
    <polygon points="205,332 285,285 285,215 205,262" fill="#DCFCE7" stroke="#16A34A" stroke-width="2"/>
    <polygon points="185,158 285,215 205,262 105,204" fill="#F0FDF4" stroke="#16A34A" stroke-width="2"/>
    <rect x="135" y="188" width="96" height="26" rx="13" fill="#16A34A"/>
    <text x="183" y="206" text-anchor="middle" font-family="Manrope" font-size="13" font-weight="800" fill="#FFFFFF">1-й этап · РнВ</text>

    <!-- Разделительная линия этапов в ПЗУ/ПОС -->
    <line x1="175" y1="365" x2="365" y2="250" stroke="${accent}" stroke-width="3" stroke-dasharray="7,5"/>

    <!-- Корпус 2 (2-й этап — металлокаркас в стройке, оранжевый) -->
    <polygon points="245,240 345,298 420,254 320,196" fill="#FFF7ED" stroke="${accent}" stroke-width="2"/>
    <!-- Колонны и фермы 2-го корпуса -->
    <line x1="255" y1="242" x2="255" y2="182" stroke="${accent}" stroke-width="4"/>
    <line x1="300" y1="268" x2="300" y2="208" stroke="${accent}" stroke-width="4"/>
    <line x1="342" y1="294" x2="342" y2="234" stroke="${accent}" stroke-width="4"/>
    <line x1="322" y1="200" x2="322" y2="140" stroke="${accent}" stroke-width="4"/>
    <line x1="412" y1="252" x2="412" y2="192" stroke="${accent}" stroke-width="4"/>
    <polygon points="255,182 342,234 412,192 322,140" fill="none" stroke="${accent}" stroke-width="3.5"/>
    <rect x="282" y="122" width="138" height="28" rx="14" fill="${accent}"/>
    <text x="351" y="141" text-anchor="middle" font-family="Manrope" font-size="13" font-weight="800" fill="#FFFFFF">2-й этап · стройка</text>
  </svg>`;
}

// ── Рендер полной эталонной карточки 1080x1080 (1-в-1 max-card-reference.jpg) ─
async function renderSferaCard(card, isoPngPath, outJpgPath) {
  const dark = card.theme === 'dark';
  const accent = card.accent || '#FF5A1F';
  const bgFill = dark ? '#10131C' : '#FAFAFC';
  const gridStroke = dark ? '#1D2232' : '#ECEFF4';
  const ink = dark ? '#F8FAFC' : '#151822';
  const muted = dark ? '#94A3B8' : '#7A8396';
  const panelBg = dark ? '#181D2B' : '#FFFFFF';
  const panelBorder = dark ? '#2A3145' : '#E6EAF2';

  const isoB64 = fs.readFileSync(isoPngPath).toString('base64');

  // Подготовка буллитов (выделяем часть до тире/двоеточия жирным во 2-м блоке)
  function renderBullets(items, startY, isRisk) {
    return (items || []).slice(0, 3).map((raw, idx) => {
      const y = startY + idx * 34;
      const dotCol = isRisk ? accent : '#8A94A6';
      let parts = String(raw).split(/\s+[—–]\s+/);
      let labelHtml = '';
      if (isRisk && parts.length > 1) {
        labelHtml = `<tspan font-weight="800" fill="${ink}">${esc(parts[0])}</tspan><tspan fill="${dark ? '#CBD5E1' : '#334155'}"> — ${esc(parts.slice(1).join(' — '))}</tspan>`;
      } else {
        labelHtml = `<tspan fill="${dark ? '#CBD5E1' : '#334155'}">${esc(raw)}</tspan>`;
      }
      return `<circle cx="90" cy="${y - 6}" r="4.5" fill="${dotCol}"/>
              <text x="106" y="${y}" font-family="Manrope" font-size="18.5" font-weight="500">${labelHtml}</text>`;
    }).join('\n');
  }

  let gridLines = '';
  for (let x = 54; x < 1080; x += 54) {
    gridLines += `<line x1="${x}" y1="0" x2="${x}" y2="1080" stroke="${gridStroke}" stroke-width="1"/>`;
  }
  for (let y = 54; y < 1080; y += 54) {
    gridLines += `<line x1="0" y1="${y}" x2="1080" y2="${y}" stroke="${gridStroke}" stroke-width="1"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
    <rect width="1080" height="1080" fill="${bgFill}"/>
    ${gridLines}

    <!-- Двойное декоративное кольцо справа сверху -->
    <circle cx="1015" cy="65" r="165" fill="none" stroke="${accent}" stroke-width="11"/>
    <circle cx="1015" cy="65" r="185" fill="none" stroke="${accent}" stroke-width="3.5" stroke-opacity="0.85"/>

    <!-- Логотип Сфера слева сверху -->
    <g transform="translate(56, 54)">
      <circle cx="22" cy="22" r="19" fill="none" stroke="${ink}" stroke-width="3.6"/>
      <path d="M 18 8 A 14 14 0 0 0 15 34" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M 27 10 A 14 14 0 0 1 29 33" fill="none" stroke="${accent}" stroke-width="2.8" stroke-linecap="round"/>
      <text x="54" y="31" font-family="Manrope" font-size="36" font-weight="800" fill="${ink}">сфера</text>
      <line x1="196" y1="4" x2="196" y2="40" stroke="${dark ? '#334155' : '#CBD5E1'}" stroke-width="2"/>
      <text x="214" y="18" font-family="Manrope" font-size="14" font-weight="700" fill="${muted}" letter-spacing="0.5">ПРОЕКТИРОВАНИЕ</text>
      <text x="214" y="37" font-family="Manrope" font-size="14" font-weight="700" fill="${muted}" letter-spacing="0.5">И РНС ПОД КЛЮЧ</text>
    </g>

    <!-- Двухстрочный капсовый заголовок -->
    <text x="56" y="176" font-family="Manrope" font-size="56" font-weight="800" fill="${ink}" letter-spacing="-0.8">${esc(card.h1)}</text>
    <text x="56" y="242" font-family="Manrope" font-size="56" font-weight="800" fill="${accent}" letter-spacing="-0.8">${esc(card.h2)}</text>

    <!-- Левая карточка сравнения -->
    <rect x="56" y="358" width="494" height="534" rx="26" fill="${panelBg}" stroke="${panelBorder}" stroke-width="2"/>
    <text x="84" y="402" font-family="Manrope" font-size="14" font-weight="800" fill="${muted}" letter-spacing="0.8">${esc(card.law)}</text>

    <!-- Блок 1 (спокойный) -->
    <text x="84" y="445" font-family="Manrope" font-size="22" font-weight="800" fill="${ink}">${esc(card.b1Title)}</text>
    <rect x="358" y="421" width="164" height="32" rx="16" fill="${dark ? '#252C3F' : '#EEF2F8'}"/>
    <text x="440" y="442" text-anchor="middle" font-family="Manrope" font-size="13" font-weight="800" fill="${ink}">${esc(card.b1Badge)}</text>
    <rect x="84" y="464" width="438" height="7" rx="3.5" fill="${dark ? '#252C3F' : '#EEF2F7'}"/>
    <rect x="84" y="464" width="155" height="7" rx="3.5" fill="${ink}"/>
    ${renderBullets(card.b1Items, 502, false)}

    <line x1="84" y1="590" x2="522" y2="590" stroke="${panelBorder}" stroke-width="1.5"/>

    <!-- Блок 2 (рискованный / акцентный) -->
    <text x="84" y="631" font-family="Manrope" font-size="22" font-weight="800" fill="${ink}">${esc(card.b2Title)}</text>
    <rect x="348" y="607" width="174" height="32" rx="16" fill="${accent}" fill-opacity="0.14"/>
    <text x="435" y="628" text-anchor="middle" font-family="Manrope" font-size="13" font-weight="800" fill="${accent}">${esc(card.b2Badge)}</text>
    <rect x="84" y="650" width="438" height="7" rx="3.5" fill="${dark ? '#252C3F' : '#EEF2F7'}"/>
    <rect x="84" y="650" width="356" height="7" rx="3.5" fill="${accent}"/>
    ${renderBullets(card.b2Items, 688, true)}

    <!-- Тёмная нижняя плашка цены ошибки -->
    <rect x="84" y="784" width="438" height="82" rx="18" fill="#151822"/>
    <text x="104" y="818" font-family="Manrope" font-size="12" font-weight="800" fill="#94A3B8" letter-spacing="0.5">${esc(card.priceTop)}</text>
    <text x="104" y="844" font-family="Manrope" font-size="14.5" font-weight="800" fill="${accent}">${esc(card.priceSub)}</text>
    <text x="502" y="836" text-anchor="end" font-family="Manrope" font-size="30" font-weight="800" fill="#FFFFFF">${esc(card.priceValue)}</text>

    <!-- Правая колонка: 3D-изометрия + пилюля-легенда -->
    <image href="data:image/png;base64,${isoB64}" x="556" y="370" width="500" height="442"/>
    <g transform="translate(756, 846)">
      <rect x="0" y="0" width="268" height="42" rx="21" fill="${panelBg}" stroke="${panelBorder}" stroke-width="1.8"/>
      <circle cx="24" cy="21" r="7" fill="${accent}"/>
      <text x="42" y="27" font-family="Manrope" font-size="15.5" font-weight="700" fill="${ink}">${esc(card.legend)}</text>
    </g>

    <!-- Подвал -->
    <text x="56" y="1032" font-family="Manrope" font-size="20" font-weight="500" fill="${muted}">${esc(card.footerLeft || 'Разбор объекта до начала работ')}</text>
    <text x="1024" y="1032" text-anchor="end" font-family="Manrope" font-size="21" font-weight="800" fill="${ink}">проектирование-под-ключ.рф</text>
  </svg>`;

  const png = new Resvg(svg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: 1080 },
  }).render().asPng();
  await sharp(png).jpeg({ quality: 93, mozjpeg: true }).toFile(outJpgPath);
}

// ── 5 новых предложенных постов «Сферы» ──────────────────────────────────────
const PROPOSALS = [
  {
    id: 'prop-1',
    slotLabel: 'Предложенный пост № 1 · Проектирование цеха / склада',
    isoKind: 'crane',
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
      iso: 'crane',
      h1: 'КРАН-БАЛКА В ЦЕХУ:',
      h2: 'ГРАНИЦА ЭКСПЕРТИЗЫ',
      law: 'СТ. 49 ГРК РФ · ФЗ-116 О ПРОМБЕЗОПАСНОСТИ',
      b1Title: 'Кран до 10 тонн',
      b1Badge: 'Без экспертизы',
      b1Items: [
        'Управление кнопочным / радиопультом',
        'Не ставится на учёт как ОПО в РТН',
        'До 1 500 м² — РнС без экспертизы ПД',
      ],
      b2Title: 'Кран свыше 10 тонн',
      b2Badge: 'Статус ОПО + эксп.',
      b2Items: [
        'Свыше 10 т — объект попадает в ОПО',
        'Льгота 1 500 м² перестаёт действовать',
        'Экспертиза ПД обязательна до РнС',
      ],
      priceTop: 'ПЕРЕПЛАТА И СДВИГ ГРАФИКА',
      priceSub: 'при выходе за порог 10 тонн',
      priceValue: '+1,2 млн ₽',
      legend: 'Узел крана > 10 т (ОПО)',
      footerLeft: 'Разбор объекта до начала работ',
    },
  },
  {
    id: 'prop-2',
    slotLabel: 'Предложенный пост № 2 · Автосервис, мойка и СЗЗ',
    isoKind: 'szz',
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
      iso: 'szz',
      h1: 'САНИТАРНАЯ ЗОНА (СЗЗ)',
      h2: 'И ОТКАЗ В РНС В МО',
      law: 'САНПИН 1200-03 · Ч. 2.1 СТ. 49 ГРК РФ',
      b1Title: 'СЗЗ внутри участка',
      b1Badge: 'РнС без экспертизы',
      b1Items: [
        'До жилья и СНТ выдержан разрыв',
        'Либо оформлено сокращение СЗЗ в РПН',
        'Здание до 1 500 м² идёт сразу на РнС',
      ],
      b2Title: 'СЗЗ за границей',
      b2Badge: 'Отказ без РПН',
      b2Items: [
        'Радиус 50–100 м — задел СНТ или ИЖС',
        'Экспертиза ПД — даже на 450 м²',
        'Нужны расчёт СЗЗ — и решение РПН',
      ],
      priceTop: 'ПРОЕКТ СЗЗ + ЭКСПЕРТИЗА',
      priceSub: 'и +3–4 месяца к старту',
      priceValue: 'от 1,6 млн ₽',
      legend: 'Контур СЗЗ 50–100 м',
      footerLeft: 'Бесплатная проверка участка по кадастру',
    },
  },
  {
    id: 'prop-3',
    slotLabel: 'Предложенный пост № 3 · Сети и смета стройки',
    isoKind: 'fire',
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
      iso: 'fire',
      h1: 'ПОЖАРНЫЕ РЕЗЕРВУАРЫ',
      h2: 'В СМЕТЕ УЧАСТКА МО',
      law: 'СП 8.13130 · НАРУЖНОЕ ПОЖАРОТУШЕНИЕ',
      b1Title: 'Гидрант 10–15 л/с',
      b1Badge: 'Без резервуаров',
      b1Items: [
        'Городская сеть покрывает пожарный расход',
        'Гидрант в радиусе до 150–200 метров',
        'Не теряем полезную площадь участка',
      ],
      b2Title: 'Вода только хозбыт',
      b2Badge: 'Нужен свой запас',
      b2Items: [
        'Запас 108–162 м³ — две ёмкости',
        'Площадка 12×12 м — под спецтехнику',
        'Минус 2 сотки — от пятна застройки',
      ],
      priceTop: 'ДОПРАСХОДЫ В СМЕТЕ',
      priceSub: 'ёмкости, монтаж и пирс',
      priceValue: '+2,5–4 млн ₽',
      legend: 'Подземные резервуары',
      footerLeft: 'Аудит сетей и посадка здания до старта',
    },
  },
  {
    id: 'prop-4',
    slotLabel: 'Предложенный пост № 4 · Ввод в эксплуатацию (РнВ)',
    isoKind: 'bti',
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
      iso: 'bti',
      h1: 'ОБМЕРЫ ПЕРЕД ВВОДОМ:',
      h2: 'ДОПУСК ПЛОЩАДИ 5 %',
      law: 'СТ. 55 И СТ. 52 ГРК РФ · ТЕХПЛАН ОКС',
      b1Title: 'Обмеры в допуске ≤ 5 %',
      b1Badge: 'Штатный ввод',
      b1Items: [
        'Габариты в пределах пятна ГПЗУ',
        'Этажность и высота не нарушены',
        'Выдача РнВ и постановка в ЕГРН',
      ],
      b2Title: 'Отклонение свыше 5 %',
      b2Badge: 'Отказ в РнВ',
      b2Items: [
        'Раздвинули оси — или утеплили навес',
        'Техплан КИ — не бьётся с выданным РнС',
        'Правка ПД — и внесение изменений в РнС',
      ],
      priceTop: 'ПАУЗА ПЕРЕД ОТКРЫТИЕМ',
      priceSub: 'переделка ПД и подача',
      priceValue: '+2–3 мес.',
      legend: 'Прирост площади > 5 %',
      footerLeft: 'Сопровождение от РнС до ввода в ЕГРН',
    },
  },
  {
    id: 'prop-5',
    slotLabel: 'Предложенный пост № 5 · Девелопмент и очереди стройки',
    isoKind: 'stages',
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
      iso: 'stages',
      h1: 'СТРОЙКА В 2 ОЧЕРЕДИ',
      h2: 'ПО ОДНОМУ РНС В МО',
      law: 'СТ. 51 И СТ. 55 ГРК РФ · ПП РФ № 87',
      b1Title: 'Два этапа в ПД и РнС',
      b1Badge: 'Ранний ввод № 1',
      b1Items: [
        'Свои вводы сетей и парковка 1-го этапа',
        'Зона стройки 2-го корпуса ограждена в ПОС',
        'РнВ и ЕГРН на 1-й корпус без ожидания',
      ],
      b2Title: 'Без этапов в проекте',
      b2Badge: 'Заморозка сдачи',
      b2Items: [
        'ГСН принимает — только весь комплекс',
        '1-й корпус — стоит без кадастра',
        'Нельзя оформить — долгосрочную аренду',
      ],
      priceTop: 'СТАРТ АРЕНДЫ РАНЬШЕ',
      priceSub: '1-я очередь окупает 2-ю',
      priceValue: '−7 месяцев',
      legend: 'Граница 1-й и 2-й очереди',
      footerLeft: 'Грамотная архитектура проекта и РнС',
    },
  },
];

async function main() {
  // 1. Рендерим 5 PNG 3D-изометрий для браузерного Canvas-редактора и серверных карточек
  const isoMap = {};
  for (const kind of ['crane', 'szz', 'fire', 'bti', 'stages']) {
    const svg = buildIsoSvg(kind, '#FF5A1F');
    const png = new Resvg(svg, {
      font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
      fitTo: { mode: 'width', value: 520 },
    }).render().asPng();
    const p = path.join(ISO_DIR, `iso-${kind}.png`);
    fs.writeFileSync(p, png);
    isoMap[kind] = p;
  }

  // 2. Рендерим 5 эталонных карточек 1080x1080 JPG
  for (const prop of PROPOSALS) {
    const outJpg = path.join(OUT_DIR, prop.image);
    await renderSferaCard(prop.card, isoMap[prop.isoKind], outJpg);
    console.log(`CARD READY: ${outJpg} (${Math.round(fs.statSync(outJpg).size / 1024)} KB)`);
  }

  // 3. Записываем JSON стартовых 5 постов
  const jsonPath = path.join(OUT_DIR, 'proposals.json');
  fs.writeFileSync(jsonPath, JSON.stringify({ version: 1, items: PROPOSALS }, null, 2));
  console.log(`PROPOSALS JSON READY: ${jsonPath}`);
}

main().catch(err => { console.error(err); process.exit(1); });
