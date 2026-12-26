#!/usr/bin/env node
/**
 * Сборщик вертикальных Instagram Reels «Сферы» (1080x1920, 30 fps CFR, H.264 High, -14 LUFS)
 * + генератор фирменных векторных HUD-карточек (шкала прогресса 01–05, карточки «Отказ / Решение Сферы», Хук, CTA)
 * + генератор двойных обложек (cover-9x16.jpg + cover-grid-4x5.jpg).
 *
 * Все элементы строго внутри безопасной зоны 900x1400 (x: 60..960, y: 120..1520).
 * Никаких системных эмодзи — только чистая векторная геометрия и шрифт Manrope.
 *
 * Использование:
 *   node scripts/reels/sfera-reel-render.mjs content/instagram/reels/<slug>/timeline.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/reels-studio';
const require = createRequire(`${STUDIO}/package.json`);
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');

const ROOT = path.resolve(import.meta.dirname, '../..');
const FONT_DIR = '/home/agywork/.local/pdf-studio/fonts';
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));
const FFMPEG = '/home/agywork/.local/bin/ffmpeg';

function esc(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapLines(text, maxChars = 34) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function renderProgressBarSvg(activeStep) {
  if (!activeStep || activeStep < 1 || activeStep > 5) return '';
  const items = [1, 2, 3, 4, 5];
  const startX = 72;
  const y = 134;
  const boxW = 156;
  const gap = 14;
  let out = `<g id="progress-bar">`;
  out += `<rect x="${startX - 10}" y="${y - 10}" width="${5 * boxW + 4 * gap + 20}" height="68" rx="22" fill="#0D111A" fill-opacity="0.86" stroke="#2A3346" stroke-width="2"/>`;
  items.forEach((n, idx) => {
    const x = startX + idx * (boxW + gap);
    const isCur = n === activeStep;
    const isDone = n < activeStep;
    const fill = isCur ? '#FF5A1F' : isDone ? '#10B981' : '#1A2234';
    const fillOp = isCur ? '1' : isDone ? '0.28' : '0.85';
    const stroke = isCur ? '#FF8559' : isDone ? '#10B981' : '#2D384E';
    const txtCol = isCur ? '#FFFFFF' : isDone ? '#6EE7B7' : '#94A3B8';
    const label = `0${n}`;
    out += `<rect x="${x}" y="${y}" width="${boxW}" height="48" rx="14" fill="${fill}" fill-opacity="${fillOp}" stroke="${stroke}" stroke-width="2"/>`;
    if (isDone) {
      out += `<path d="M ${x + 42} ${y + 24} L ${x + 50} ${y + 32} L ${x + 64} ${y + 17}" fill="none" stroke="#34D399" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      out += `<text x="${x + 96}" y="${y + 32}" text-anchor="middle" font-family="Manrope" font-size="23" font-weight="800" fill="${txtCol}">${label}</text>`;
    } else {
      out += `<text x="${x + boxW / 2}" y="${y + 32}" text-anchor="middle" font-family="Manrope" font-size="24" font-weight="800" fill="${txtCol}">${isCur ? 'ПУНКТ ' + label : label}</text>`;
    }
  });
  out += `</g>`;
  return out;
}

// Рендер прозрачной PNG HUD-плашки 1080x1920 строго внутри безопасной зоны 900x1400 (x:60..960, y:120..1520)
export async function renderHudPng(card, outPng) {
  const kind = card.kind || 'standard';
  let bodySvg = '';

  if (kind === 'hook') {
    const tag = esc(card.badge || 'ГЛАВГОССТРОЙНАДЗОР МО · ДО 1 500 М²');
    const l1 = esc(card.line1 || '5 ЧАСТЫХ ОТКАЗОВ');
    const l2 = esc(card.line2 || 'В РНС В ПОДМОСКОВЬЕ');
    const sub = esc(card.subtitle || 'И как закрыть все 5 рисков ещё до подачи на РПГУ');
    const stamp = esc(card.stamp || 'РАЗБОР ПРАКТИКИ «СФЕРЫ»');

    bodySvg = `
      <g transform="translate(68, 150)">
        <rect x="0" y="0" width="876" height="350" rx="32" fill="#0E131F" fill-opacity="0.90" stroke="#FF5A1F" stroke-width="3.5"/>
        <rect x="32" y="28" width="490" height="44" rx="22" fill="#FF5A1F"/>
        <text x="277" y="57" text-anchor="middle" font-family="Manrope" font-size="20" font-weight="800" fill="#FFFFFF">${tag}</text>
        <text x="34" y="138" font-family="Manrope" font-size="60" font-weight="800" fill="#FF5A1F">${l1}</text>
        <text x="34" y="208" font-family="Manrope" font-size="56" font-weight="800" fill="#FFFFFF">${l2}</text>
        <rect x="34" y="238" width="808" height="2" fill="#263147"/>
        <text x="34" y="286" font-family="Manrope" font-size="26" font-weight="700" fill="#E2E8F0">${sub}</text>
        <text x="34" y="324" font-family="Manrope" font-size="19" font-weight="800" fill="#94A3B8">${stamp}</text>
      </g>`;
  } else if (kind === 'point') {
    const step = Number(card.step || 1);
    const phase = card.phase || 'both'; // 'problem' | 'solution' | 'both'
    const numStr = `0${step}`;
    const title = esc(card.title || '');
    const probLines = wrapLines(card.problem || '', 38).slice(0, 2);
    const solLines = wrapLines(card.solution || '', 38).slice(0, 2);

    const probActive = phase === 'problem' || phase === 'both';
    const solActive = phase === 'solution' || phase === 'both';

    const probBoxH = probLines.length > 1 ? 124 : 96;
    const solBoxH = solLines.length > 1 ? 124 : 96;
    const cardH = 122 + probBoxH + 16 + solBoxH + 28;

    bodySvg = `
      ${renderProgressBarSvg(step)}
      <g transform="translate(68, 214)">
        <rect x="0" y="0" width="876" height="${cardH}" rx="30" fill="#0E131F" fill-opacity="0.90" stroke="${phase === 'solution' ? '#10B981' : '#FF5A1F'}" stroke-width="3"/>
        <rect x="28" y="26" width="76" height="58" rx="16" fill="#FF5A1F"/>
        <text x="66" y="65" text-anchor="middle" font-family="Manrope" font-size="30" font-weight="800" fill="#FFFFFF">${numStr}</text>
        <text x="122" y="66" font-family="Manrope" font-size="34" font-weight="800" fill="#FFFFFF">${title}</text>

        <!-- Блок риска / отказа РПГУ -->
        <g transform="translate(28, 106)" opacity="${probActive ? '1' : '0.68'}">
          <rect x="0" y="0" width="820" height="${probBoxH}" rx="20" fill="#2A1219" fill-opacity="0.92" stroke="${probActive ? '#EF4444' : '#7F1D1D'}" stroke-width="2"/>
          <circle cx="38" cy="36" r="17" fill="#EF4444"/>
          <path d="M 31 29 L 45 43 M 45 29 L 31 43" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
          <text x="68" y="34" font-family="Manrope" font-size="18" font-weight="800" fill="#FCA5A5">ПРИЧИНА ОТКАЗА НА РПГУ</text>
          ${probLines.map((ln, idx) => `<text x="68" y="${66 + idx * 32}" font-family="Manrope" font-size="25" font-weight="700" fill="#FFFFFF">${esc(ln)}</text>`).join('')}
        </g>

        <!-- Блок решения Сферы -->
        <g transform="translate(28, ${106 + probBoxH + 16})" opacity="${solActive ? '1' : '0.52'}">
          <rect x="0" y="0" width="820" height="${solBoxH}" rx="20" fill="${phase === 'solution' ? '#0D2E24' : '#112224'}" fill-opacity="0.95" stroke="${solActive ? '#10B981' : '#1E3A34'}" stroke-width="${phase === 'solution' ? '3' : '2'}"/>
          <circle cx="38" cy="36" r="17" fill="#10B981"/>
          <path d="M 30 36 L 36 42 L 47 30" fill="none" stroke="#FFFFFF" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="68" y="34" font-family="Manrope" font-size="18" font-weight="800" fill="#6EE7B7">ЧТО ДЕЛАЕМ МЫ В «СФЕРЕ» ДО ПОДАЧИ</text>
          ${solLines.map((ln, idx) => `<text x="68" y="${66 + idx * 32}" font-family="Manrope" font-size="25" font-weight="800" fill="#FFFFFF">${esc(ln)}</text>`).join('')}
        </g>
      </g>`;
  } else if (kind === 'cta') {
    const badge = esc(card.badge || 'БЕСПЛАТНЫЙ РАЗБОР ДО СТАРТА ПРОЕКТА');
    const keyword = esc(card.keyword || 'НАПИШИТЕ «РНС» В ДИРЕКТ');
    const sub1 = esc(card.sub1 || 'Бесплатно проверим ваш ГПЗУ на все 5 рисков');
    const sub2 = esc(card.sub2 || '+ пришлём чек-лист сверки ПД перед подачей на РПГУ');

    bodySvg = `
      <g transform="translate(68, 220)">
        <rect x="0" y="0" width="876" height="360" rx="34" fill="#0E131F" fill-opacity="0.93" stroke="#FF5A1F" stroke-width="4"/>
        <rect x="34" y="30" width="510" height="44" rx="22" fill="#10B981"/>
        <text x="289" y="59" text-anchor="middle" font-family="Manrope" font-size="20" font-weight="800" fill="#062319">${badge}</text>
        <rect x="34" y="98" width="808" height="96" rx="22" fill="#FF5A1F"/>
        <text x="438" y="160" text-anchor="middle" font-family="Manrope" font-size="46" font-weight="800" fill="#FFFFFF">${keyword}</text>
        <text x="38" y="248" font-family="Manrope" font-size="28" font-weight="800" fill="#FFFFFF">${sub1}</text>
        <text x="38" y="290" font-family="Manrope" font-size="25" font-weight="700" fill="#CBD5E1">${sub2}</text>
        <text x="38" y="334" font-family="Manrope" font-size="20" font-weight="800" fill="#FFD60A">ООО «СФЕРА» · СРО-И-036-18122012 · Москва и МО</text>
      </g>`;
  } else {
    const badge = esc(card.badge || 'СФЕРА · ИНЖЕНЕРНЫЙ РАЗБОР');
    const title = esc(card.title || '');
    const metric = esc(card.metric || '');
    const sub = esc(card.subtitle || '');
    const yTop = card.position === 'top' ? 160 : 200;
    bodySvg = `
      <g transform="translate(68, ${yTop})">
        <rect x="0" y="0" width="876" height="${metric ? 310 : 230}" rx="28" fill="#141824" fill-opacity="0.90" stroke="#FF5A1F" stroke-width="3"/>
        <rect x="28" y="26" width="420" height="42" rx="21" fill="#FF5A1F"/>
        <text x="238" y="54" text-anchor="middle" font-family="Manrope" font-size="19" font-weight="800" fill="#FFFFFF">${badge}</text>
        <text x="32" y="118" font-family="Manrope" font-size="36" font-weight="800" fill="#FFFFFF">${title}</text>
        ${metric ? `<text x="32" y="198" font-family="Manrope" font-size="60" font-weight="800" fill="#FF5A1F">${metric}</text>` : ''}
        ${sub ? `<text x="32" y="${metric ? 258 : 176}" font-family="Manrope" font-size="25" font-weight="600" fill="#CBD5E1">${sub}</text>` : ''}
      </g>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
    ${bodySvg}
    ${card.stageCalloutSvg || ''}
  </svg>`;

  const resvg = new Resvg(svg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: 1080 },
  });
  await sharp(resvg.render().asPng()).png().toFile(outPng);
}

// Генерация двойной обложки: cover-9x16.jpg (1080x1920) + cover-grid-4x5.jpg (1080x1350, y: 285..1635)
export async function renderDualCovers(bgImagePath, coverMeta, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const bgBuf = await sharp(bgImagePath)
    .resize(1080, 1920, { fit: 'cover', position: 'center' })
    .modulate({ brightness: 0.80, saturation: 1.06 })
    .toBuffer();

  const lines = (coverMeta.titleLines || [coverMeta.title || 'Разбор Сферы']).slice(0, 3);
  const tag = esc(coverMeta.badge || 'ГСН МО · ОБЪЕКТЫ ДО 1 500 М²');
  const accent = esc(coverMeta.accentLine || 'И как закрыть их до подачи на РПГУ');
  const pills = coverMeta.pills || ['01 ВРИ и ТЭП', '02 ТУ и сети', '03 Пояса ЗСО', '04 СЗЗ и МСП', '05 Съезд и СЭЗ'];

  // Все ключевые элементы размещаем в y: 420..1490 — идеально читается и в 9:16, и в сетке 4:5 (y: 285..1635)!
  const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
    <defs>
      <linearGradient id="covGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0A0E17" stop-opacity="0.45"/>
        <stop offset="32%" stop-color="#0A0E17" stop-opacity="0.22"/>
        <stop offset="58%" stop-color="#0A0E17" stop-opacity="0.78"/>
        <stop offset="100%" stop-color="#0A0E17" stop-opacity="0.95"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#covGrad)"/>

    <!-- Верхний бренд-бар внутри кропа 4:5 (y=340) -->
    <g transform="translate(76, 345)">
      <rect x="0" y="0" width="230" height="52" rx="26" fill="#0E131F" fill-opacity="0.88" stroke="#FF5A1F" stroke-width="2.5"/>
      <circle cx="32" cy="26" r="12" fill="#FF5A1F"/>
      <text x="58" y="34" font-family="Manrope" font-size="24" font-weight="800" fill="#FFFFFF">сфера</text>
    </g>

    <!-- Главный заголовочный блок в нижней-средней трети кропа 4:5 (y=960..1530) -->
    <g transform="translate(76, 955)">
      <rect x="0" y="0" width="490" height="50" rx="25" fill="#FF5A1F"/>
      <text x="245" y="33" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">${tag}</text>

      ${lines.map((ln, i) => `<text x="0" y="${132 + i * 86}" font-family="Manrope" font-size="74" font-weight="800" fill="${i === 0 ? '#FF5A1F' : '#FFFFFF'}">${esc(ln)}</text>`).join('\n')}

      <rect x="0" y="${164 + lines.length * 84}" width="928" height="84" rx="22" fill="#131A29" fill-opacity="0.95" stroke="#FF5A1F" stroke-width="2.5"/>
      <text x="32" y="${218 + lines.length * 84}" font-family="Manrope" font-size="36" font-weight="800" fill="#FFD60A">${accent}</text>

      <!-- 5 компактных чипов пунктов -->
      <g transform="translate(0, ${274 + lines.length * 84})">
        ${pills.slice(0, 5).map((p, idx) => {
          const px = idx * 188;
          return `<rect x="${px}" y="0" width="176" height="44" rx="12" fill="#1B2438" stroke="#334155" stroke-width="1.5"/>
          <text x="${px + 88}" y="29" text-anchor="middle" font-family="Manrope" font-size="18" font-weight="800" fill="#E2E8F0">${esc(p)}</text>`;
        }).join('')}
      </g>
    </g>
  </svg>`;

  const ovPng = new Resvg(overlaySvg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: 1080 },
  }).render().asPng();

  const full9x16 = await sharp(bgBuf).composite([{ input: ovPng }]).jpeg({ quality: 93, mozjpeg: true }).toBuffer();
  const c9 = path.join(outDir, 'cover-9x16.jpg');
  const c45 = path.join(outDir, 'cover-grid-4x5.jpg');
  fs.writeFileSync(c9, full9x16);
  await sharp(full9x16).extract({ left: 0, top: 285, width: 1080, height: 1350 }).jpeg({ quality: 93, mozjpeg: true }).toFile(c45);
  console.log(`Dual covers saved:\n  - ${c9}\n  - ${c45}`);
}

// Сборка видеоролика из timeline.json
async function buildReel(timelinePath) {
  const tl = JSON.parse(fs.readFileSync(timelinePath, 'utf-8'));
  const slug = tl.slug;
  const buildDir = path.join(ROOT, 'build/reels', slug);
  const contentDir = path.dirname(path.resolve(timelinePath));
  fs.mkdirSync(buildDir, { recursive: true });

  // 1. Нарезаем/анимируем сцены до 1080x1920 30fps CFR
  const segPaths = [];
  for (let i = 0; i < tl.scenes.length; i++) {
    const sc = tl.scenes[i];
    const dur = Number(sc.duration);
    const src = path.resolve(ROOT, sc.source);
    const segOut = path.join(buildDir, `seg-${String(i).padStart(2, '0')}.mp4`);
    const isImage = /\.(jpg|jpeg|png|webp)$/i.test(src);
    const zoomMode = sc.motion || (i % 2 === 0 ? 'in' : 'out');

    if (isImage) {
      const frames = Math.max(1, Math.round(dur * 30));
      const zExpr = zoomMode === 'out'
        ? `if(eq(on,1),1.11,max(1.0,zoom-0.0011))`
        : `min(zoom+0.0011,1.11)`;
      const vf = `scale=1240:2204:force_original_aspect_ratio=increase,crop=1240:2204,zoompan=z='${zExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30,format=yuv420p`;
      execFileSync(FFMPEG, ['-y', '-loop', '1', '-i', src, '-t', dur.toFixed(3), '-vf', vf, '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', segOut], { stdio: 'ignore' });
    } else {
      const scaleW = sc.punch ? 1166 : 1080;
      const scaleH = sc.punch ? 2074 : 1920;
      const vf = `scale=${scaleW}:${scaleH}:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p`;
      execFileSync(FFMPEG, ['-y', '-stream_loop', '-1', '-ss', String(sc.start || 0), '-i', src, '-t', dur.toFixed(3), '-vf', vf, '-r', '30', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', segOut], { stdio: 'ignore' });
    }

    if (sc.hud) {
      const hudPng = path.join(buildDir, `hud-${i}.png`);
      const segHud = path.join(buildDir, `seg-${String(i).padStart(2, '0')}-hud.mp4`);
      await renderHudPng(sc.hud, hudPng);
      execFileSync(FFMPEG, ['-y', '-i', segOut, '-i', hudPng, '-filter_complex', '[0:v][1:v]overlay=0:0:format=auto,format=yuv420p', '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', segHud], { stdio: 'ignore' });
      segPaths.push(segHud);
    } else {
      segPaths.push(segOut);
    }
  }

  // 2. Склеиваем видеодорожку + прожигаем ASS-субтитры (со шрифтом Manrope)
  const concatTxt = path.join(buildDir, 'concat.txt');
  fs.writeFileSync(concatTxt, segPaths.map(p => `file '${p}'`).join('\n'));
  const rawVideo = path.join(buildDir, 'video-raw.mp4');
  execFileSync(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', concatTxt, '-c', 'copy', rawVideo], { stdio: 'ignore' });

  const subVideo = path.join(buildDir, 'video-sub.mp4');
  if (tl.assPath && fs.existsSync(path.resolve(ROOT, tl.assPath))) {
    const assAbs = path.resolve(ROOT, tl.assPath);
    execFileSync(FFMPEG, ['-y', '-i', rawVideo, '-vf', `ass=${assAbs}:fontsdir=${FONT_DIR}`, '-r', '30', '-c:v', 'libx264', '-profile:v', 'high', '-b:v', '9.5M', '-pix_fmt', 'yuv420p', subVideo], { stdio: 'ignore' });
  } else {
    fs.copyFileSync(rawVideo, subVideo);
  }

  // 3. Собираем дорожку SFX-акцентов по таймкодам сцен
  const sfxDir = path.join(ROOT, 'build/reels/_assets/sfx');
  const sfxEvents = tl.sfxEvents || [];
  let sfxTrackPath = null;
  if (sfxEvents.length > 0) {
    sfxTrackPath = path.join(buildDir, 'sfx-mix.wav');
    const totalDur = tl.scenes.reduce((s, x) => s + Number(x.duration), 0) + 1.0;
    const inputs = ['-y', '-f', 'lavfi', '-t', totalDur.toFixed(2), '-i', 'anullsrc=r=48000:cl=stereo'];
    const parts = [];
    const mixLabels = ['[0:a]'];
    sfxEvents.forEach((ev, idx) => {
      const f = path.resolve(sfxDir, ev.file);
      if (!fs.existsSync(f)) return;
      const inIdx = inputs.filter(x => x === '-i').length;
      inputs.push('-i', f);
      const ms = Math.max(0, Math.round(Number(ev.time || 0) * 1000));
      const g = Number(ev.gain ?? 0.42);
      const lbl = `[s${idx}]`;
      parts.push(`[${inIdx}:a]aresample=48000,volume=${g},adelay=${ms}|${ms}${lbl}`);
      mixLabels.push(lbl);
    });
    if (parts.length > 0) {
      const fc = `${parts.join(';')};${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:normalize=0[sfxout]`;
      execFileSync(FFMPEG, [...inputs, '-filter_complex', fc, '-map', '[sfxout]', sfxTrackPath], { stdio: 'ignore' });
    } else {
      sfxTrackPath = null;
    }
  }

  // 4. Сводим голос + фоновый трек (sidechaincompress) + SFX и нормализуем в -14 LUFS
  const masterOut = path.join(buildDir, 'reel-master.mp4');
  const voiceAbs = path.resolve(ROOT, tl.voicePath);
  const bedAbs = tl.musicPath ? path.resolve(ROOT, tl.musicPath) : path.join(ROOT, 'build/reels/_assets/sfx/sfera-pulse-bed.wav');
  const musicVol = Number(tl.musicVolume ?? 0.24);

  const ffArgs = ['-y', '-i', subVideo, '-i', voiceAbs, '-stream_loop', '-1', '-i', bedAbs];
  let af = `[1:a]aresample=48000,highpass=f=85,equalizer=f=140:t=q:w=1.2:g=2.2,acompressor=threshold=-18dB:ratio=3.2:attack=5:release=65,asplit=2[v1][v2];` +
           `[2:a]aresample=48000,volume=${musicVol}[m];` +
           `[m][v1]sidechaincompress=threshold=0.025:ratio=6.5:attack=12:release=260[mduck];`;

  if (sfxTrackPath && fs.existsSync(sfxTrackPath)) {
    ffArgs.push('-i', sfxTrackPath);
    af += `[3:a]aresample=48000[sfx];` +
          `[v2][mduck][sfx]amix=inputs=3:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]`;
  } else {
    af += `[v2][mduck]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]`;
  }

  execFileSync(FFMPEG, [
    ...ffArgs,
    '-filter_complex', af, '-map', '0:v', '-map', '[aout]',
    '-t', tl.scenes.reduce((s, x) => s + Number(x.duration), 0).toFixed(3),
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart',
    masterOut,
  ], { stdio: 'ignore' });

  // 5. Двойная обложка
  if (tl.cover && tl.cover.background) {
    await renderDualCovers(path.resolve(ROOT, tl.cover.background), tl.cover, contentDir);
  }

  console.log(`REEL MASTER READY: ${masterOut}`);
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2]) {
  buildReel(process.argv[2]).catch(err => { console.error(err); process.exit(1); });
}
