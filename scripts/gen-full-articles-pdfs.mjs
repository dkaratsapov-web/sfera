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
const IMG_FLOOD = path.join(ROOT, 'docs/files/max/2026-12-22-zona-podtopleniya-20m.jpg');
const IMG_436_CARD = path.join(ROOT, 'docs/files/max/2026-12-18-case-dmitrov-436-card.jpg');
const IMG_436_CLEAN = path.join(ROOT, 'docs/files/max/2026-12-18-case-dmitrov-436-clean.jpg');
const IMG_643_CLEAN = path.join(ROOT, 'docs/files/max/2026-12-11-case-dmitrov-643-clean.jpg');
const IMG_VC_POROG = path.join(ROOT, 'docs/files/analytics/vc-example-porog-1500-chart.jpg');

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
// ПОЛНОЦЕННЫЕ СТАТЬИ ДЛЯ ДЗЕНА (2 шт., со встроенными креативами и фото)
// ============================================================================
const DZEN_ARTICLES = [
  {
    rubric: 'НОВЫЕ ПРАВИЛА МО',
    readTime: '4 мин чтения · ~3 600 зн.',
    title: 'Зона подтопления у рек в МО сужена с 50 до 20 метров: как разблокировать участок после 6 декабря',
    lead: 'С 6 декабря 2026 года вступило в силу постановление Правительства РФ № 1607 (от 28.11.2026). Для владельцев коммерческих участков рядом с реками и водоёмами в Подмосковье это реальный шанс вернуть до 30 метров пятна застройки — но только если правильно обновить данные в ЕГРН.',
    blocks: [
      { type: 'img', path: IMG_FLOOD, maxH: 270, caption: 'Рис. 1. Инфографика для статьи: как меняется допустимое пятно застройки по ПП РФ № 1607' },
      { type: 'h2', text: 'Почему раньше участки у воды «зависали» на этапе ГПЗУ' },
      { type: 'p', text: 'На практике в Московской области полоса возможного подтопления (ЗОУИТ) нередко накрывала до 50 метров от береговой линии. Когда собственник заказывал градостроительный план земельного участка (ГПЗУ), на чертеже появлялась красная штриховка почти на половину территории.' },
      { type: 'p', text: 'Формально строить на таком участке можно было только после дорогостоящего комплекса защитных мероприятий и долгих согласований, а при подаче обычного комплекта на разрешение на строительство (РнС) Главгосстройнадзор МО выдавал отказ. В результате выгодные площадки рядом с трассами и посёлками годами простаивали без реализации.' },
      { type: 'h2', text: 'Что изменило постановление Правительства РФ № 1607' },
      { type: 'p', text: 'Новый документ позволяет сократить расчётную полосу возможного подтопления с 50 до 20 метров — при условии, что в проектной документации предусмотрена инженерная защита территории (дренажная система, вертикальная планировка с подсыпкой, берегоукрепление или отвод поверхностных стоков).' },
      { type: 'table',
        headers: ['Параметр участка у воды', 'Как было до 6 декабря', 'Как стало (ПП РФ № 1607)'],
        rows: [
          ['Ширина зоны подтопления', 'До 50 метров от границы воды', 'Сокращается до 20 метров'],
          ['Свободное пятно застройки', 'Сильно зажато, риск отказа РнС', '+30 метров возвращается в работу'],
          ['Обязательное условие', 'Сложные индивидуальные СТУ', 'Инженерная защита в проекте'],
          ['Обновление сведений ЕГРН', 'Без изменений границ', 'Требуется официальная корректировка'],
        ]
      },
      { type: 'h2', text: 'Главная ловушка: в ЕГРН старые 50 метров сами не исчезнут' },
      { type: 'p', text: 'Самая частая ошибка, которую сейчас допускают застройщики — сразу подавать старый проект на РнС в надежде, что чиновники автоматически применят новую норму. Система межведомственного взаимодействия (РПГУ и ИСОГД МО) проверяет участок по действующим координатам ЗОУИТ в ЕГРН. Пока в реестре числится старая граница 50 метров, автоматическая проверка будет возвращать замечания.' },
      { type: 'quote', title: 'Пошаговый план: как использовать новое правило без отказов', items: [
        'Закажите свежий ГПЗУ и актуальную выписку ЕГРН — проверьте точную ширину зоны подтопления и сопутствующие ограничения (водоохранная зона, прибрежная защитная полоса).',
        'Проведите инженерно-геологические и гидрометеорологические изыскания, чтобы расчётом обосновать состав инженерной защиты.',
        'Заложите защитные мероприятия (подсыпка, дренаж, ливнёвка с очистными) в разделы ПЗУ и КР проектной документации.',
        'Официально скорректируйте границы ЗОУИТ и только после этого подавайте пакет на РнС через РПГУ Московской области.',
      ]},
      { type: 'link', label: 'Подробный разбор проверки ГПЗУ и ЗОУИТ', url: 'проектирование-под-ключ.рф/uslugi/gpzu/?utm_source=dzen&utm_medium=article&utm_campaign=pp1607' },
      { type: 'outro', question: 'У кого есть участок рядом с рекой в Подмосковье — проверяли уже обновлённый ГПЗУ после 6 декабря? Напишите округ в комментариях, разберём нюансы.', tags: 'Теги: #зоуит  #гпзумо  #участокмо  #пп1607  #строительствомо' },
    ],
  },
  {
    rubric: 'РЕАЛЬНЫЙ КЕЙС МО',
    readTime: '4 мин чтения · ~3 800 зн.',
    title: 'Построили и ввели здание 436,8 м² в Дмитрове за 96 дней: реальный разбор этапов, сроков и документов',
    lead: 'От получения разрешения на строительство 27 августа до готового, официально введённого в эксплуатацию коммерческого здания в с. Семёновское (Дмитровский м.о.) прошло ровно 96 дней. Показываем реальные цифры, документы и инженерные решения, которые позволили сдать объект с первой подачи.',
    blocks: [
      { type: 'img', path: IMG_436_CARD, maxH: 265, caption: 'Рис. 1. Итоговая карточка объекта в Дмитровском м.о. (с. Семёновское, 436,8 м²)' },
      { type: 'h2', text: 'Исходная задача: быстро выйти на стройку без лишней экспертизы' },
      { type: 'p', text: 'На земельном участке с кадастровым номером 50:04:0200404:1537 в Дмитровском округе планировалось одноэтажное коммерческое здание бытового обслуживания с витринным фасадом и удобной парковкой перед входом. Ключевым требованием заказчика был быстрый запуск объекта до конца 2026 года, без затягивания на полугодовую экспертизу.' },
      { type: 'p', text: 'Ещё на этапе предпроектного анализа мы проверили ВРИ, красные линии, отступы и ограничения ГПЗУ. Объект вписали в один этаж площадью до 1 500 м² без выхода санитарно-защитной зоны (СЗЗ) за границы участка — по ст. 49 ГрК РФ это законно освобождает проект от обязательной экспертизы и государственного строительного надзора.' },
      { type: 'table',
        headers: ['Этап реализации объекта', 'Фактическая дата', 'Документ / результат'],
        rows: [
          ['Выдача разрешения на строительство', '27 августа 2026', 'РнС № RU50-04-39052-2026'],
          ['Строительно-монтажные работы', 'Сентябрь – ноябрь 2026', 'Коробка, витражи, сети, парковка'],
          ['Обмеры и технический план', '20 ноября 2026', 'Фактическая площадь 436,8 м²'],
          ['Разрешение на ввод в эксплуатацию', '1 декабря 2026', 'РнВ № RU50-04-40223-2026 (11 дней)'],
        ]
      },
      { type: 'img', path: IMG_436_CLEAN, maxH: 230, caption: 'Рис. 2. Реальное построенное здание бытового обслуживания 436,8 м² перед сдачей в эксплуатацию' },
      { type: 'h2', text: 'Почему разрешение на ввод выдали за 11 дней с первой подачи' },
      { type: 'p', text: 'Большинство задержек на финале стройки возникает не из-за самого надзора, а из-за расхождений между проектом и фактом: смещённой парковки, изменённых габаритов, забытых мест МГН или расхождений в техническом плане. Здесь проект изначально готовился под реальное строительство: все отступы, уклоны благоустройства и инженерные выводы были увязаны заранее.' },
      { type: 'quote', title: '4 фактора, которые сэкономили заказчику 4–5 месяцев', items: [
        'Проверка ГПЗУ и ВРИ до проектирования — никаких сюрпризов при подаче через РПГУ.',
        'Одноэтажный формат до 1 500 м² без СЗЗ за границами участка — законный выход без экспертизы.',
        'Точное соблюдение проектных габаритов на стройке — отсутствие пересогласования РнС.',
        'Заранее собранный комплект актов и техплан без ошибок — РнВ выдано за 11 календарных дней.',
      ]},
      { type: 'link', label: 'Порядок и стоимость ввода нежилого здания в МО', url: 'проектирование-под-ключ.рф/uslugi/vvod-v-ekspluataciyu/?utm_source=dzen&utm_medium=article&utm_campaign=dmitrov436' },
      { type: 'outro', question: 'А сколько времени у вас занимал путь от РнС до ввода коммерческого здания в Подмосковье? Поделитесь опытом в комментариях.', tags: 'Теги: #дмитров  #вводвэксплуатацию  #рнсмо  #коммерческаястройка  #кейсмо' },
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
