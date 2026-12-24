#!/usr/bin/env node
/**
 * Генератор 3 клиентских PDF-презентаций в фирменном стиле «Сфера» (16:9, 1920x1080):
 * 1. docs/files/direct/2026-12-22-direct-audit.pdf
 * 2. docs/files/analytics/2026-12-22-dzen-audit-reboot.pdf
 * 3. docs/files/analytics/2026-12-22-vc-growth-plan.pdf
 *
 * Тон: спокойный, дипломатичный, партнёрский (акцент на том, что уже работает и какие шаги усилят результат).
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
const PREVIEW_ROOT = '/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/meeting_pdfs';
fs.mkdirSync(PREVIEW_ROOT, { recursive: true });

const LOGO_B64 = fs.readFileSync(path.join(ROOT, 'public/assets/logo-mark.png')).toString('base64');
const CASE_643_B64 = fs.readFileSync(path.join(ROOT, 'docs/files/max/2026-12-11-case-dmitrov-643-clean.jpg')).toString('base64');
const CASE_436_B64 = fs.readFileSync(path.join(ROOT, 'docs/files/max/2026-12-18-case-dmitrov-436-clean.jpg')).toString('base64');
const FONT_DIR = path.join(STUDIO, 'fonts');
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));

const W = 1920, H = 1080;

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

function chrome(slideNum, totalSlides, sectionLabel, footerLeft) {
  const n = String(slideNum).padStart(2, '0');
  const t = String(totalSlides).padStart(2, '0');
  return `
    <image href="data:image/png;base64,${LOGO_B64}" x="72" y="44" width="44" height="44"/>
    <text x="128" y="78" font-family="Manrope" font-size="34" font-weight="800" fill="#151822" letter-spacing="-0.8">сфера</text>
    <line x1="256" y1="46" x2="256" y2="86" stroke="#D5DCE6" stroke-width="1.5"/>
    <text x="276" y="72" font-family="Manrope" font-size="16" font-weight="700" fill="#646E82" letter-spacing="0.8">${esc(sectionLabel.toUpperCase())}</text>
    <text x="${W - 72}" y="72" text-anchor="end" font-family="Manrope" font-size="16" font-weight="700" fill="#646E82">${n} / ${t}</text>
    <line x1="72" y1="${H - 64}" x2="${W - 72}" y2="${H - 64}" stroke="#E5E9F0" stroke-width="1.5"/>
    <text x="72" y="${H - 28}" font-family="Manrope" font-size="17" font-weight="500" fill="#7D8699">${esc(footerLeft)}</text>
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

function coverSlide({ badge, title1, title2, subtitle, heroLabel, heroBig, heroUnit, heroLeft, heroRight, tiles, footer }) {
  return wrapSlide(`
    <circle cx="${W - 70}" cy="110" r="280" fill="none" stroke="#FF5A1F" stroke-width="14"/>
    <circle cx="${W - 70}" cy="110" r="244" fill="none" stroke="#FF5A1F" stroke-width="4"/>

    <image href="data:image/png;base64,${LOGO_B64}" x="88" y="72" width="58" height="58"/>
    <text x="162" y="116" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">сфера</text>
    <line x1="332" y1="74" x2="332" y2="128" stroke="#D5DCE6" stroke-width="2"/>
    <text x="358" y="98" font-family="Manrope" font-size="18" font-weight="700" fill="#2A3040" letter-spacing="0.6">ПРОЕКТИРОВАНИЕ И РНС ПОД КЛЮЧ</text>
    <text x="358" y="124" font-family="Manrope" font-size="17" font-weight="500" fill="#646E82">${esc(footer)}</text>

    <rect x="88" y="196" width="520" height="44" rx="22" fill="#FFF0EA" stroke="#FFD2C0" stroke-width="1.5"/>
    <text x="348" y="224" text-anchor="middle" font-family="Manrope" font-size="15" font-weight="700" fill="#D8430E" letter-spacing="0.8">${esc(badge.toUpperCase())}</text>

    <text x="88" y="332" font-family="Manrope" font-size="66" font-weight="800" fill="#151822" letter-spacing="-1.8">${esc(title1)}</text>
    <text x="88" y="414" font-family="Manrope" font-size="66" font-weight="800" fill="#FF5A1F" letter-spacing="-1.8">${esc(title2)}</text>
    ${wrapTextLines(subtitle, 62).map((ln, i) =>
      `<text x="88" y="${476 + i * 34}" font-family="Manrope" font-size="24" font-weight="500" fill="#4B5568">${esc(ln)}</text>`
    ).join('')}

    <rect x="1310" y="196" width="522" height="338" rx="28" fill="#141824" filter="url(#sh)"/>
    <text x="1352" y="250" font-family="Manrope" font-size="16" font-weight="700" fill="#9AA3B5" letter-spacing="1">${esc(heroLabel.toUpperCase())}</text>
    <text x="1352" y="366" font-family="Manrope" font-size="86" font-weight="800" fill="#FFFFFF" letter-spacing="-2.5">${esc(heroBig)}</text>
    <text x="1352" y="408" font-family="Manrope" font-size="21" font-weight="600" fill="#FF6B35">${esc(heroUnit)}</text>
    <line x1="1352" y1="436" x2="1790" y2="436" stroke="#2A3142" stroke-width="1.5"/>
    <circle cx="1358" cy="466" r="5" fill="#4ADE80"/>
    <text x="1374" y="472" font-family="Manrope" font-size="18" font-weight="700" fill="#4ADE80">${esc(heroLeft)}</text>
    <circle cx="1358" cy="498" r="5" fill="#FBBF24"/>
    <text x="1374" y="504" font-family="Manrope" font-size="18" font-weight="700" fill="#FBBF24">${esc(heroRight)}</text>

    ${tiles.map((k, i) => {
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
    <text x="88" y="${H - 32}" font-family="Manrope" font-size="18" font-weight="600" fill="#646E82">${esc(footer)}</text>
    <text x="${W - 88}" y="${H - 32}" text-anchor="end" font-family="Manrope" font-size="18" font-weight="700" fill="#151822">проектирование-под-ключ.рф</text>
  `);
}

function twoColSlide(num, total, section, heading, sub, leftTitle, leftColor, leftItems, rightTitle, rightColor, rightItems, footer) {
  const renderCol = (x, title, color, items) => `
    <rect x="${x}" y="236" width="860" height="726" rx="26" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
    <rect x="${x}" y="236" width="860" height="72" rx="26" fill="${color}"/>
    <rect x="${x}" y="282" width="860" height="26" fill="${color}"/>
    <text x="${x + 36}" y="282" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF" letter-spacing="0.4">${esc(title)}</text>
    ${items.map((it, idx) => {
      const y = 354 + idx * 116;
      const lines = wrapTextLines(it[1], 68);
      return `
        <circle cx="${x + 42}" cy="${y - 6}" r="7" fill="${color === '#141824' ? '#FF5A1F' : '#141824'}"/>
        <text x="${x + 64}" y="${y}" font-family="Manrope" font-size="21" font-weight="800" fill="#151822">${esc(it[0])}</text>
        ${lines.slice(0, 3).map((ln, li) =>
          `<text x="${x + 64}" y="${y + 28 + li * 24}" font-family="Manrope" font-size="17" font-weight="500" fill="#525D70">${esc(ln)}</text>`
        ).join('')}
      `;
    }).join('')}
  `;
  return wrapSlide(`
    ${chrome(num, total, section, footer)}
    <text x="72" y="156" font-family="Manrope" font-size="46" font-weight="800" fill="#151822" letter-spacing="-1">${esc(heading)}</text>
    <text x="72" y="198" font-family="Manrope" font-size="21" font-weight="500" fill="#5E687B">${esc(sub)}</text>
    ${renderCol(72, leftTitle, leftColor, leftItems)}
    ${renderCol(988, rightTitle, rightColor, rightItems)}
  `);
}

function tableSlide(num, total, section, heading, sub, cols, rows, note, footer) {
  const tableX = 72, tableW = 1776, rowH = Math.min(72, Math.floor(540 / Math.max(rows.length, 1)));
  return wrapSlide(`
    ${chrome(num, total, section, footer)}
    <text x="72" y="154" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">${esc(heading)}</text>
    <text x="72" y="194" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">${esc(sub)}</text>

    <rect x="${tableX}" y="226" width="${tableW}" height="${62 + rows.length * rowH + 14}" rx="24" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
    <rect x="${tableX}" y="226" width="${tableW}" height="62" rx="24" fill="#141824"/>
    <rect x="${tableX}" y="264" width="${tableW}" height="24" fill="#141824"/>

    ${cols.map(c => `<text x="${tableX + c.x}" y="264" ${c.align === 'right' ? 'text-anchor="end"' : ''} font-family="Manrope" font-size="16" font-weight="700" fill="#D2D9E6">${esc(c.label.toUpperCase())}</text>`).join('')}

    ${rows.map((r, ri) => {
      const y = 288 + ri * rowH;
      const bg = ri % 2 === 1 ? '#F7F8FB' : '#FFFFFF';
      return `
        <rect x="${tableX + 2}" y="${y}" width="${tableW - 4}" height="${rowH}" fill="${bg}"/>
        <line x1="${tableX + 24}" y1="${y + rowH}" x2="${tableX + tableW - 24}" y2="${y + rowH}" stroke="#EDF0F5" stroke-width="1"/>
        ${cols.map((c, ci) => `<text x="${tableX + c.x}" y="${y + Math.round(rowH * 0.62)}" ${c.align === 'right' ? 'text-anchor="end"' : ''} font-family="Manrope" font-size="${c.size || 18}" font-weight="${ci === 0 ? 700 : (c.bold ? 800 : 500)}" fill="${c.color || '#151822'}">${esc(r[ci] ?? '')}</text>`).join('')}
      `;
    }).join('')}

    ${note ? `
      <rect x="72" y="902" width="1776" height="72" rx="18" fill="#FFF4EE" stroke="#FFD2C0" stroke-width="1.5"/>
      <text x="104" y="945" font-family="Manrope" font-size="19" font-weight="700" fill="#B8380B">${esc(note)}</text>
    ` : ''}
  `);
}

function barsSlide(num, total, section, heading, sub, bars, calloutTitle, calloutItems, footer) {
  return wrapSlide(`
    ${chrome(num, total, section, footer)}
    <text x="72" y="156" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">${esc(heading)}</text>
    <text x="72" y="196" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">${esc(sub)}</text>

    <rect x="72" y="236" width="1100" height="726" rx="26" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
    ${bars.map((b, i) => {
      const y = 286 + i * 112;
      const w = Math.max(24, Math.round(b.pct * 8.6));
      return `
        <text x="112" y="${y}" font-family="Manrope" font-size="20" font-weight="700" fill="#151822">${esc(b.label)}</text>
        <text x="1130" y="${y}" text-anchor="end" font-family="Manrope" font-size="20" font-weight="800" fill="${b.color || '#FF5A1F'}">${esc(b.val)}</text>
        <rect x="112" y="${y + 16}" width="1018" height="26" rx="13" fill="#EEF1F6"/>
        <rect x="112" y="${y + 16}" width="${w}" height="26" rx="13" fill="${b.color || '#FF5A1F'}"/>
        <text x="112" y="${y + 66}" font-family="Manrope" font-size="16" font-weight="500" fill="#646E82">${esc(b.note || '')}</text>
      `;
    }).join('')}

    <rect x="1208" y="236" width="640" height="726" rx="26" fill="#141824" filter="url(#sh)"/>
    <text x="1248" y="300" font-family="Manrope" font-size="24" font-weight="800" fill="#FFFFFF">${esc(calloutTitle)}</text>
    <line x1="1248" y1="326" x2="1808" y2="326" stroke="#2A3142" stroke-width="1.5"/>
    ${calloutItems.map((it, i) => {
      const y = 376 + i * 116;
      return `
        <text x="1248" y="${y}" font-family="Manrope" font-size="20" font-weight="800" fill="#FF6B35">${esc(it[0])}</text>
        ${wrapTextLines(it[1], 48).slice(0, 3).map((ln, li) =>
          `<text x="1248" y="${y + 28 + li * 24}" font-family="Manrope" font-size="17" font-weight="500" fill="#D2D9E6">${esc(ln)}</text>`
        ).join('')}
      `;
    }).join('')}
  `);
}

function kpiCardsSlide(num, total, section, heading, sub, cards, stepsTitle, steps, footer) {
  return wrapSlide(`
    ${chrome(num, total, section, footer)}
    <text x="72" y="154" font-family="Manrope" font-size="44" font-weight="800" fill="#151822" letter-spacing="-1">${esc(heading)}</text>
    <text x="72" y="194" font-family="Manrope" font-size="20" font-weight="500" fill="#5E687B">${esc(sub)}</text>

    ${cards.map((c, i) => {
      const x = 72 + i * 452;
      return `
        <rect x="${x}" y="232" width="424" height="252" rx="24" fill="${i === 0 ? '#141824' : '#FFFFFF'}" stroke="${i === 0 ? '#141824' : '#E5E9F0'}" stroke-width="1.5" filter="url(#sh)"/>
        <text x="${x + 30}" y="280" font-family="Manrope" font-size="15" font-weight="700" fill="${i === 0 ? '#9AA3B5' : '#646E82'}" letter-spacing="0.8">${esc(c[0].toUpperCase())}</text>
        <text x="${x + 30}" y="356" font-family="Manrope" font-size="52" font-weight="800" fill="${i === 0 ? '#FFFFFF' : '#FF5A1F'}">${esc(c[1])}</text>
        <text x="${x + 30}" y="400" font-family="Manrope" font-size="19" font-weight="700" fill="${i === 0 ? '#4ADE80' : '#151822'}">${esc(c[2])}</text>
        ${wrapTextLines(c[3], 34).slice(0, 2).map((ln, li) =>
          `<text x="${x + 30}" y="${432 + li * 24}" font-family="Manrope" font-size="16" font-weight="500" fill="${i === 0 ? '#C7CFDF' : '#646E82'}">${esc(ln)}</text>`
        ).join('')}
      `;
    }).join('')}

    <rect x="72" y="520" width="1776" height="446" rx="26" fill="#FFFFFF" stroke="#E5E9F0" stroke-width="1.5" filter="url(#sh)"/>
    <text x="112" y="576" font-family="Manrope" font-size="24" font-weight="800" fill="#151822">${esc(stepsTitle)}</text>
    <line x1="112" y1="598" x2="1808" y2="598" stroke="#EDF0F5" stroke-width="1.5"/>
    ${steps.map((s, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 112 + col * 860;
      const y = 650 + row * 102;
      return `
        <rect x="${x}" y="${y - 26}" width="40" height="40" rx="12" fill="#FFF0EA"/>
        <text x="${x + 20}" y="${y + 1}" text-anchor="middle" font-family="Manrope" font-size="19" font-weight="800" fill="#FF5A1F">${i + 1}</text>
        <text x="${x + 56}" y="${y - 4}" font-family="Manrope" font-size="20" font-weight="800" fill="#151822">${esc(s[0])}</text>
        ${wrapTextLines(s[1], 66).slice(0, 2).map((ln, li) =>
          `<text x="${x + 56}" y="${y + 24 + li * 23}" font-family="Manrope" font-size="16" font-weight="500" fill="#525D70">${esc(ln)}</text>`
        ).join('')}
      `;
    }).join('')}
  `);
}

function articleMockupSlide({ num, total, platform, section, slideHeading, authorName, authorSub, badge, articleTitle, lead, visualType, visualPhotoB64, visualRows, bodyText, linkText, outroText, tags, whyTitle, whyItems, footer }) {
  const isVc = platform === 'vc';
  const titleLines = wrapTextLines(articleTitle, 52).slice(0, 2);
  const leadLines = wrapTextLines(lead, 86).slice(0, 3);
  const bodyLines = wrapTextLines(bodyText, 86).slice(0, 3);
  const outroLines = wrapTextLines(outroText, 84).slice(0, 2);

  let visualSvg = '';
  if (visualType === 'photo' && visualPhotoB64) {
    visualSvg = `
      <clipPath id="ph${num}_${platform}"><rect x="112" y="454" width="1100" height="226" rx="16"/></clipPath>
      <image href="data:image/jpeg;base64,${visualPhotoB64}" x="112" y="454" width="1100" height="226" preserveAspectRatio="xMidYMid slice" clip-path="url(#ph${num}_${platform})"/>
      <rect x="128" y="632" width="820" height="34" rx="10" fill="#141824" fill-opacity="0.86"/>
      <text x="144" y="655" font-family="Manrope" font-size="14" font-weight="700" fill="#FFFFFF">${esc(visualRows[0] || '')}</text>
    `;
  } else {
    visualSvg = `
      <rect x="112" y="454" width="1100" height="226" rx="16" fill="#F7F8FB" stroke="#E2E8F0" stroke-width="1.5"/>
      <rect x="112" y="454" width="1100" height="44" rx="16" fill="#141824"/>
      <rect x="112" y="480" width="1100" height="18" fill="#141824"/>
      <text x="136" y="482" font-family="Manrope" font-size="14" font-weight="700" fill="#D2D9E6">${esc((visualRows[0] || [])[0] || '')}</text>
      <text x="640" y="482" font-family="Manrope" font-size="14" font-weight="700" fill="#D2D9E6">${esc((visualRows[0] || [])[1] || '')}</text>
      <text x="1186" y="482" text-anchor="end" font-family="Manrope" font-size="14" font-weight="700" fill="#FF6B35">${esc((visualRows[0] || [])[2] || '')}</text>
      ${visualRows.slice(1, 4).map((r, ri) => {
        const ry = 510 + ri * 54;
        return `
          <line x1="132" y1="${ry + 40}" x2="1192" y2="${ry + 40}" stroke="#E5E9F0" stroke-width="1"/>
          <text x="136" y="${ry + 24}" font-family="Manrope" font-size="16" font-weight="700" fill="#151822">${esc(r[0])}</text>
          <text x="640" y="${ry + 24}" font-family="Manrope" font-size="16" font-weight="600" fill="#475569">${esc(r[1])}</text>
          <text x="1186" y="${ry + 24}" text-anchor="end" font-family="Manrope" font-size="17" font-weight="800" fill="${ri === 2 ? '#FF5A1F' : '#151822'}">${esc(r[2])}</text>
        `;
      }).join('')}
    `;
  }

  return wrapSlide(`
    ${chrome(num, total, section, footer)}
    <text x="72" y="152" font-family="Manrope" font-size="40" font-weight="800" fill="#151822" letter-spacing="-0.8">${esc(slideHeading)}</text>

    <!-- Left: Realistic Article Mockup Frame -->
    <rect x="72" y="182" width="1180" height="790" rx="26" fill="#FFFFFF" stroke="#DCE3EE" stroke-width="1.5" filter="url(#sh)"/>

    <!-- Platform bar inside mockup -->
    <rect x="72" y="182" width="1180" height="72" rx="26" fill="${isVc ? '#F8FAFC' : '#FAFAFC'}"/>
    <rect x="72" y="228" width="1180" height="26" fill="${isVc ? '#F8FAFC' : '#FAFAFC'}"/>
    <line x1="72" y1="254" x2="1252" y2="254" stroke="#E5E9F0" stroke-width="1.5"/>

    ${isVc
      ? `<circle cx="122" cy="218" r="20" fill="#141824"/><text x="122" y="225" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="800" fill="#FFFFFF">ГИ</text>`
      : `<image href="data:image/png;base64,${LOGO_B64}" x="102" y="198" width="40" height="40"/>`
    }
    <text x="156" y="214" font-family="Manrope" font-size="17" font-weight="800" fill="#151822">${esc(authorName)}</text>
    <text x="156" y="236" font-family="Manrope" font-size="14" font-weight="500" fill="#646E82">${esc(authorSub)}</text>
    <rect x="1010" y="200" width="210" height="36" rx="18" fill="${isVc ? '#EEF2FF' : '#FFF0EA'}"/>
    <text x="1115" y="224" text-anchor="middle" font-family="Manrope" font-size="13" font-weight="800" fill="${isVc ? '#2563EB' : '#D8430E'}">${esc(badge)}</text>

    <!-- Article Title -->
    ${titleLines.map((ln, i) =>
      `<text x="112" y="${302 + i * 38}" font-family="Manrope" font-size="30" font-weight="800" fill="#151822" letter-spacing="-0.6">${esc(ln)}</text>`
    ).join('')}

    <!-- Lead -->
    ${leadLines.map((ln, i) =>
      `<text x="112" y="${384 + i * 24}" font-family="Manrope" font-size="16.5" font-weight="500" fill="#334155">${esc(ln)}</text>`
    ).join('')}

    <!-- Visual inside article (photo or table) -->
    ${visualSvg}

    <!-- Body + native link -->
    ${bodyLines.map((ln, i) =>
      `<text x="112" y="${716 + i * 24}" font-family="Manrope" font-size="16" font-weight="500" fill="#334155">${esc(ln)}</text>`
    ).join('')}
    <text x="112" y="792" font-family="Manrope" font-size="15.5" font-weight="700" fill="#2563EB" text-decoration="underline">${esc(linkText)}</text>

    <!-- Outro / Engagement box -->
    <rect x="112" y="814" width="1100" height="76" rx="14" fill="#FFF7F4" stroke="#FFD2C0" stroke-width="1"/>
    ${outroLines.map((ln, i) =>
      `<text x="134" y="${845 + i * 24}" font-family="Manrope" font-size="15.5" font-weight="700" fill="#151822">${esc(ln)}</text>`
    ).join('')}

    <!-- Tags footer -->
    <text x="112" y="936" font-family="Manrope" font-size="14" font-weight="700" fill="#64748B">${esc(tags)}</text>

    <!-- Right: Breakdown card -->
    <rect x="1284" y="182" width="564" height="790" rx="26" fill="#141824" filter="url(#sh)"/>
    <text x="1322" y="242" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">${esc(whyTitle)}</text>
    <line x1="1322" y1="266" x2="1810" y2="266" stroke="#2A3142" stroke-width="1.5"/>
    ${whyItems.map((it, idx) => {
      const y = 318 + idx * 156;
      return `
        <rect x="1322" y="${y - 24}" width="34" height="34" rx="10" fill="#252B3B"/>
        <text x="1339" y="${y - 1}" text-anchor="middle" font-family="Manrope" font-size="16" font-weight="800" fill="#FF6B35">${idx + 1}</text>
        <text x="1370" y="${y - 2}" font-family="Manrope" font-size="19" font-weight="800" fill="#FFFFFF">${esc(it[0])}</text>
        ${wrapTextLines(it[1], 44).slice(0, 4).map((ln, li) =>
          `<text x="1322" y="${y + 30 + li * 24}" font-family="Manrope" font-size="16" font-weight="500" fill="#CBD5E1">${esc(ln)}</text>`
        ).join('')}
      `;
    }).join('')}
  `);
}

async function renderDeck(name, outPdf, slides) {
  fs.mkdirSync(path.dirname(outPdf), { recursive: true });
  const prevDir = path.join(PREVIEW_ROOT, name);
  fs.mkdirSync(prevDir, { recursive: true });

  const doc = new PDFDocument({ size: [W, H], margin: 0, autoFirstPage: false });
  const stream = fs.createWriteStream(outPdf);
  doc.pipe(stream);

  for (let i = 0; i < slides.length; i++) {
    const resvg = new Resvg(slides[i], {
      font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
      fitTo: { mode: 'width', value: W },
    });
    const pngBuf = resvg.render().asPng();
    const jpgBuf = await sharp(pngBuf).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
    fs.writeFileSync(path.join(prevDir, `slide-${i + 1}.jpg`), jpgBuf);
    doc.addPage({ size: [W, H], margin: 0 });
    doc.image(jpgBuf, 0, 0, { width: W, height: H });
  }
  doc.end();
  await new Promise(resolve => stream.on('finish', resolve));
  const kb = Math.round(fs.statSync(outPdf).size / 1024);
  console.log(`PDF READY: ${outPdf} (${slides.length} slides, ${kb} KB)`);
}

// ============================================================================
// DECK 1: ЯНДЕКС.ДИРЕКТ — АНАЛИЗ РК И ПЛАН УСИЛЕНИЯ
// ============================================================================
const directFooter = 'Анализ рекламных кампаний Яндекс.Директа «Сфера» · 21.11–20.12.2026';
const directSlides = [
  coverSlide({
    badge: 'Аудит Яндекс.Директа · Живые данные API и Метрики',
    title1: 'АНАЛИЗ РЕКЛАМНЫХ',
    title2: 'КАМПАНИЙ «СФЕРА»',
    subtitle: 'Срез за 30 дней (21.11–20.12.2026) с НДС 22 %: что уже даёт целевые обращения и как усилить отдачу на новом витке.',
    heroLabel: 'Коммерческий CPL (Поиск)',
    heroBig: '6 086 ₽',
    heroUnit: 'с НДС · 7 коммерческих лидов за 30 дней',
    heroLeft: 'Клики: +27,7 % к прошлому мес.',
    heroRight: '100 % лидов — спецразмещение',
    tiles: [
      ['45 380 ₽', 'расход за 30 дней (с НДС)', '4 активные поисковые РК, 2 654 показа и 106 кликов'],
      ['7 лидов', '4 формы + 3 звонка', 'Плюс 1 целевой переход в канал MAX по Метрике'],
      ['8,05 %', 'CR в спецразмещении', '100 % обращений пришли из верхнего блока Поиска'],
      ['+6 РК', 'новых черновиков готово', 'Включая Калькулятор (717533514) и MAX (717841446)'],
    ],
    footer: directFooter,
  }),
  tableSlide(
    2, 6, 'Сводка по активным кампаниям',
    'Результаты действующих кампаний за 30 дней (с НДС 22 %)',
    'Сверка данных API Директа, Яндекс.Метрики (110089691) и журнала заявок сайта',
    [
      { label: 'Кампания', x: 32, size: 17 },
      { label: 'Показы', x: 760, align: 'right' },
      { label: 'Клики', x: 910, align: 'right' },
      { label: 'CTR', x: 1050, align: 'right' },
      { label: 'Расход с НДС', x: 1260, align: 'right', bold: true },
      { label: 'Лиды (Метрика)', x: 1470, align: 'right', bold: true, color: '#FF5A1F' },
      { label: 'CPL с НДС', x: 1730, align: 'right', bold: true },
    ],
    [
      ['712821190 · [поиск] NS_Проектирование / МО', '1 564', '66', '4,22 %', '33 921 ₽', '5 (3 формы + 2 зв.)', '6 784 ₽'],
      ['712821579 · [поиск] NS_Разрешение / МО', '374', '18', '4,81 %', '8 680 ₽', '2 (1 форма + 1 зв.)', '4 340 ₽'],
      ['713339911 · [поиск] На статьи', '682', '22', '3,23 %', '2 780 ₽', '1 переход в MAX', '—'],
      ['714293774 · [поиск] NS_Разрешение (по типу)', '34', '0', '0,00 %', '0 ₽', '0 (дубль гео)', '—'],
      ['Итого по активному Поиску (4 РК)', '2 654', '106', '3,99 %', '45 380 ₽', '7 лидов + 1 MAX', '6 483 ₽'],
    ],
    'Ключевое наблюдение: две коммерческие РК (Проектирование и РНС) дают стабильный CPL 6 086 ₽ с НДС при высоком чеке проектирования.',
    directFooter
  ),
  twoColSlide(
    3, 6, 'Сильные стороны и точки роста',
    'Что уже работает стабильно и где лежат резервы роста',
    'Аккуратная донастройка действующего трафика и перевод части бюджета в новые сегментированные кампании',
    'Что уже даёт результат (сохраняем)', '#141824',
    [
      ['100 % лидов — из верхнего блока Поиска', 'Спецразмещение даёт 8,05 % конверсии; стратегия удержания верхних позиций полностью оправдана.'],
      ['100 % обращений — в рабочие будни 08:00–19:59', 'Расписание в коммерческих РК совпадает с графиком реальных обращений и приёма звонков.'],
      ['Разные сценарии на ПК и смартфонах', 'Все 4 заявки с форм пришли с ПК, а все 3 целевых звонка — со смартфонов: работают оба канала.'],
      ['Автотаргетинг под контролем', 'В действующих РК оставлена только точная категория (EXACT), что защищает от лишних показов.'],
      ['Рост поисковых кликов +27,7 %', 'Спрос по коммерческим запросам МО растёт (106 кликов против 83 месяцем ранее).'],
    ],
    'Точки усиления (потенциал экономии ~18 %)', '#FF5A1F',
    [
      ['Расширение минус-слов (+6 811 ₽ резерва)', 'Уточнение списка минус-слов отсечёт смежные, внерегиональные и ведомственные запросы (~15 % бюджета).'],
      ['Отделение запросов «типовой проект»', 'Выделение или минусация готовых типовых проектов высвободит ещё ~1 918 ₽/мес под целевые запросы.'],
      ['Уточнение графика в РК «На статьи»', 'Перевод РК 713339911 на будни 08:00–20:00 уберёт неконверсионные показы в выходные и поздний вечер.'],
      ['Исключение поисковых партнёров', 'Отключение партнёрских площадок (uslugi, images, partprice) сэкономит ~758 ₽/мес без потери лидов.'],
      ['Синхронизация сквозной аналитики', 'Привязка числового ID РК к журналу заявок и подключение CRM-целей сделают отчёты по окупаемости точнее.'],
    ],
    directFooter
  ),
  barsSlide(
    4, 6, 'Структура расхода и резервы бюджета',
    'Как распределяется бюджет Поиска и что перераспределяем',
    'Оценка резервов без двойного счёта по выгрузке поисковых запросов за 30 дней',
    [
      { label: 'Целевые коммерческие запросы (Проектирование и РНС)', val: '35 892 ₽ (79,1 %)', pct: 79, color: '#141824', note: 'Ядро аккаунта: 7 коммерческих обращений и высокий потенциал масштабирования' },
      { label: 'Смежные, внерегиональные и ведомственные запросы', val: '6 811 ₽ (15,0 %)', pct: 28, color: '#FF5A1F', note: '25 кликов без конверсий — закрываются одним пакетом минус-слов' },
      { label: 'Запросы готовых «типовых проектов»', val: '1 918 ₽ (4,2 %)', pct: 14, color: '#F59E0B', note: '4 клика — целесообразно отделить от индивидуального коммерческого проектирования' },
      { label: 'Поисковые партнёры (чистый остаток)', val: '526 ₽ (1,2 %)', pct: 8, color: '#64748B', note: 'm.uslugi.yandex.ru, m.images.yandex.ru, partprice.ru — 0 конверсий' },
      { label: 'Выходные и вечер в РК «На статьи»', val: '312 ₽ (0,7 %)', pct: 6, color: '#94A3B8', note: 'Приводим к единому графику Пн–Пт 08:00–20:00 МСК' },
    ],
    'Что даст донастройка',
    [
      ['Снижение CPL на 15–20 %', 'Перераспределение ~9 000 ₽/мес с нецелевых кликов в горячие коммерческие группы без роста бюджета.'],
      ['Точная аналитика по РК', 'Сопоставление числовых ID кампаний в /admin/analytics/ и включение авторазметки Метрики.'],
      ['Рост охвата горячего спроса', 'Запуск готовых черновиков по калькулятору, типам объектов и согласованиям (ВРИ, ГПЗУ, ЗОС).'],
      ['Отдельный контур на MAX', 'Новая поисковая РК 717841446 приведёт целевую аудиторию застройщиков в канал «Сферы».'],
    ],
    directFooter
  ),
  tableSlide(
    5, 6, 'Готовые черновики в кабинете',
    'Пакет новых кампаний-черновиков (DRAFT / OFF) и чек-лист перед стартом',
    'Все кампании собраны по единому стандарту: 10 корректировок, Пн–Пт 08–20, 8/8 быстрых ссылок, очищенный автотаргетинг',
    [
      { label: 'ID РК', x: 32, bold: true },
      { label: 'Название черновика', x: 185 },
      { label: 'Фокус и посадочная', x: 960 },
      { label: 'Предпусковая заметка', x: 1370, color: '#D8430E', bold: true },
    ],
    [
      ['717533514', '[ПОИСК] Калькулятор и цены проектирования · МО', 'Калькулятор, 59 ключей, 7/7×3/3', 'Включить Метрика-тег + дневной лимит'],
      ['717313394', '[ПОИСК] Проектирование по типам · Москва и МО', 'Склад, магазин, ангар, цех, СТО', 'Добавить свежие минус-слова из аудита'],
      ['717313399', '[ПОИСК] Получение РНС под ключ · Москва и МО', 'Коммерческое РНС и ввод ОКС', 'Волна 1: плавный перенос с 712821579'],
      ['717313406', '[ПОИСК] Согласования, ГПЗУ, ВРИ и Калькулятор', 'ГПЗУ, ВРИ, СЗЗ, АГО, экспертиза', 'Кросс-минусовать с 717533514'],
      ['717313409', '[ПОИСК] Проектирование и РНС · Тверь и область', 'Локальный спрос Твери и ТО', 'Выключить расширенный геотаргетинг'],
      ['717841446', '[ПОИСК] Приглашение в канал MAX · МО (НОВЫЙ)', 'Канал MAX, 36 ключей, 7/7×3/3', 'Готов к тестовому старту (150 ₽/клик)'],
    ],
    'Рекомендуемый режим: плавный двухнедельный переход в две волны без резкого отключения работающих кампаний 712821190 и 712821579.',
    directFooter
  ),
  kpiCardsSlide(
    6, 6, 'План внедрения на 14 дней',
    'Дорожная карта усиления Директа и целевые ориентиры',
    'Спокойный управляемый переход с еженедельным контролем поисковых запросов и заявок',
    [
      ['Целевой CPL (Поиск)', '4 800–5 500 ₽', 'с НДС на горизонте 30–45 дней', 'За счёт чистки ~18 % нецелевых кликов и новых горячих групп'],
      ['Лиды в месяц', '10–14 шт.', 'формы + целевые звонки', 'При сохранении текущего бюджета 45–55 тыс. ₽/мес'],
      ['Подписчики MAX', '25–40 / мес', 'из новой РК 717841446', 'Прогрев собственников, которые ещё сравнивают подрядчиков'],
      ['Контроль каждую нед.', '1 раз / нед.', 'автоотчёт + чистка фраз', 'Скрипт weekly-report.py + ручная дочистка запросов'],
    ],
    'Пошаговый план на ближайшие 2 недели',
    [
      ['День 1–2 · Чистка действующих РК', 'Залить обновлённый список минус-слов, отключить поисковых партнёров и выровнять график в РК 713339911.'],
      ['День 3–4 · Финальная донастройка черновиков', 'Проверить Метрика-тег и дневной лимит в 717533514, кросс-минусацию с 717313406 и гео в 717313409.'],
      ['Неделя 1 · Волна 1 запуска', 'Запустить Калькулятор (717533514) и Приглашение в MAX (717841446) в тестовом бюджете под контролем ставок.'],
      ['Неделя 2 · Волна 2 и сквозная сверка', 'Подключить сегментированные РК по типам/РНС, сверить заявки в /admin/zayavki/ и зафиксировать новый CPL.'],
    ],
    directFooter
  ),
];

// ============================================================================
// DECK 2: ЯНДЕКС ДЗЕН — АУДИТ И ПЛАН РОСТА ОХВАТОВ
// ============================================================================
const dzenFooter = 'Аудит и план развития Дзен-канала «Сфера» (dzen.ru/sfera_eng) · Декабрь 2026';
const dzenSlides = [
  coverSlide({
    badge: 'Аудит канала Дзен · 47 статей + семантика Вордстата',
    title1: 'ПЛАН РОСТА КАНАЛА',
    title2: '«СФЕРА» В ДЗЕНЕ',
    subtitle: 'Как превратить уже накопленную экспертную базу из 47 статей в стабильный источник показов, дочитываний и переходов на сайт.',
    heroLabel: 'Готовая база канала',
    heroBig: '47 статей',
    heroUnit: 'средний объём 4 257 зн. · 46/47 уник. > 98 %',
    heroLeft: 'Темп: 3 публ./нед (пн/ср/пт)',
    heroRight: '0 ошибок по check-kontent',
    tiles: [
      ['46 / 47', 'уникальность > 98 %', 'Совпадений с сайтом < 2 % — почти весь корпус оригинален'],
      ['224 фразы', 'семантика из Вордстата', 'Спрос по ВРИ, ГПЗУ, РНС, ЗОС и экспертизе в МО'],
      ['12 тем', 'план на 4 недели вперёд', 'Включая новые правила МО 2026–2027 и кейсы Дмитрова'],
      ['50–100', 'целевой прирост ядра', 'Первая волна живых подписчиков из TG, MAX и сайта'],
    ],
    footer: dzenFooter,
  }),
  twoColSlide(
    2, 9, 'Диагностика текущего состояния',
    'Что уже хорошо работает в канале и что поможет ускорить показы',
    'Анализ всех 47 материалов (content/dzen/), Метрики 110089691 и проверки уникальности',
    'Сильная база канала (сохраняем)', '#141824',
    [
      ['Оптимальный объём материалов', 'В среднем 4 257 знаков (3 256–5 501 зн.) — комфортный формат для длинного дочитывания в Дзене.'],
      ['Высокая уникальность (46 из 47 > 98 %)', 'Только 1 материал (37-uchastok-v-dvuh-zonah) стоит точечно освежить, чтобы совпадений было < 2 %.'],
      ['Спокойный инженерный голос и визуал', 'Аккуратные аватар и обложка канала, ровный ритм пн/ср/пт, 0 ошибок по технической проверке.'],
      ['Связка с сайтом уже заложена', 'Ссылка на Дзен есть в шапке, на главной странице и в микроразметке организации (sameAs).'],
      ['Свежие кейсы и посадочные декабря', 'На сайте уже вышли ЗОС, автомойки, БВЗ и кейсы Дмитрова — есть куда вести читателя.'],
    ],
    'Точки роста для алгоритма Дзена', '#FF5A1F',
    [
      ['Заголовки с цифрой и ситуацией', 'Сейчас цифры есть в 3 из 47 заголовков; добавление сумм, сроков и площадей повышает CTR в ленте.'],
      ['Визуалы внутри текста (2–3 на статью)', 'Добавление схем, таблиц и фото реальных объектов внутри статей заметно увеличивает время чтения.'],
      ['Нативная подача без шаблонного финала', 'Отказ от повторяющегося рекламного блока в конце (42/47 статей) улучшит восприятие алгоритмом.'],
      ['Узкие тематические теги вместо общих', 'Замена общих тегов («строительство», «бизнес») на точные («гпзу», «рнс», «ври», «склад мо»).'],
      ['Стартовый импульс живой аудитории', 'Перелив первых 50–100 читателей из MAX/TG (чистыми URL без лишних параметров) и топ-статей сайта.'],
    ],
    dzenFooter
  ),
  barsSlide(
    3, 9, 'Потенциал усиления контента',
    'Аудит 47 статей: текущее покрытие и ориентир после обновления',
    'Пять измеримых параметров, на которые опираются показы и глубина дочитывания в Дзене',
    [
      { label: 'Уникальность текстов > 98 % (совпадений < 2 %)', val: '46 из 47 (97,9 %)', pct: 98, color: '#16A34A', note: 'Отличная база — требуется точечная правка всего одной статьи № 37' },
      { label: 'Ссылки на законы и нормы (ГрК РФ, ПП РФ, СП)', val: '23 из 47 (48,9 %)', pct: 49, color: '#141824', note: 'Ориентир: 80 %+ — повышает доверие собственников и сохранения' },
      { label: 'Старт статьи с живого случая / практики', val: '10 из 47 (21,3 %)', pct: 21, color: '#F59E0B', note: 'Ориентир: 75 %+ — первые 2 абзаца удерживают читателя в ленте' },
      { label: 'Конкретные цифры в заголовке (₽, м², дни)', val: '3 из 47 (6,4 %)', pct: 10, color: '#FF5A1F', note: 'Ориентир: 70 %+ — главная точка роста CTR карточки в Дзене' },
      { label: 'Встроенные схемы, таблицы и фото внутри текста', val: '0 из 47 → цель 2–3/ст.', pct: 6, color: '#FF5A1F', note: 'Разбивка длинного текста визуалами удваивает дочитывания' },
    ],
    'Двухэтапная схема ссылок',
    [
      ['Этап 1 (недели 1–4): разгон охватов', 'Убираем шаблонный продающий финал. Постоянную ссылку на калькулятор держим в профиле и закрепе.'],
      ['Этап 2 (с 5-й недели): мягкие переходы', 'В 1 из 2 статей ставим 1 нативную ссылку в середине текста на калькулятор или справочную статью.'],
      ['Чистая разметка в анонсах', 'В постах TG и MAX даём чистый URL статьи Дзена (без технических хвостов), чтобы росли дочитывания.'],
      ['Перелинковка с топ-статей сайта', 'Добавляем аккуратную плашку «Разборы кейсов в Дзене» в 10–15 самых посещаемых статей /articles/.'],
    ],
    dzenFooter
  ),
  tableSlide(
    4, 9, 'Пересборка заголовков под ленту',
    'Примеры усиления заголовков: от справочного к цепляющему',
    'Сохраняем спокойный инженерный тон, но выносим на первый план цифру, срок и конкретную ситуацию собственника',
    [
      { label: 'Текущий стиль заголовка', x: 32, size: 17 },
      { label: 'Усиленный вариант для ленты Дзена', x: 760, size: 17, bold: true, color: '#141824' },
      { label: 'Триггер CTR', x: 1520, color: '#FF5A1F', bold: true },
    ],
    [
      ['Как получить ГПЗУ на участок в МО', '3 пункта в ГПЗУ, из-за которых стройку в МО ставят на паузу', 'Цифра + риск'],
      ['Экспертиза проектной документации', 'Порог 1 500 м²: как 50 лишних метров добавляют 2,7 млн ₽ к проекту', 'Сумма + контраст'],
      ['Изменение ВРИ земельного участка', 'Сколько стоит смена ВРИ в МО в 2026 году: формула и пример на 2 млн ₽', 'Деньги + расчёт'],
      ['Ввод коммерческого здания в эксплуатацию', 'Построили и ввели здание 436 м² в Дмитрове за 96 дней: разбор шагов', 'Кейс + срок'],
      ['Новые правила строительства в МО', 'Что меняется в стройке МО с 1 января 2027: льготы АГО и зона подтопления', 'Срочность + факт'],
    ],
    'В описании канала закрепляем навигатор по рубрикам и прямую ссылку на калькулятор проектирования (/kalkulyator-proektirovaniya/).',
    dzenFooter
  ),
  tableSlide(
    5, 9, 'Контент-план на 4 недели (12 публикаций)',
    'График публикаций Дзена на 23.12.2026 — 22.01.2027 (пн/ср/пт)',
    'Построен на запросах Вордстата (224 фразы), декабрьских изменениях правил МО и реальных объектах «Сферы»',
    [
      { label: 'Неделя', x: 32, bold: true, color: '#FF5A1F' },
      { label: 'Темы публикаций (3 в неделю)', x: 200, size: 17 },
      { label: 'Спрос / Инфоповод', x: 1210, size: 16 },
      { label: 'Целевая страница', x: 1510, size: 16, bold: true },
    ],
    [
      ['Нед. 1 (23–28 дек)', 'Пристройка и антресоль: ремонт vs реконструкция · Стройка в 2 очереди по одному РнС · Эксплуатация до РнВ', 'Уникально для Дзена', '/uslugi/rekonstrukciya-zdaniy/'],
      ['Нед. 2 (30 дек–4 янв)', 'Категория пожарной опасности склада (В1–В4) · Техплан и возврат РнВ: 5 причин · ЗОС в ГСН МО', '1 134 + 980/мес', '/uslugi/zos/'],
      ['Нед. 3 (6–11 янв)', 'Как разделить крупный участок на 2 корпуса · Модульное vs капитальное здание: 4 признака · ПД для арендатора', '2 140/мес', '/kalkulyator-proektirovaniya/'],
      ['Нед. 4 (13–22 янв)', 'Техобследование перед покупкой цеха · Снос старого здания на участке (ПОД) · Как продлить РнС в МО', '3 218 + 846/мес', '/uslugi/obsledovanie-zdaniy/'],
    ],
    'Правило уникальности: ни одна тема Дзена не дублирует посты MAX и статьи VC.ru. В каждой статье — своя схема, таблица и вопрос в конце.',
    dzenFooter
  ),
  kpiCardsSlide(
    6, 9, 'Ориентиры KPI на 30 и 60 дней',
    'Целевые метрики роста и план действий на первые 7 дней',
    'Оценка эффективности по принципу «сначала отдача»: учитываем живых читателей (исключая технических роботов 2 сек)',
    [
      ['Показы на статью', '300 → 1 500+', '30 дн. → 60 дн.', 'За счёт заголовков с цифрами, узких тегов и визуалов'],
      ['CTR в ленте', '3,5 → 5,5 %', 'целевой коридор', 'Рост кликабельности карточек с сильным первым экраном'],
      ['Дочитывания', '55 → 65 %+', 'время от 2,5 мин', 'Старт с кейса + разбивка текста таблицами и схемами'],
      ['Живые переходы', '20–40 → 80+/мес', 'на сайт и калькулятор', 'Чистый трафик без технических ботов + первые заявки'],
    ],
    'Чек-лист запуска на первые 7 дней',
    [
      ['Обновить шапку и закреп-навигатор', 'Добавить понятное описание для собственников коммерческих участков и ссылку на калькулятор.'],
      ['Освежить статью № 37 до уникальности > 98 %', 'Точечно переписать пересекающиеся абзацы, чтобы все 47 материалов были в зелёной зоне.'],
      ['Выпустить первые 3 уникальные статьи', 'Стартовать с тем реконструкции, поэтапной стройки и рисков работы до РнВ — 0 пересечений с MAX и VC.ru.'],
      ['Дать стартовый импульс из MAX, TG и сайта', 'Опубликовать анонсы с чистыми ссылками и добавить блок Дзена в 10–15 топ-статей сайта.'],
    ],
    dzenFooter
  ),
  articleMockupSlide({
    num: 7, total: 9, platform: 'dzen',
    section: 'Пример оформленной статьи · Дзен № 1',
    slideHeading: 'Пример статьи Дзен № 1: пристройка и антресоль (ремонт vs реконструкция)',
    authorName: 'Сфера · Проектирование и РНС',
    authorSub: 'dzen.ru/sfera_eng · 4 мин чтения · 100 % уникально (нет в MAX и VC)',
    badge: 'РЕКОНСТРУКЦИЯ МО',
    articleTitle: 'Пристройка или антресоль к магазину и складу: 4 признака, когда это реконструкция с РнС',
    lead: 'Арендатор просит пристроить тамбур на 160 м² или смонтировать внутри склада второй уровень (антресоль). Кажется, что это обычный ремонт — но при регистрации в Росреестре приходит приостановка.',
    visualType: 'table',
    visualRows: [
      ['ВИД РАБОТ В КОММЕРЧЕСКОМ ЗДАНИИ', 'СТАТУС ПО ГРК РФ', 'ЧТО ТРЕБУЕТСЯ В МО'],
      ['Перенос ненесущих перегородок', 'Перепланировка / ремонт', 'Проект перепланировки + техплан (без РнС)'],
      ['Пристройка тамбура / антресоли', 'Реконструкция (п. 14 ст. 1)', 'ГПЗУ + обследование + ПД + РнС + РнВ'],
      ['Пристройка без РнС при проверке', 'Самовольная реконструкция', 'Приостановка ЕГРН + штраф 0,5–1 млн ₽'],
    ],
    bodyText: 'Если меняются внешние габариты, высота, общая площадь или несущий каркас — это реконструкция. Перед началом работ проверяют запас % застройки в ГПЗУ и делают обследование конструкций.',
    linkText: '→ Как получить разрешение на реконструкцию в МО: проектирование-под-ключ.рф/uslugi/rekonstrukciya-zdaniy/',
    outroText: 'Приходилось сталкиваться с приостановкой в Росреестре из-за пристройки, тамбура или антресоли? Как в итоге оформляли изменения?',
    tags: '#реконструкциямо  #рнсмо  #коммерческаянедвижимость  #росреестр  #складмо',
    whyTitle: 'Почему эта статья даст охваты',
    whyItems: [
      ['100 % уникально для Дзена', 'Темы нет ни в MAX, ни на VC.ru, ни в старых статьях канала — отдельная ветка контента для собственников.'],
      ['Массовая боль владельцев зданий', 'Пристройки, тамбуры и антресоли делают почти на каждом втором складе и магазине — статья бьёт точно в цель.'],
      ['Своя инфографика + таблица', 'Разделение «ремонт vs реконструкция» легко сохраняется в закладки и пересылается партнёрам и подрядчикам.'],
      ['Живые комментарии', 'Вопрос про приостановку в Росреестре провоцирует реальные истории владельцев коммерческой недвижимости.'],
    ],
    footer: dzenFooter,
  }),
  articleMockupSlide({
    num: 8, total: 9, platform: 'dzen',
    section: 'Пример оформленной статьи · Дзен № 2',
    slideHeading: 'Пример статьи Дзен № 2: стройка в 2 очереди по одному РнС',
    authorName: 'Сфера · Проектирование и РНС',
    authorSub: 'dzen.ru/sfera_eng · 4 мин чтения · 100 % уникально (нет в MAX и VC)',
    badge: 'ДЕВЕЛОПМЕНТ И РНС',
    articleTitle: 'Стройка в 2 очереди по одному РнС: как сдать 1-ю половину склада, пока строится 2-я',
    lead: 'При строительстве базы или ТЦ на 2 000–3 000 м² можно законно разбить проект на 2 этапа и запустить аренду первой очереди на 6–8 месяцев раньше — но заложить это нужно до получения РнС.',
    visualType: 'table',
    visualRows: [
      ['УСЛОВИЕ ВЫДЕЛЕНИЯ 1-ГО ЭТАПА', 'ЧТО ДОЛЖНО БЫТЬ В ПРОЕКТЕ', 'РЕЗУЛЬТАТ ДЛЯ СОБСТВЕННИКА'],
      ['Автономные инженерные сети', 'Свой ввод света, воды/тепла на 1-й этап', 'Корпус работает без 2-й очереди'],
      ['Подъезд, парковка и пожарный проезд', 'Отдельный заезд и расчётные м/м', 'ГСН МО принимает 1-й этап без отказа'],
      ['Изолированная стройка 2-й очереди', 'Ограждение и свой въезд техники в ПОС', 'Аренда идёт на 6–8 мес. раньше'],
    ],
    bodyText: 'Если не выделить этапы в проектной документации заранее, ГСН МО не выдаст РнВ на первый корпус, пока полностью не завершён второй — и готовые площади будут простаивать без выручки.',
    linkText: '→ Как мы проектируем комплексы и получаем РнС в МО: проектирование-под-ключ.рф/uslugi/razreshenie-na-stroitelstvo/',
    outroText: 'Если строите базу или ТЦ больше 1 500 м² — запускаете всё одной очередью или делите на этапы, чтобы быстрее выйти на аренду?',
    tags: '#девелопментмо  #этапыстроительства  #рнсмо  #складмо  #коммерческаястройка',
    whyTitle: 'Почему эта тема — хит Дзена',
    whyItems: [
      ['Никакого дубля с MAX и VC.ru', 'Абсолютно отдельная девелоперская тема для инвесторов и собственников коммерческих баз и ТЦ.'],
      ['Деньги и окупаемость в центре', 'Читатель видит прямую финансовую выгоду: старт арендного потока на 6–8 месяцев раньше без кредитов.'],
      ['Собственная схема-таймлайн', 'Наглядное сравнение «1 общий блок vs 2 этапа» удерживает дочитывания выше 65 %.'],
      ['Высокий чек целевой аудитории', 'Привлекает именно крупных застройщиков с бюджетами от 2 000 м² и выше.'],
    ],
    footer: dzenFooter,
  }),
  articleMockupSlide({
    num: 9, total: 9, platform: 'dzen',
    section: 'Пример оформленной статьи · Дзен № 3',
    slideHeading: 'Пример статьи Дзен № 3: работа коммерческого здания до получения РнВ',
    authorName: 'Сфера · Проектирование и РНС',
    authorSub: 'dzen.ru/sfera_eng · 4 мин чтения · 100 % уникально (нет в MAX и VC)',
    badge: 'ВВОД В ЭКСПЛУАТАЦИЮ',
    articleTitle: 'Открыли магазин или склад до получения разрешения на ввод (РнВ): 4 последствия в МО',
    lead: 'Коробка построена, отделка готова, арендатор уже завозит стеллажи — а разрешение на ввод в эксплуатацию ещё не получено. Разбираем 4 реальных риска раннего открытия коммерческого объекта.',
    visualType: 'table',
    visualRows: [
      ['РИСК ЭКСПЛУАТАЦИИ БЕЗ РНВ', 'ОСНОВАНИЕ ПО ЗАКОНУ / ПРАКТИКЕ', 'ЧЕМ ОБОРАЧИВАЕТСЯ ДЛЯ БИЗНЕСА'],
      ['Штраф за работу без РнВ', 'ч. 5 ст. 9.5 КоАП РФ', 'Для юрлиц — от 500 000 до 1 000 000 ₽'],
      ['Долгосрочная аренда в Росреестре', 'Объект не стоит на кадастре', 'Нельзя зарегистрировать договор > 11 мес.'],
      ['Постоянные сети и страховка', 'Нет права собственности в ЕГРН', 'Временный тариф на свет · отказ в выплате'],
    ],
    bodyText: 'Гораздо дешевле собрать пакет на ввод (техплан, акты, благоустройство) параллельно с чистовой отделкой и получить РнВ за 2–3 недели до заезда арендатора, чем закрывать предписания ГСН.',
    linkText: '→ Пошаговый порядок ввода нежилого здания в МО: проектирование-под-ключ.рф/uslugi/vvod-v-ekspluataciyu/',
    outroText: 'Сталкивались с тем, что арендатор требует заехать до получения РнВ? Как страховали риски в договоре?',
    tags: '#рнвмо  #вводвэксплуатацию  #коап95  #арендасклада  #строительствомо',
    whyTitle: 'Сила практического разбора',
    whyItems: [
      ['100 % уникально для Дзена', 'Темы эксплуатации до РнВ нет ни в постах MAX, ни в планах VC.ru — чистый эксклюзив канала.'],
      ['Острый конфликт «арендатор vs закон»', 'Понятная дилемма каждого собственника, у которого на финише стройки горят сроки сдачи площадей.'],
      ['Конкретные статьи и риски', 'Не пугалка, а трезвая таблица по КоАП, Росреестру, тарифам на электричество и страхованию.'],
      ['Мягкий выход на услугу РнВ', 'Подводит читателя к проверке пакета документов на ввод ещё до окончания отделки.'],
    ],
    footer: dzenFooter,
  }),
];

// ============================================================================
// DECK 3: VC.RU — ПЛАН РАЗВИТИЯ ЭКСПЕРТНОГО БЛОГА
// ============================================================================
const vcFooter = 'План развития блога «Сферы» на VC.ru · Декабрь 2026';
const vcSlides = [
  coverSlide({
    badge: 'Стратегия VC.ru · Запуск личного блога с нуля',
    title1: 'ПЛАН ЗАПУСКА И РОСТА',
    title2: 'БЛОГА НА VC.RU',
    subtitle: 'Старт с нуля без лишнего груза: бережная подготовка 6 готовых черновиков до первой публикации + план на 10 новых статей.',
    heroLabel: 'Стартовый портфель тем',
    heroBig: '6 + 10 тем',
    heroUnit: '6 черновиков + 10 новых тем на 3–4 мес.',
    heroLeft: 'Старт с нуля: 0 старых публикаций',
    heroRight: '6/6 черновиков: уник. > 98 %, без UTM',
    tiles: [
      ['0 постов', 'чистый старт на VC.ru', 'Запускаем блог сразу в правильном формате без правки архива'],
      ['6 готовых', 'черновиков в базе', 'Уникальность > 98 %, UTM сняты — осталось вычитать финал'],
      ['12 375', 'спрос ядра VC / мес', '58 тем с болями застройщиков МО из Вордстата'],
      ['Реферер', 'точный учёт в админке', 'Отслеживание переходов с vc.ru без UTM-меток'],
    ],
    footer: vcFooter,
  }),
  twoColSlide(
    2, 9, 'Подготовка 6 стартовых черновиков',
    'Что уже готово в базе и какие 3 штриха внести до первой выкладки',
    'На VC.ru ещё ничего не опубликовано — проверяем 6 черновиков в content/vc/ до старта, чтобы выйти идеально',
    'Что уже сделано в черновиках', '#141824',
    [
      ['Уникальность 6/6 черновиков > 98 %', 'Совпадений с сайтом и Дзеном < 2 % — тексты отлично проиндексируются в Яндексе и внутри VC.ru.'],
      ['UTM-метки уже убраны (коммит 7d519ed)', 'Все 6 черновиков очищены от коммерческих меток и проходят проверку scripts/check-kontent.py vc.'],
      ['Черновик № 04 — готовый эталон для старта', '«Легализация против РНС»: 0 упоминаний бренда, 0 «мы», 1 спокойная справочная ссылка.'],
      ['Чистые иллюстрации без рекламы', 'В creatives.json нет логотипов, телефонов и продающих плашек — всё соответствует духу площадки.'],
      ['Живые темы с реальными цифрами', 'Аудитория VC.ru ценит честную экономику, ошибки на миллионы и конкретные нормы законов.'],
    ],
    'Что донастроить до первой публикации', '#FF5A1F',
    [
      ['Смягчить финалы в черновиках № 01, 02, 03, 05', 'Заменить упоминания компании и приглашения прислать кадастр на открытый вопрос к читателям.'],
      ['Перенести ссылку из финала в тело статьи', 'Справочная ссылка на /articles/... органичнее читается внутри разбора, а не в последнем абзаце.'],
      ['Выровнять голос от 1-го лица в № 06', 'Перевести 9 вхождений корпоративного «мы» в спокойный рассказ инженера-практика («я»).'],
      ['Мелкая правка в черновике № 02', 'Исправить техническую опечатку «asphalt» → «асфальт» до выкладки.'],
      ['Оформить личный профиль до 1-го поста', 'Живое фото и имя эксперта, описание профессии без названия компании и без прямой ссылки в шапке.'],
    ],
    vcFooter
  ),
  barsSlide(
    3, 9, 'Механика охватов и перетока',
    'Как блог на VC.ru приводит клиентов без прямой рекламы',
    'Воронка доверия на VC.ru строится на личной экспертизе, обсуждении в комментариях и поиске Яндекса',
    [
      { label: 'Честная экономика и кейсы с цифрами (ядро дочитываний)', val: 'Главный драйвер', pct: 95, color: '#141824', note: 'Статьи с таблицами смет, сроками и реальными номерами РНС/РнВ попадают в «Популярное»' },
      { label: 'Поисковый хвост Яндекса и Google на статьи VC.ru', val: 'Долгий эффект', pct: 80, color: '#FF5A1F', note: 'Высокий траст домена vc.ru выводит разборы в топ по запросам про ВРИ, СЗЗ и порог 1 500 м²' },
      { label: 'Диалог в комментариях (3–5 экспертных ответов/нед)', val: 'Личные запросы', pct: 65, color: '#16A34A', note: 'Собственники часто задают вопрос по своему участку прямо под статьёй или в личку' },
      { label: '1 нативная ссылка на справочник /articles/... (без UTM)', val: 'Мягкий переток', pct: 50, color: '#F59E0B', note: 'Читатель сам переходит на сайт «Сферы» за калькулятором и документами' },
    ],
    'Стандарты авторской колонки',
    [
      ['Лицо и тон', 'Колонка главного инженера проекта / техзаказчика от 1-го лица: без пафоса, продаж и штампов.'],
      ['Ритм и объём', '2–3 статьи в месяц: 2 практических разбора по 3 500–4 500 зн. + 1 большой кейс 5 500–6 500 зн.'],
      ['Финал для вовлечения', 'Вместо рекламного блока — открытый вопрос аудитории («Сталкивались с таким в МО?»).'],
      ['Учёт переходов без UTM', 'Добавляем в /admin/analytics/ строку по рефереру vc.ru — формы и чат уже сохраняют referrer.'],
    ],
    vcFooter
  ),
  tableSlide(
    4, 9, 'Контент-план на 3–4 месяца (часть 1)',
    'Статьи 1–5: горячие деньги, реальные кейсы Дмитрова и ошибки',
    'Темы отобраны по ядру Вордстата (58 запросов, 12 375/мес в МО) и реальным объектам «Сферы»',
    [
      { label: '№', x: 32, bold: true, color: '#FF5A1F' },
      { label: 'Рабочий заголовок статьи на VC.ru', x: 96, size: 17, bold: true },
      { label: 'Фактура и цифры', x: 1080, size: 16 },
      { label: 'Справочная ссылка', x: 1480, size: 15 },
    ],
    [
      ['01', 'Порог 1 500 м²: почему +50 м² стоят застройщику +2,73 млн ₽', '1,96 vs 4,69 млн ₽, ГрК ст. 49', '/articles/ekspertiza-proektnoy-dokumentacii/'],
      ['02', 'Два здания в Дмитрове: как прошли от РНС до ввода за 96 и 106 дней', '643,5 и 436,8 м², 11 дн. ввод', '/articles/vvod-v-ekspluataciyu-nezhilogo-zdaniya/'],
      ['03', 'Плата за смену ВРИ в МО: почему «дешёвый» участок обходится в +2 млн ₽', 'ПП МО № 1190/57, расчёт', '/articles/izmenenie-vri-zemelnogo-uchastka/'],
      ['04', '«Электричество по границе»: сколько реально стоит 100 кВт на коммерции', 'ПП РФ № 861, 6–10 тыс. ₽/кВт', '/articles/tehnicheskie-usloviya-na-seti/'],
      ['05', '«Проект в подарок от завода металлоконструкций»: где спрятаны +18 млн ₽', 'КМ vs ПП 87, 36→55 млн ₽', '/articles/proektirovanie-sklada-ot-zavoda/'],
    ],
    'Все 5 целевых справочных URL проверены на существование на сайте — ни одной битой ссылки.',
    vcFooter
  ),
  tableSlide(
    5, 9, 'Контент-план на 3–4 месяца (часть 2)',
    'Статьи 6–10: новые правила МО, сложные участки и съезды',
    'Закрываем вторую половину 3-месячного цикла: свежие нормы, реальные кейсы с3/с9/с10 и разбор 2027 года',
    [
      { label: '№', x: 32, bold: true, color: '#FF5A1F' },
      { label: 'Рабочий заголовок статьи на VC.ru', x: 96, size: 17, bold: true },
      { label: 'Фактура и цифры', x: 1080, size: 16 },
      { label: 'Справочная ссылка', x: 1480, size: 15 },
    ],
    [
      ['06', 'Зона подтопления в МО сокращена с 50 до 20 м: кому это развяжет руки', 'ПП РФ № 1607 от 28.11.2026', '/articles/analiz-zemelnogo-uchastka/'],
      ['07', 'Склад 711 м² на трёх смежных участках в Дмитрове: как получили РНС', 'Кейс c10, 3×500 м², РНС 09.26', '/articles/razreshenie-na-stroitelstvo/'],
      ['08', 'Съезд с региональной трассы: почему примыкание стоит 6–12 млн ₽', 'ФЗ-257, ТУ на примыкание', '/articles/tu-na-primykanie-k-doroge/'],
      ['09', 'Ангар 1 331 м² с постановлением о сносе: как ввели первый этап законно', 'Кейс c9, д. Кудрино, РнВ', '/articles/legalizaciya-samostroya/'],
      ['10', 'Правила стройки в МО на 2027 год: что уже действует, а что ещё в проектах', 'АГО, 191-ФЗ, проекты законов', '/articles/soglasovanie-ago-v-mo/'],
    ],
    'Резерв тем на 4-й месяц: СЗЗ и аэродромы МО, получение ЗОС в Главгосстройнадзоре и чек-лист проверки участка перед покупкой.',
    vcFooter
  ),
  kpiCardsSlide(
    6, 9, 'KPI на 90 дней и первые шаги',
    'Целевые ориентиры роста блога и план внедрения',
    'Замеряем реальный вклад VC.ru через реферер в /admin/analytics/ без коммерческих меток',
    [
      ['Просмотры статьи', '1 500 → 5 000+', '1-й мес. → 3-й мес.', 'За счёт цифр в заголовках и попадания в поиск Яндекса'],
      ['Закладки и комменты', '15–40 / статья', 'живой диалог с ЦА', 'Собственники сохраняют расчёты и спрашивают по участкам'],
      ['Переходы на сайт', '30 → 100+/мес', 'по рефереру vc.ru', 'Тёплый органический трафик в справочник и калькулятор'],
      ['Целевые обращения', '2–5 лидов / кв.', 'высокий чек и доверие', 'Обращения приходят уже прогретыми и без торга'],
    ],
    'Что делаем в первую очередь',
    [
      ['Подготовить профиль и вычитать 5 черновиков', 'Оформить личный профиль эксперта, убрать финальные упоминания бренда и выровнять голос «я» до старта.'],
      ['Добавить учёт реферера vc.ru в /admin/analytics/', 'Дописать строку по referrer в analytics.php, чтобы с первого дня видеть живой трафик без UTM.'],
      ['Открыть блог с эталона № 04 и порога 1 500 м²', 'Первыми выпустить «Легализация против РНС» (уже готов) и разбор порога 1 500 м² (+2,73 млн ₽).'],
      ['Поддерживать ритм 2–3 статьи + комментарии', 'Регулярные ответы в тематических ветках ускоряют набор первых подписчиков нового профиля.'],
    ],
    vcFooter
  ),
  articleMockupSlide({
    num: 7, total: 9, platform: 'vc',
    section: 'Пример оформленной статьи · VC.ru № 1',
    slideHeading: 'Пример статьи VC.ru № 1: авторский разбор порога 1 500 м²',
    authorName: 'Имя Эксперта · Главный инженер проекта',
    authorSub: 'Подсайт «Недвижимость» · Личная колонка (без лого и бренда)',
    badge: 'VC.RU · НЕДВИЖИМОСТЬ',
    articleTitle: 'Порог 1 500 м²: почему лишние 50 метров обходятся застройщику в +2,73 млн ₽',
    lead: 'Разбираю типичную ошибку, с которой я регулярно сталкиваюсь в Подмосковье. Предприниматель строит склад или магазин, просит «докинуть ещё 50 м² про запас» — и случайно перешагивает границу ст. 49 ГрК РФ.',
    visualType: 'table',
    visualRows: [
      ['СТАТЬЯ РАСХОДОВ (МО, 2026)', 'ДО 1 500 М² (1 480 М²)', 'СВЫШЕ 1 500 М² (1 530 М²)'],
      ['Проектная документация + РД', '1 520 000 ₽', '2 850 000 ₽ (+доп. разделы)'],
      ['Негосударственная экспертиза + СТУ', '0 ₽ (не требуется)', '1 240 000 ₽ + 4 мес. графика'],
      ['Итого бюджет до старта стройки', '1 960 000 ₽', '4 690 000 ₽ (разница +2,73 млн)'],
    ],
    bodyText: 'Подробный разбор всех критериев ст. 49 ГрК РФ и исключений, при которых экспертиза всё же нужна даже до 1 500 м², я держу в справочной памятке по экспертизе проектной документации.',
    linkText: 'Справочная ссылка в теле (без UTM): проектирование-под-ключ.рф/articles/ekspertiza-proektnoy-dokumentacii/',
    outroText: 'Интересно, как коллеги по рынку сейчас решают эту вилку: режете площадь до 1 490 м² или сразу делите на 2 корпуса?',
    tags: 'VC.ru · 0 упоминаний бренда · 0 UTM · 1 справочная ссылка в теле · голос от 1-го лица',
    whyTitle: 'Почему VC.ru полюбит этот пост',
    whyItems: [
      ['Чистый личный профиль', 'Живое имя инженера, без логотипа и слова «Сфера» — модерация видит редакционную экспертную колонку.'],
      ['Экономика в рублях', 'Аудитория предпринимателей на VC.ru сохраняет посты с конкретными таблицами смет и сроками.'],
      ['1 ссылка без UTM в теле', 'Справочная ссылка на /articles/... выглядит естественно и даёт тёплый органический переток (учёт по referrer).'],
      ['Дискуссия в комментариях', 'Открытый вопрос в конце запускает обсуждение, которое выводит статью в ленту «Популярное».'],
    ],
    footer: vcFooter,
  }),
  articleMockupSlide({
    num: 8, total: 9, platform: 'vc',
    section: 'Пример оформленной статьи · VC.ru № 2',
    slideHeading: 'Пример статьи VC.ru № 2: разбор двух реальных объектов в Дмитрове',
    authorName: 'Имя Эксперта · Главный инженер проекта',
    authorSub: 'Подсайт «Недвижимость» · Разбор практики (1-е лицо)',
    badge: 'VC.RU · РАЗБОР КЕЙСА',
    articleTitle: 'Два здания в Дмитрове: как прошли от РнС до ввода за 96 и 106 дней',
    lead: 'Осенью 2026 года я сопровождал два соседних коммерческих объекта в с. Семёновское (643,5 м² и 436,8 м²). Оба получили разрешение на ввод 1 декабря — ровно через 11 дней после техплана. Рассказываю, что сработало.',
    visualType: 'photo',
    visualPhotoB64: CASE_643_B64,
    visualRows: ['с. Семёновское, Дмитровский м.о. · 643,5 м² · отклонение обмеров −1,87 % (в допуске 5 %) · РнВ за 11 дней'],
    bodyText: 'Главный секрет быстрого ввода — не копить расхождения на стройке. По объекту 643,5 м² разница с проектом составила всего 1,87 %, поэтому РнС не пришлось пересогласовывать. Чек-лист документов на ввод собрал в отдельной шпаргалке.',
    linkText: 'Справочная ссылка в теле (без UTM): проектирование-под-ключ.рф/articles/vvod-v-ekspluataciyu-nezhilogo-zdaniya/',
    outroText: 'Какие пункты при вводе в Главгосстройнадзоре МО чаще всего тормозили ваши объекты в этом году?',
    tags: 'VC.ru · реальные цифры и фото · 0 продаж · 1 справочная ссылка · учёт в админке по рефереру',
    whyTitle: 'Механика доверия на VC.ru',
    whyItems: [
      ['Реальный фото-факт', 'Живое фото построенного здания в Подмосковье без логотипов и рекламных плашек сразу подтверждает практику.'],
      ['Инженерные детали', 'Цифра «−1,87 % при допуске 5 %» и «11 дней от техплана до РнВ» показывают глубокое знание процесса.'],
      ['Без навязчивых продаж', 'Нет телефона, нет «пришлите кадастр» — заинтересованные собственники сами переходят по ссылке или пишут в личку.'],
      ['Долгий SEO-хвост', 'Статья индексируется на трастовом домене vc.ru и месяцами приводит читателей из Яндекса и Google.'],
    ],
    footer: vcFooter,
  }),
  articleMockupSlide({
    num: 9, total: 9, platform: 'vc',
    section: 'Пример оформленной статьи · VC.ru № 3',
    slideHeading: 'Пример статьи VC.ru № 3: разбор «проекта в подарок от завода»',
    authorName: 'Имя Эксперта · Главный инженер проекта',
    authorSub: 'Подсайт «Опыт» / «Недвижимость» · Авторская колонка',
    badge: 'VC.RU · РАЗБОР ОШИБОК',
    articleTitle: '«Проект в подарок от завода металлоконструкций»: где спрятаны +18 млн ₽',
    lead: 'На первый взгляд предложение завода выглядит заманчиво: заказываете металлокаркас — получаете проект бесплатно. На практике я видел, как такая «экономия» в 1,5 млн ₽ оборачивалась переплатой в 16–20 млн ₽ на стройке.',
    visualType: 'table',
    visualRows: [
      ['ЧТО СРАВНИВАЕМ (СКЛАД ~1 400 М²)', '«БЕСПЛАТНЫЙ» КМ ОТ ЗАВОДА', 'ПОЛНЫЙ ПРОЕКТ (ПП РФ № 87)'],
      ['Состав документации для РнС', 'Только каркас (нет ГП, сетей, ПБ)', 'Полный комплект всех разделов'],
      ['Металлоёмкость и фундаменты', 'Запас стали +20–30 % (выгода завода)', 'Оптимизация под геологию участка'],
      ['Итого бюджет коробки + сетей', '52–58 млн ₽ (скрытая переплата)', '36–40 млн ₽ (прозрачный тендер)'],
    ],
    bodyText: 'Подробно разобрал, чем заводской раздел КМ отличается от проектной документации для РнС и как проверять смету до подписания контракта на поставку металла.',
    linkText: 'Справочная ссылка в теле (без UTM): проектирование-под-ключ.рф/articles/proektirovanie-sklada-ot-zavoda/',
    outroText: 'Кто строил ангар или склад в 2025–2026: брали типовой КМ у завода или заказывали независимый проект под тендер?',
    tags: 'VC.ru · высокий потенциал закладок · 0 рекламы · 1 нативная ссылка · живой спор в комментариях',
    whyTitle: 'Почему это хит для VC.ru',
    whyItems: [
      ['Разрушение мифа', 'Формат «где на самом деле спрятаны +18 млн ₽» — один из самых читаемых и комментируемых на VC.ru.'],
      ['Позиция на стороне заказчика', 'Автор не продаёт услуги, а защищает деньги предпринимателя — это формирует максимальный кредит доверия.'],
      ['Сильный спор в комментах', 'В обсуждение приходят и застройщики, и заводы — алгоритмы VC.ru активно поднимают такие ветки.'],
      ['Тёплый переток на сайт', 'Собственники, которые прямо сейчас выбирают подрядчика на склад, переходят по ссылке в статью и калькулятор.'],
    ],
    footer: vcFooter,
  }),
];

async function main() {
  await renderDeck('direct', path.join(ROOT, 'docs/files/direct/2026-12-22-direct-audit.pdf'), directSlides);
  await renderDeck('dzen', path.join(ROOT, 'docs/files/analytics/2026-12-22-dzen-audit-reboot.pdf'), dzenSlides);
  await renderDeck('vc', path.join(ROOT, 'docs/files/analytics/2026-12-22-vc-growth-plan.pdf'), vcSlides);
}

main().catch(err => { console.error(err); process.exit(1); });
