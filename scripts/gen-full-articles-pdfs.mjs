#!/usr/bin/env node
/**
 * Генератор 2 сборников ПОЛНОЦЕННЫХ готовых статей в журнальном формате A4 PDF:
 * 1. docs/files/analytics/2026-12-22-dzen-full-articles-examples.pdf (2 полные статьи Дзена со встроенными креативами и фото)
 * 2. docs/files/analytics/2026-12-22-vc-full-articles-examples.pdf   (2 полные статьи VC.ru от 1-го лица со встроенными схемами и фото без бренда)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/pdf-studio';
const require = createRequire(`${STUDIO}/package.json`);
const PDFDocument = require('pdfkit');
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');

const ROOT = '/home/agywork/projects/sfera';
const FONT_DIR = path.join(STUDIO, 'fonts');
const F_REG = path.join(FONT_DIR, 'Manrope-400.ttf');
const F_MED = path.join(FONT_DIR, 'Manrope-500.ttf');
const F_SEMI = path.join(FONT_DIR, 'Manrope-600.ttf');
const F_BOLD = path.join(FONT_DIR, 'Manrope-700.ttf');
const F_EXTRABOLD = path.join(FONT_DIR, 'Manrope-800.ttf');
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));

const LOGO_PNG = path.join(ROOT, 'public/assets/logo-mark.png');
const IMG_DZEN_REKON = path.join(ROOT, 'docs/files/analytics/dzen-example-rekonstrukciya-chart.jpg');
const IMG_DZEN_ETAPY = path.join(ROOT, 'docs/files/analytics/dzen-example-etapy-chart.jpg');
const IMG_436_CLEAN = path.join(ROOT, 'docs/files/max/2026-12-18-case-dmitrov-436-clean.jpg');
const IMG_643_CLEAN = path.join(ROOT, 'docs/files/max/2026-12-11-case-dmitrov-643-clean.jpg');
const IMG_VC_POROG = path.join(ROOT, 'docs/files/analytics/vc-example-porog-1500-chart.jpg');

// 0a. Инфографика для уникальной статьи Дзена № 1 (Ремонт vs Реконструкция)
async function buildDzenRekonChart() {
  const W = 1200, H = 640;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" rx="20" fill="#F8FAFC"/>
    <rect x="0" y="0" width="${W}" height="${H}" rx="20" fill="none" stroke="#DCE3EE" stroke-width="2"/>
    <text x="48" y="62" font-family="Manrope" font-size="29" font-weight="800" fill="#151822">Ремонт или реконструкция (п. 14 ст. 1 ГрК РФ): когда нужно РнС</text>
    <text x="48" y="94" font-family="Manrope" font-size="16" font-weight="500" fill="#64748B">Ориентир для собственников складов, магазинов и автосервисов в Московской области</text>

    <!-- Left: Текущий / капремонт -->
    <rect x="48" y="128" width="536" height="464" rx="20" fill="#FFFFFF" stroke="#86EFAC" stroke-width="2"/>
    <rect x="48" y="128" width="536" height="66" rx="20" fill="#16A34A"/>
    <rect x="48" y="170" width="536" height="24" fill="#16A34A"/>
    <text x="76" y="170" font-family="Manrope" font-size="21" font-weight="800" fill="#FFFFFF">Ремонт / перепланировка (без РнС)</text>

    <text x="76" y="242" font-family="Manrope" font-size="14" font-weight="700" fill="#64748B">ГАБАРИТЫ И ПЛОЩАДЬ ЗДАНИЯ</text>
    <text x="76" y="272" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">Высота и пятно застройки не меняются</text>
    <line x1="76" y1="294" x2="556" y2="294" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="76" y="330" font-family="Manrope" font-size="14" font-weight="700" fill="#64748B">НЕСУЩИЕ КОНСТРУКЦИИ</text>
    <text x="76" y="360" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">Переносим только ненесущие перегородки</text>
    <line x1="76" y1="382" x2="556" y2="382" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="76" y="418" font-family="Manrope" font-size="14" font-weight="700" fill="#64748B">ДОКУМЕНТЫ ДЛЯ РОСРЕЕСТРА</text>
    <text x="76" y="448" font-family="Manrope" font-size="20" font-weight="800" fill="#15803D">Проект перепланировки + техплан КИ</text>

    <rect x="76" y="492" width="480" height="72" rx="14" fill="#F0FDF4"/>
    <text x="98" y="524" font-family="Manrope" font-size="15" font-weight="700" fill="#166534">РЕЗУЛЬТАТ</text>
    <text x="98" y="550" font-family="Manrope" font-size="22" font-weight="800" fill="#15803D">Без ГПЗУ, РнС и ввода · 1 – 1,5 мес.</text>

    <!-- Right: Реконструкция -->
    <rect x="616" y="128" width="536" height="464" rx="20" fill="#FFFFFF" stroke="#FDBA74" stroke-width="2"/>
    <rect x="616" y="128" width="536" height="66" rx="20" fill="#141824"/>
    <rect x="616" y="170" width="536" height="24" fill="#141824"/>
    <text x="644" y="170" font-family="Manrope" font-size="21" font-weight="800" fill="#FFFFFF">Реконструкция (обязательно РнС)</text>

    <text x="644" y="242" font-family="Manrope" font-size="14" font-weight="700" fill="#64748B">ПРИСТРОЙКА, НАДСТРОЙКА, АНТРЕСОЛЬ</text>
    <text x="644" y="272" font-family="Manrope" font-size="20" font-weight="800" fill="#D8430E">Меняется площадь, высота или объём</text>
    <line x1="644" y1="294" x2="1124" y2="294" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="644" y="330" font-family="Manrope" font-size="14" font-weight="700" fill="#64748B">НЕСУЩИЙ КАРКАС И ПЕРЕКРЫТИЯ</text>
    <text x="644" y="360" font-family="Manrope" font-size="20" font-weight="800" fill="#D8430E">Врезаем этаж, проём в несущей, тамбур</text>
    <line x1="644" y1="382" x2="1124" y2="382" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="644" y="418" font-family="Manrope" font-size="14" font-weight="700" fill="#64748B">ОБЯЗАТЕЛЬНАЯ ЦЕПОЧКА В МО</text>
    <text x="644" y="448" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">ГПЗУ → обследование → ПД → РнС → РнВ</text>

    <rect x="644" y="492" width="480" height="72" rx="14" fill="#FFF7ED"/>
    <text x="666" y="524" font-family="Manrope" font-size="15" font-weight="700" fill="#9A3412">РИСК БЕЗ РнС (СТ. 9.5 КОАП РФ)</text>
    <text x="666" y="550" font-family="Manrope" font-size="22" font-weight="800" fill="#D8430E">Приостановка ЕГРН + штраф 0,5–1 млн ₽</text>
  </svg>`;
  const resvg = new Resvg(svg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: W },
  });
  const jpg = await sharp(resvg.render().asPng()).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  fs.writeFileSync(IMG_DZEN_REKON, jpg);
}

// 0b. Инфографика для уникальной статьи Дзена № 2 (Стройка в 2 очереди по одному РнС)
async function buildDzenEtapyChart() {
  const W = 1200, H = 640;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" rx="20" fill="#F8FAFC"/>
    <rect x="0" y="0" width="${W}" height="${H}" rx="20" fill="none" stroke="#DCE3EE" stroke-width="2"/>
    <text x="48" y="62" font-family="Manrope" font-size="29" font-weight="800" fill="#151822">Стройка коммерческого объекта в 2 очереди: когда приходят первые деньги</text>
    <text x="48" y="94" font-family="Manrope" font-size="16" font-weight="500" fill="#64748B">Условная схема для базы / ТЦ общей площадью 2 400 м² (два корпуса по 1 200 м²)</text>

    <!-- Scenario A: 1 общий этап -->
    <rect x="48" y="130" width="1104" height="205" rx="18" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <rect x="48" y="130" width="10" height="205" rx="5" fill="#94A3B8"/>
    <text x="82" y="168" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">Сценарий 1: без выделения этапов в проекте (всё одним блоком)</text>
    <text x="82" y="196" font-family="Manrope" font-size="15" font-weight="500" fill="#64748B">Пока второй корпус не достроен, на первый нельзя получить РнВ и сдать его в официальную аренду</text>

    <rect x="82" y="218" width="540" height="52" rx="10" fill="#E2E8F0"/>
    <text x="104" y="250" font-family="Manrope" font-size="16" font-weight="700" fill="#334155">Мес. 1–7: Стройка 1-го корпуса (0 ₽ выручки)</text>

    <rect x="634" y="218" width="320" height="52" rx="10" fill="#CBD5E1"/>
    <text x="652" y="250" font-family="Manrope" font-size="16" font-weight="700" fill="#334155">Мес. 8–14: 2-й корпус (0 ₽)</text>

    <rect x="966" y="218" width="160" height="52" rx="10" fill="#141824"/>
    <text x="984" y="250" font-family="Manrope" font-size="15" font-weight="800" fill="#FFFFFF">Мес. 15: РнВ</text>
    <text x="82" y="306" font-family="Manrope" font-size="15" font-weight="700" fill="#DC2626">Итог: первый корпус простаивает 7–8 месяцев без официального ввода и арендаторов</text>

    <!-- Scenario B: 2 этапа в ПД и РнС -->
    <rect x="48" y="362" width="1104" height="232" rx="18" fill="#FFFFFF" stroke="#FF5A1F" stroke-width="2"/>
    <rect x="48" y="362" width="10" height="232" rx="5" fill="#FF5A1F"/>
    <text x="82" y="400" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">Сценарий 2: в ПД и РнС сразу выделены 1-й и 2-й этапы строительства</text>
    <text x="82" y="428" font-family="Manrope" font-size="15" font-weight="500" fill="#64748B">У 1-го этапа автономные сети, проезд и парковка — ГСН МО выдаёт РнВ на 1-ю очередь сразу после её готовности</text>

    <rect x="82" y="452" width="380" height="52" rx="10" fill="#FFF7ED" stroke="#FDBA74" stroke-width="1.5"/>
    <text x="102" y="484" font-family="Manrope" font-size="16" font-weight="700" fill="#9A3412">Мес. 1–7: Стройка 1-го этапа</text>

    <rect x="474" y="452" width="150" height="52" rx="10" fill="#16A34A"/>
    <text x="492" y="484" font-family="Manrope" font-size="15" font-weight="800" fill="#FFFFFF">Мес. 8: РнВ №1</text>

    <rect x="636" y="452" width="490" height="52" rx="10" fill="#DCFCE7" stroke="#86EFAC" stroke-width="1.5"/>
    <text x="656" y="484" font-family="Manrope" font-size="15.5" font-weight="800" fill="#15803D">Мес. 8–14: аренда 1-го корпуса + стройка 2-го</text>

    <rect x="82" y="520" width="1044" height="52" rx="12" fill="#F0FDF4"/>
    <text x="104" y="552" font-family="Manrope" font-size="17" font-weight="800" fill="#15803D">Плюс: денежный поток запускается на 7 месяцев раньше и помогает финансировать 2-ю очередь</text>
  </svg>`;
  const resvg = new Resvg(svg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: W },
  });
  const jpg = await sharp(resvg.render().asPng()).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  fs.writeFileSync(IMG_DZEN_ETAPY, jpg);
}

// 1. Генерируем чистую инфографику для статьи VC.ru № 1 (строго без бренда и лого!)
async function buildVcPorogChart() {
  const W = 1200, H = 640;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" rx="20" fill="#F8FAFC"/>
    <rect x="0" y="0" width="${W}" height="${H}" rx="20" fill="none" stroke="#DCE3EE" stroke-width="2"/>
    <text x="48" y="66" font-family="Manrope" font-size="30" font-weight="800" fill="#151822">Порог 1 500 м² (ст. 49 ГрК РФ): как +50 м² меняют бюджет и сроки</text>
    <text x="48" y="98" font-family="Manrope" font-size="17" font-weight="500" fill="#64748B">Условный расчёт для одноэтажного коммерческого здания в Московской области (2026)</text>

    <!-- Left card: 1480 m2 -->
    <rect x="48" y="132" width="536" height="456" rx="20" fill="#FFFFFF" stroke="#86EFAC" stroke-width="2"/>
    <rect x="48" y="132" width="536" height="68" rx="20" fill="#16A34A"/>
    <rect x="48" y="176" width="536" height="24" fill="#16A34A"/>
    <text x="76" y="176" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">Здание 1 480 м² (до порога)</text>

    <text x="76" y="252" font-family="Manrope" font-size="15" font-weight="700" fill="#64748B">ОБЯЗАТЕЛЬНАЯ ЭКСПЕРТИЗА ПД</text>
    <text x="76" y="284" font-family="Manrope" font-size="22" font-weight="800" fill="#15803D">Не требуется (0 ₽)</text>
    <line x1="76" y1="306" x2="556" y2="306" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="76" y="344" font-family="Manrope" font-size="15" font-weight="700" fill="#64748B">ГОССТРОЙНАДЗОР И ЗОС</text>
    <text x="76" y="376" font-family="Manrope" font-size="22" font-weight="800" fill="#15803D">Не требуется · ввод быстрее</text>
    <line x1="76" y1="398" x2="556" y2="398" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="76" y="436" font-family="Manrope" font-size="15" font-weight="700" fill="#64748B">СРОК ДО ПОЛУЧЕНИЯ РнС</text>
    <text x="76" y="468" font-family="Manrope" font-size="22" font-weight="800" fill="#151822">2,5 – 3,5 месяца</text>

    <rect x="76" y="494" width="480" height="68" rx="14" fill="#F0FDF4"/>
    <text x="98" y="536" font-family="Manrope" font-size="26" font-weight="800" fill="#15803D">Итого ПД + РнС: ~1,96 млн ₽</text>

    <!-- Right card: 1530 m2 -->
    <rect x="616" y="132" width="536" height="456" rx="20" fill="#FFFFFF" stroke="#FCA5A5" stroke-width="2"/>
    <rect x="616" y="132" width="536" height="68" rx="20" fill="#141824"/>
    <rect x="616" y="176" width="536" height="24" fill="#141824"/>
    <text x="644" y="176" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">Здание 1 530 м² (+50 м² сверх порога)</text>

    <text x="644" y="252" font-family="Manrope" font-size="15" font-weight="700" fill="#64748B">ОБЯЗАТЕЛЬНАЯ ЭКСПЕРТИЗА ПД</text>
    <text x="644" y="284" font-family="Manrope" font-size="22" font-weight="800" fill="#DC2626">Обязательна (+600–900 тыс. ₽)</text>
    <line x1="644" y1="306" x2="1124" y2="306" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="644" y="344" font-family="Manrope" font-size="15" font-weight="700" fill="#64748B">ГОССТРОЙНАДЗОР, ИЗВЕЩЕНИЕ, ЗОС</text>
    <text x="644" y="376" font-family="Manrope" font-size="22" font-weight="800" fill="#DC2626">Полный цикл проверок ГСН МО</text>
    <line x1="644" y1="398" x2="1124" y2="398" stroke="#EDF0F5" stroke-width="1.5"/>

    <text x="644" y="436" font-family="Manrope" font-size="15" font-weight="700" fill="#64748B">СРОК ДО ПОЛУЧЕНИЯ РнС</text>
    <text x="644" y="468" font-family="Manrope" font-size="22" font-weight="800" fill="#151822">6 – 8 месяцев (+4 месяца)</text>

    <rect x="644" y="494" width="480" height="68" rx="14" fill="#FFF1F2"/>
    <text x="666" y="536" font-family="Manrope" font-size="26" font-weight="800" fill="#DC2626">Итого: ~4,69 млн ₽ (+2,73 млн)</text>
  </svg>`;
  const resvg = new Resvg(svg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: W },
  });
  const jpg = await sharp(resvg.render().asPng()).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  fs.writeFileSync(IMG_VC_POROG, jpg);
}

// 2. Универсальный журнальный рендерер полноценных статей A4 (PDFKit + Manrope)
function renderArticlesPdf(outPath, { docLabel, platform, articles }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 52, bottom: 52, left: 50, right: 50 },
      autoFirstPage: false,
      bufferPages: true,
    });
    const stream = fs.createWriteStream(outPath);
    doc.pipe(stream);

    const PW = 595.28;
    const PH = 841.89;
    const ML = 50;
    const CW = PW - ML * 2; // 495.28

    function ensureSpace(needH) {
      if (doc.y + needH > PH - 60) {
        doc.addPage();
      }
    }

    function drawArticleHeader(art, idx) {
      doc.addPage();
      // Top platform bar
      doc.save();
      doc.roundedRect(ML, 42, CW, 46, 10).fill(platform === 'dzen' ? '#FFF5F0' : '#F1F5F9');
      if (platform === 'dzen') {
        doc.image(LOGO_PNG, ML + 12, 52, { width: 26, height: 26 });
        doc.font(F_EXTRABOLD).fontSize(11).fillColor('#151822').text('Сфера · Проектирование и РНС', ML + 46, 53);
        doc.font(F_MED).fontSize(9).fillColor('#64748B').text(`dzen.ru/sfera_eng · Пример статьи № ${idx + 1} · ${art.readTime}`, ML + 46, 68, { width: CW - 180 });
        doc.roundedRect(ML + CW - 122, 54, 110, 22, 11).fill('#FF5A1F');
        doc.font(F_BOLD).fontSize(8.5).fillColor('#FFFFFF').text(art.rubric, ML + CW - 122, 60, { width: 110, align: 'center' });
      } else {
        doc.circle(ML + 25, 65, 14).fill('#141824');
        doc.font(F_EXTRABOLD).fontSize(10).fillColor('#FFFFFF').text('ГИ', ML + 11, 59, { width: 28, align: 'center' });
        doc.font(F_EXTRABOLD).fontSize(11).fillColor('#151822').text('Имя Эксперта · Главный инженер проекта', ML + 48, 53);
        doc.font(F_MED).fontSize(9).fillColor('#64748B').text(`VC.ru · Недвижимость · Статья № ${idx + 1} · 1-е лицо`, ML + 48, 68, { width: CW - 160 });
        doc.roundedRect(ML + CW - 104, 54, 92, 22, 11).fill('#2563EB');
        doc.font(F_BOLD).fontSize(8.5).fillColor('#FFFFFF').text(art.rubric, ML + CW - 104, 60, { width: 92, align: 'center' });
      }
      doc.restore();

      doc.y = 108;
      // H1 Article Title
      doc.font(F_EXTRABOLD).fontSize(20).fillColor('#151822').text(art.title, ML, doc.y, { width: CW, lineGap: 3 });
      doc.moveDown(0.5);
      // Lead paragraph
      doc.font(F_SEMI).fontSize(11.5).fillColor('#334155').text(art.lead, ML, doc.y, { width: CW, lineGap: 3.5 });
      doc.moveDown(0.7);
    }

    function drawImage(imgPath, caption, maxH = 260) {
      ensureSpace(maxH + 34);
      const y = doc.y;
      doc.save();
      doc.image(imgPath, ML, y, { fit: [CW, maxH], align: 'center' });
      doc.restore();
      // Compute actual rendered height proportionally
      const meta = doc._imageRegistry && Object.values(doc._imageRegistry).find(i => i.label);
      doc.y = y + maxH + 6;
      if (caption) {
        doc.font(F_MED).fontSize(9).fillColor('#64748B').text(caption, ML, doc.y, { width: CW, align: 'center' });
        doc.moveDown(0.7);
      }
    }

    function drawH2(txt) {
      ensureSpace(50);
      doc.moveDown(0.4);
      doc.font(F_EXTRABOLD).fontSize(14).fillColor('#151822').text(txt, ML, doc.y, { width: CW });
      doc.moveDown(0.35);
    }

    function drawP(txt) {
      ensureSpace(40);
      doc.font(F_REG).fontSize(10.5).fillColor('#1E293B').text(txt, ML, doc.y, { width: CW, lineGap: 3.5 });
      doc.moveDown(0.55);
    }

    function drawTable(headers, rows) {
      const colW = [CW * 0.38, CW * 0.31, CW * 0.31];
      const hdrH = 28;
      doc.font(F_BOLD).fontSize(9.5);
      const rowHeights = rows.map(r => {
        let mh = 28;
        r.forEach((cell, ci) => {
          const h = doc.heightOfString(cell, { width: colW[ci] - 16 }) + 16;
          if (h > mh) mh = h;
        });
        return Math.ceil(mh);
      });
      const needH = hdrH + rowHeights.reduce((a, b) => a + b, 0) + 16;
      ensureSpace(needH);
      let y = doc.y;

      doc.save();
      doc.roundedRect(ML, y, CW, hdrH, 6).fill('#141824');
      let cx = ML;
      headers.forEach((h, i) => {
        doc.font(F_BOLD).fontSize(8.5).fillColor('#FFFFFF').text(h, cx + 8, y + 9, { width: colW[i] - 14 });
        cx += colW[i];
      });
      y += hdrH;

      rows.forEach((r, ri) => {
        const rh = rowHeights[ri];
        const bg = ri % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        doc.rect(ML, y, CW, rh).fill(bg);
        doc.moveTo(ML, y + rh).lineTo(ML + CW, y + rh).strokeColor('#E2E8F0').lineWidth(0.7).stroke();
        let rx = ML;
        r.forEach((cell, ci) => {
          const isLast = ri === rows.length - 1 && ci === 2;
          doc.font(ci === 0 || isLast ? F_BOLD : F_REG).fontSize(9.2)
             .fillColor(isLast ? '#D8430E' : '#1E293B')
             .text(cell, rx + 8, y + 7, { width: colW[ci] - 14 });
          rx += colW[ci];
        });
        y += rh;
      });
      doc.restore();
      doc.y = y + 12;
    }

    function drawQuote(title, items) {
      doc.font(F_SEMI).fontSize(9.8);
      let contentH = 34;
      items.forEach(it => {
        contentH += doc.heightOfString('•  ' + it, { width: CW - 28, lineGap: 2 }) + 6;
      });
      const boxH = Math.ceil(contentH + 8);
      ensureSpace(boxH + 10);
      const y = doc.y;
      doc.save();
      doc.roundedRect(ML, y, CW, boxH, 10).fill('#FFF7F4');
      doc.rect(ML, y, 4, boxH).fill('#FF5A1F');
      doc.font(F_EXTRABOLD).fontSize(10.5).fillColor('#D8430E').text(title, ML + 16, y + 10, { width: CW - 28 });
      let iy = y + 30;
      items.forEach(it => {
        doc.font(F_SEMI).fontSize(9.8).fillColor('#151822').text('•  ' + it, ML + 16, iy, { width: CW - 28, lineGap: 2 });
        iy = doc.y + 5;
      });
      doc.restore();
      doc.y = y + boxH + 12;
    }

    function drawLink(label, url) {
      doc.font(F_BOLD).fontSize(9.2);
      const lh = Math.ceil(doc.heightOfString(`${label}: ${url}`, { width: CW - 24 }) + 18);
      ensureSpace(lh + 10);
      const y = doc.y;
      doc.save();
      doc.roundedRect(ML, y, CW, lh, 8).fill('#EFF6FF');
      doc.font(F_BOLD).fontSize(9.2).fillColor('#1D4ED8').text(`${label}: ${url}`, ML + 12, y + 9, { width: CW - 24 });
      doc.restore();
      doc.y = y + lh + 10;
    }

    function drawOutro(question, tags) {
      doc.font(F_BOLD).fontSize(10);
      const qh = Math.ceil(doc.heightOfString(question, { width: CW - 28, lineGap: 2 }) + 20);
      ensureSpace(qh + 28);
      const y = doc.y;
      doc.save();
      doc.roundedRect(ML, y, CW, qh, 10).fill('#141824');
      doc.font(F_BOLD).fontSize(10).fillColor('#FFFFFF').text(question, ML + 14, y + 10, { width: CW - 28, lineGap: 2 });
      doc.restore();
      doc.y = y + qh + 8;
      if (tags) {
        doc.font(F_BOLD).fontSize(9).fillColor('#64748B').text(tags, ML, doc.y, { width: CW });
      }
    }

    articles.forEach((art, idx) => {
      drawArticleHeader(art, idx);
      art.blocks.forEach(b => {
        if (b.type === 'h2') drawH2(b.text);
        else if (b.type === 'p') drawP(b.text);
        else if (b.type === 'img') drawImage(b.path, b.caption, b.maxH || 250);
        else if (b.type === 'table') drawTable(b.headers, b.rows);
        else if (b.type === 'quote') drawQuote(b.title, b.items);
        else if (b.type === 'link') drawLink(b.label, b.url);
        else if (b.type === 'outro') drawOutro(b.question, b.tags);
      });
    });

    // Footer with page numbers on every page (lineBreak: false prevents blank overflow pages!)
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.save();
      doc.moveTo(ML, PH - 38).lineTo(PW - ML, PH - 38).strokeColor('#E2E8F0').lineWidth(0.8).stroke();
      doc.font(F_MED).fontSize(8.5).fillColor('#7D8699').text(docLabel, ML, PH - 30, { lineBreak: false });
      const pgLabel = `Стр. ${i + 1} из ${range.count}`;
      const pgW = doc.font(F_BOLD).fontSize(8.5).widthOfString(pgLabel);
      doc.font(F_BOLD).fontSize(8.5).fillColor('#151822').text(pgLabel, PW - ML - pgW, PH - 30, { lineBreak: false });
      doc.restore();
    }

    doc.end();
    stream.on('finish', () => {
      console.log(`READY: ${outPath} (${range.count} pages, ${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
      resolve();
    });
    stream.on('error', reject);
  });
}

// ============================================================================
// ПОЛНОЦЕННЫЕ СТАТЬИ ДЛЯ ДЗЕНА (2 шт., 100 % уникальные темы: 0 пересечений с MAX и VC!)
// ============================================================================
const DZEN_ARTICLES = [
  {
    rubric: 'РЕКОНСТРУКЦИЯ МО',
    readTime: '4 мин чтения · ~3 700 зн.',
    title: 'Пристройка или антресоль к магазину и складу: 4 признака, когда это реконструкция с РнС, а не ремонт',
    lead: 'Частая ситуация у владельцев действующих коммерческих зданий в Подмосковье: арендатор просит пристроить тёплый тамбур разгрузки на 160 м² или смонтировать внутри склада второй уровень (антресоль) под офис. Кажется, что раз земля своя и здание уже стоит, можно оформить всё как перепланировку — но при обращении в Росреестр приходит приостановка.',
    blocks: [
      { type: 'img', path: IMG_DZEN_REKON, maxH: 255, caption: 'Рис. 1. Граница между текущим ремонтом и реконструкцией по п. 14 ст. 1 ГрК РФ' },
      { type: 'h2', text: '1. Четыре признака, после которых работы считаются реконструкцией' },
      { type: 'p', text: 'Пункт 14 статьи 1 Градостроительного кодекса РФ даёт чёткий критерий: любые работы, которые меняют параметры объекта капитального строительства (высоту, количество этажей, общую площадь, строительный объём) или затрагивают несущие конструкции, юридически являются реконструкцией, а не ремонтом.' },
      { type: 'p', text: 'На практике под реконструкцию почти всегда попадают: капитальная пристройка (даже небольшая — разгрузочная рампа с навесом на фундаменте, тамбур, пристроенная котельная), надстройка мансарды или второго этажа, монтаж антресольного этажа (особенно если его площадь превышает 40 % помещения или он опирается на самостоятельный каркас) и пробивка крупных проёмов в несущих стенах.' },
      { type: 'h2', text: '2. Что происходит, если пристроить «по-быстрому» без РнС' },
      { type: 'p', text: 'Пока здание не трогают в ЕГРН, пристройка может простоять год или два. Проблемы начинаются в момент, когда нужно зарегистрировать долгосрочный договор аренды с сетевым ритейлером, продать объект или взять кредит под залог недвижимости. Кадастровый инженер обязан зафиксировать фактические контуры и площадь здания — и Росреестр сразу видит увеличение площади без разрешения на реконструкцию.' },
      { type: 'table',
        headers: ['Вид работ в коммерческом здании', 'Юридический статус', 'Какие документы требуются в МО'],
        rows: [
          ['Перенос ненесущих перегородок и отделка', 'Перепланировка / ремонт', 'Проект перепланировки + новый техплан (без РнС)'],
          ['Пристройка тамбура / разгрузки на фундаменте', 'Реконструкция (ст. 1 ГрК)', 'ГПЗУ + обследование + ПД + РнС + РнВ'],
          ['Антресоль или надстройка 2-го этажа', 'Реконструкция (рост площади)', 'Полный цикл РнС на реконструкцию'],
          ['Работы без РнС (если выявлены при проверке)', 'Самовольная реконструкция', 'Приостановка ЕГРН + штраф 0,5–1 млн ₽ (КоАП 9.5)'],
        ]
      },
      { type: 'h2', text: '3. Как правильно подготовиться к расширению здания' },
      { type: 'p', text: 'Перед началом работ важно проверить два момента: не исчерпан ли предельный процент застройки участка по действующему ГПЗУ и выдержат ли существующие фундаменты и каркас дополнительную нагрузку (для этого делают техническое обследование строительных конструкций). Если всё в допуске, готовят проект реконструкции, получают РнС в Главгосстройнадзоре МО и спокойно вводят обновлённое здание в эксплуатацию.' },
      { type: 'quote', title: 'Чек-лист собственника перед расширением склада или магазина', items: [
        'Оцените, меняются ли внешние габариты, высота, общая площадь здания или несущие элементы.',
        'Если меняется хотя бы один параметр — закладывайте в график процедуру РнС на реконструкцию (4–6 месяцев).',
        'Закажите техническое обследование существующих конструкций до разработки проектной документации.',
        'Не подписывайте с арендатором жёсткие сроки сдачи пристройки без учёта времени на ГПЗУ и РнС.',
      ]},
      { type: 'link', label: 'Как получить разрешение на реконструкцию в МО', url: 'проектирование-под-ключ.рф/uslugi/rekonstrukciya-zdaniy/?utm_source=dzen&utm_medium=article&utm_campaign=rekonpriznaki' },
      { type: 'outro', question: 'Приходилось сталкиваться с приостановкой в Росреестре из-за пристройки, тамбура или антресоли? Как в итоге оформляли изменения?', tags: 'Теги: #реконструкциямо  #рнсмо  #коммерческаянедвижимость  #росреестр  #складмо' },
    ],
  },
  {
    rubric: 'ДЕВЕЛОПМЕНТ И РНС',
    readTime: '4 мин чтения · ~3 800 зн.',
    title: 'Стройка в 2 очереди по одному РнС: как законно сдать первую половину склада или ТЦ, пока строится вторая',
    lead: 'Когда на участке планируют построить базу или торговый комплекс площадью 2 000–3 000 м², редко кто хочет замораживать весь бюджет на полтора года. Градостроительный кодекс позволяет разбить стройку на этапы в рамках одного разрешения на строительство — но если не заложить это в проекте заранее, первую очередь нельзя будет ввести в эксплуатацию отдельно.',
    blocks: [
      { type: 'img', path: IMG_DZEN_ETAPY, maxH: 255, caption: 'Рис. 1. Экономика двух подходов: общий ввод всего комплекса против выделенных этапов строительства' },
      { type: 'h2', text: 'Почему нельзя просто «сдать первый корпус раньше» без этапов в проекте' },
      { type: 'p', text: 'Главгосстройнадзор МО выдаёт разрешение на ввод в эксплуатацию (РнВ) строго в тех границах, которые прописаны в разрешении на строительство. Если в проектной документации два корпуса или две очереди склада заведены как один неделимый объект, инспектор не примет первый корпус, пока на участке полностью не завершён второй и не закрыто общее благоустройство.' },
      { type: 'p', text: 'В итоге готовое здание с отделкой и сетями простаивает 6–8 месяцев без постановки на кадастровый учёт, либо собственник рискует запускать арендаторов без РнВ — под штрафы и отказ банков в регистрации долгосрочной аренды.' },
      { type: 'h2', text: 'Три обязательных условия, чтобы этап приняли как самостоятельный' },
      { type: 'p', text: 'По постановлению Правительства РФ № 87 и ст. 51 ГрК РФ этап строительства — это часть объекта, которая может безопасно и автономно эксплуатироваться до завершения остальных очередей. Чтобы Главгосстройнадзор МО согласовал разбиение, в проекте должны быть решены три вопроса:' },
      { type: 'table',
        headers: ['Условие выделения 1-го этапа', 'Что должно быть в проекте', 'Почему без этого придёт отказ'],
        rows: [
          ['Автономные инженерные сети', 'Свой ввод электричества, воды/тепла, пожарных сетей на 1-ю очередь', '1-й корпус должен работать без недостроенной 2-й очереди'],
          ['Безопасный подъезд и парковка', 'Свой въезд, разворот пожарной техники и расчётные парковочные места', 'Посетители и арендаторы не могут ходить через стройплощадку'],
          ['Изолированная зона 2-й очереди', 'В разделе ПОС показано ограждение и отдельный заезд техники на 2-й этап', 'Требование техники безопасности при параллельной стройке'],
        ]
      },
      { type: 'h2', text: 'Что это даёт собственнику в деньгах и графике' },
      { type: 'p', text: 'Когда в проекте и РнС изначально выделены 1-й и 2-й этапы, после завершения первого корпуса кадастровый инженер делает техплан именно на первую очередь. Здание получает РнВ, встаёт на учёт в ЕГРН и начинает приносить арендный поток на 6–8 месяцев раньше. Эти деньги часто закрывают часть затрат на достройку второй очереди — без дорогих кредитов.' },
      { type: 'quote', title: 'Что важно учесть до старта проектирования в 2 очереди', items: [
        'Решение о выделении этапов принимают до начала стадии П (добавлять этапы в готовое РнС дольше и дороже).',
        'Проверьте суммарную площадь всех этапов: если общая площадь комплекса выше 1 500 м², нужна экспертиза ПД (либо разделение участка).',
        'Заложите в раздел ПЗУ и ПОС независимое благоустройство, парковку и пожарный проезд для 1-й очереди.',
        'Оформите техприсоединение к сетям с поэтапным вводом мощности, чтобы не переплачивать за резерв на старте.',
      ]},
      { type: 'link', label: 'Как мы проектируем коммерческие комплексы и получаем РнС в МО', url: 'проектирование-под-ключ.рф/uslugi/razreshenie-na-stroitelstvo/?utm_source=dzen&utm_medium=article&utm_campaign=etapy2ocheredi' },
      { type: 'outro', question: 'Если строите базу или ТЦ больше 1 500 м² — предпочитаете запускать всё одной очередью или делить на этапы, чтобы быстрее выйти на аренду?', tags: 'Теги: #девелопментмо  #этапыстроительства  #рнсмо  #складмо  #коммерческаястройка' },
    ],
  },
];

// ============================================================================
// ПОЛНОЦЕННЫЕ СТАТЬИ ДЛЯ VC.RU (2 шт., строго 1-е лицо, 0 бренда, 0 UTM, 1 ссылка)
// ============================================================================
const VC_ARTICLES = [
  {
    rubric: 'НЕДВИЖИМОСТЬ',
    readTime: '5 мин чтения · ~4 000 зн.',
    title: 'Порог 1 500 м² в коммерческой стройке МО: почему лишние 50 метров обходятся в +2,73 млн ₽ и 4 месяца',
    lead: 'Разбираю самую дорогую ошибку, с которой я регулярно сталкиваюсь на объектах в Московской области. Заказчик планирует склад или магазин на 1 450–1 480 м², а перед стартом проекта просит «докинуть ещё 50 м² про запас» — и незаметно перешагивает границу ст. 49 Градостроительного кодекса.',
    blocks: [
      { type: 'img', path: IMG_VC_POROG, maxH: 250, caption: 'Сравнение экономики и сроков при переходе через порог 1 500 м² (условный расчёт, МО 2026)' },
      { type: 'h2', text: 'Что юридически происходит на отметке 1 501 м²' },
      { type: 'p', text: 'По части 2 статьи 49 ГрК РФ отдельно стоящие нежилые здания высотой не более двух этажей и общей площадью до 1 500 м² (если они не предназначены для проживания граждан и не требуют установления санитарно-защитной зоны за границами участка) освобождены от обязательной экспертизы проектной документации.' },
      { type: 'p', text: 'Как только общая площадь в проекте становится 1 501 м², объект автоматически переходит в другой режим. Включается обязательная государственная или негосударственная экспертиза проектной документации и результатов инженерных изысканий, а на этапе стройки — полноценный государственный строительный надзор с извещением о начале работ, проверками по программе и получением ЗОС.' },
      { type: 'h2', text: 'Считаем реальную разницу в деньгах и сроках' },
      { type: 'p', text: 'Для наглядности я свёл в таблицу типовой условный расчёт для одноэтажного склада в Подмосковье. Сравним два варианта на одном и том же участке: 1 480 м² и 1 530 м² (разница всего 3,3 % полезной площади).' },
      { type: 'table',
        headers: ['Статья затрат (МО, 2026)', 'Здание 1 480 м²', 'Здание 1 530 м² (+50 м²)'],
        rows: [
          ['Инженерные изыскания (полный цикл)', '440 000 ₽', '600 000 ₽ (под экспертизу)'],
          ['Проектная и рабочая документация', '1 520 000 ₽', '2 850 000 ₽ (+доп. разделы)'],
          ['Экспертиза ПД и отработка замечаний', '0 ₽ (не требуется)', '1 240 000 ₽ + 4 мес. графика'],
          ['Итого бюджет до выхода на стройку', '1 960 000 ₽', '4 690 000 ₽ (+2,73 млн ₽)'],
        ]
      },
      { type: 'p', text: 'При этом 50 лишних квадратных метров коммерческой площади в МО приносят в аренде около 40–55 тыс. ₽ в месяц. Простая арифметика показывает: только прямые дополнительные затраты на проектирование и экспертизу (2,73 млн ₽) будут окупаться почти 4,5–5 лет — не считая упущенной выручки за 4 месяца простоя, пока объект проходит экспертизу.' },
      { type: 'h2', text: 'Как я обычно решаю эту вилку на практике' },
      { type: 'p', text: 'Прежде чем утверждать ТЗ на проектирование, я всегда проверяю два альтернативных сценария. Первый — оптимизация планировки и высоты: иногда достаточно поднять рабочую высоту стеллажей на 1–1,5 метра и оставить площадь 1 485 м², сохранив ту же вместимость склада. Второй — если бизнесу реально нужно 2 000–2 500 м², на крупном участке часто выгоднее разбить застройку на два независимых корпуса до 1 490 м² с соблюдением противопожарных разрывов.' },
      { type: 'p', text: 'Важно помнить и про исключения: даже объект площадью 900 м² попадёт на экспертизу, если его санитарно-защитная зона выходит за границы земельного участка или здание относится к категории технически сложных. Полный перечень критериев и исключений ст. 49 ГрК РФ я держу под рукой в справочном разборе.' },
      { type: 'link', label: 'Справочная памятка по экспертизе ПД (без UTM)', url: 'проектирование-под-ключ.рф/articles/ekspertiza-proektnoy-dokumentacii/' },
      { type: 'outro', question: 'Коллеги и девелоперы, как вы обычно поступаете в диапазоне 1 500–1 800 м²: ужимаете пятно до 1 490 м², делите на два здания или спокойно идёте в негосударственную экспертизу?', tags: 'Формат VC.ru: 0 упоминаний бренда · 0 UTM-меток · 1 справочная ссылка в теле · голос практика от 1-го лица' },
    ],
  },
  {
    rubric: 'РАЗБОР КЕЙСА',
    readTime: '4,5 мин чтения · ~3 900 зн.',
    title: 'Два коммерческих здания в Дмитрове: как я довёл объекты 643,5 и 436,8 м² от РнС до ввода за 96 и 106 дней',
    lead: 'Осенью 2026 года у меня в работе были два соседних одноэтажных объекта бытового обслуживания в с. Семёновское (Дмитровский м.о.). Оба прошли путь от разрешения на строительство до официального ввода в эксплуатацию за 3–3,5 месяца и получили РнВ в один день — 1 декабря 2026 года. Разбираю, за счёт чего получилось уложиться в такой график.',
    blocks: [
      { type: 'img', path: IMG_643_CLEAN, maxH: 235, caption: 'Объект № 1 (643,5 м², с. Семёновское, Дмитровский м.о.): готовность к вводу в эксплуатацию' },
      { type: 'h2', text: 'Сравнение двух объектов: цифры, даты и реальные допуски' },
      { type: 'p', text: 'Главгосстройнадзор МО выдал разрешения на строительство на оба здания в августе 2026 года со стандартным сроком действия 2,5 года — до 2029 года. Но застройщик не стал растягивать стройку на два сезона: металлокаркас, сэндвич-панели, витражное остекление и благоустройство парковки закрыли за одну осень.' },
      { type: 'table',
        headers: ['Показатель объекта', 'Объект № 1 (643,5 м²)', 'Объект № 2 (436,8 м²)'],
        rows: [
          ['Разрешение на строительство', '17.08.2026 (RU50-04-38945)', '27.08.2026 (RU50-04-39052)'],
          ['Технический план (обмеры)', '20 ноября 2026', '20 ноября 2026'],
          ['Разрешение на ввод (РнВ)', '01.12.2026 (RU50-04-40222)', '01.12.2026 (RU50-04-40223)'],
          ['Итого срок от РнС до ввода', '106 дней (отклонение −1,87 %)', '96 дней (ввод за 11 дней)'],
        ]
      },
      { type: 'img', path: IMG_436_CLEAN, maxH: 220, caption: 'Объект № 2 (436,8 м², участок 50:04:0200404:1537): одноэтажное здание с витринным фасадом и парковкой' },
      { type: 'h2', text: 'Три детали, которые решили исход ввода за 11 дней' },
      { type: 'p', text: 'Первая деталь — жёсткий контроль фактической площади. По первому зданию проектная площадь составляла 655,78 м², а после фактических обмеров БТИ/кадастрового инженера 20 ноября вышла 643,5 м². Разница — 12,28 м², или ровно −1,87 %. По градостроительным нормам отклонение в пределах 5 % (при сохранении отступов, этажности и пятна) не требует внесения изменений в РнС.' },
      { type: 'p', text: 'Вторая деталь — благоустройство и парковка сделаны строго по схеме ПЗУ до приезда кадастрового инженера. Часто собственники откладывают асфальт и разметку парковочных мест на весну, а потом ловят приостановку при вводе. Здесь к 20 ноября уже лежал асфальт, стояли бордюры и была нанесена разметка.' },
      { type: 'p', text: 'Третья деталь — пакет документов на ввод собирался параллельно с отделкой, а не после окончания стройки. Полный чек-лист бумаг, которые проверяет Главгосстройнадзор МО перед выдачей РнВ, описан в отдельной справочной статье.' },
      { type: 'link', label: 'Справочный чек-лист ввода нежилого здания (без UTM)', url: 'проектирование-под-ключ.рф/articles/vvod-v-ekspluataciyu-nezhilogo-zdaniya/' },
      { type: 'outro', question: 'Кто вводил коммерческие объекты в Подмосковье в 2026 году — какие замечания при подаче на РнВ встречались чаще всего и сколько дней заняло рассмотрение?', tags: 'Формат VC.ru: чистые фото без логотипов · реальные номера документов · 0 продаж · учёт переходов по рефереру vc.ru' },
    ],
  },
];

async function main() {
  await buildDzenRekonChart();
  await buildDzenEtapyChart();
  await buildVcPorogChart();
  await renderArticlesPdf(
    path.join(ROOT, 'docs/files/analytics/2026-12-22-dzen-full-articles-examples.pdf'),
    { docLabel: 'Примеры полноценных оформленных статей для Дзен-канала «Сфера» (dzen.ru/sfera_eng)', platform: 'dzen', articles: DZEN_ARTICLES }
  );
  await renderArticlesPdf(
    path.join(ROOT, 'docs/files/analytics/2026-12-22-vc-full-articles-examples.pdf'),
    { docLabel: 'Примеры полноценных оформленных статей для личной колонки на VC.ru (без бренда и UTM)', platform: 'vc', articles: VC_ARTICLES }
  );
}

main().catch(err => { console.error(err); process.exit(1); });
