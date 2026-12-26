#!/usr/bin/env node
/**
 * Сборщик вертикальных Instagram Reels «Сферы» (1080x1920, 30 fps CFR, H.264, -14 LUFS)
 * + генератор фирменных векторных HUD-карточек и двойных обложек (cover-9x16.jpg + cover-grid-4x5.jpg).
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
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Рендер прозрачной PNG HUD-плашки 1080x1920 строго внутри безопасной зоны 900x1400
export async function renderHudPng(card, outPng) {
  const badge = esc(card.badge || 'СФЕРА · ИНЖЕНЕРНЫЙ РАЗБОР');
  const title = esc(card.title || '');
  const metric = esc(card.metric || '');
  const sub = esc(card.subtitle || '');
  const yTop = card.position === 'top' ? 170 : 210;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
    <g transform="translate(80, ${yTop})">
      <rect x="0" y="0" width="880" height="${metric ? 310 : 230}" rx="28" fill="#141824" fill-opacity="0.90" stroke="#FF5A1F" stroke-width="3"/>
      <rect x="28" y="26" width="360" height="40" rx="20" fill="#FF5A1F"/>
      <text x="208" y="53" text-anchor="middle" font-family="Manrope" font-size="19" font-weight="800" fill="#FFFFFF">${badge}</text>
      <text x="32" y="114" font-family="Manrope" font-size="36" font-weight="800" fill="#FFFFFF">${title}</text>
      ${metric ? `<text x="32" y="196" font-family="Manrope" font-size="64" font-weight="800" fill="#FF5A1F">${metric}</text>` : ''}
      ${sub ? `<text x="32" y="${metric ? 256 : 176}" font-family="Manrope" font-size="25" font-weight="600" fill="#CBD5E1">${sub}</text>` : ''}
    </g>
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
  const bgBuf = await sharp(bgImagePath).resize(1080, 1920, { fit: 'cover' }).modulate({ brightness: 0.68 }).toBuffer();

  const lines = (coverMeta.titleLines || [coverMeta.title || 'Разбор Сферы']).slice(0, 3);
  const tag = esc(coverMeta.badge || 'СФЕРА · ПРОЕКТИРОВАНИЕ И РНС');
  const accent = esc(coverMeta.accentLine || '');

  // Все ключевые элементы размещаем в y: 520..1360 — идеально попадает и в 9:16, и в кроп сетки 4:5 (285..1635)!
  const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0B0E17" stop-opacity="0.35"/>
        <stop offset="50%" stop-color="#0B0E17" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#0B0E17" stop-opacity="0.92"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#g)"/>
    <rect x="84" y="560" width="470" height="52" rx="26" fill="#FF5A1F"/>
    <text x="319" y="594" text-anchor="middle" font-family="Manrope" font-size="22" font-weight="800" fill="#FFFFFF">${tag}</text>
    ${lines.map((ln, i) => `<text x="84" y="${695 + i * 86}" font-family="Manrope" font-size="68" font-weight="800" fill="#FFFFFF">${esc(ln)}</text>`).join('\n')}
    ${accent ? `<rect x="84" y="${715 + lines.length * 86}" width="912" height="86" rx="20" fill="#141824" stroke="#FF5A1F" stroke-width="3"/>
    <text x="116" y="${772 + lines.length * 86}" font-family="Manrope" font-size="42" font-weight="800" fill="#FFD60A">${accent}</text>` : ''}
    <text x="84" y="1520" font-family="Manrope" font-size="26" font-weight="700" fill="#94A3B8">проектирование-под-ключ.рф · Москва и МО</text>
  </svg>`;

  const ovPng = new Resvg(overlaySvg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' },
    fitTo: { mode: 'width', value: 1080 },
  }).render().asPng();

  const full9x16 = await sharp(bgBuf).composite([{ input: ovPng }]).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  const c9 = path.join(outDir, 'cover-9x16.jpg');
  const c45 = path.join(outDir, 'cover-grid-4x5.jpg');
  fs.writeFileSync(c9, full9x16);
  await sharp(full9x16).extract({ left: 0, top: 285, width: 1080, height: 1350 }).jpeg({ quality: 92, mozjpeg: true }).toFile(c45);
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

    let hudArgs = [];
    let vf = '';
    if (isImage) {
      const frames = Math.round(dur * 30);
      vf = `scale=1220:2168:force_original_aspect_ratio=increase,crop=1220:2168,zoompan=z='min(zoom+0.0009,1.10)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30,format=yuv420p`;
      execFileSync(FFMPEG, ['-y', '-loop', '1', '-i', src, '-t', String(dur), '-vf', vf, '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', segOut], { stdio: 'ignore' });
    } else {
      vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p`;
      execFileSync(FFMPEG, ['-y', '-ss', String(sc.start || 0), '-t', String(dur), '-i', src, '-vf', vf, '-r', '30', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', segOut], { stdio: 'ignore' });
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
    execFileSync(FFMPEG, ['-y', '-i', rawVideo, '-vf', `ass=${assAbs}:fontsdir=${FONT_DIR}`, '-r', '30', '-c:v', 'libx264', '-profile:v', 'high', '-b:v', '9M', '-pix_fmt', 'yuv420p', subVideo], { stdio: 'ignore' });
  } else {
    fs.copyFileSync(rawVideo, subVideo);
  }

  // 3. Сводим голос + фоновый пульс с sidechaincompress и нормализацией в -14 LUFS
  const masterOut = path.join(buildDir, 'reel-master.mp4');
  const voiceAbs = path.resolve(ROOT, tl.voicePath);
  const bedAbs = tl.musicPath ? path.resolve(ROOT, tl.musicPath) : path.join(ROOT, 'build/reels/_assets/sfx/sfera-pulse-bed.wav');

  const af = `[1:a]aresample=48000,highpass=f=80,acompressor=threshold=-18dB:ratio=3:attack=5:release=60[v];` +
             `[2:a]aresample=48000,volume=0.20[m];` +
             `[m][v]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=250[mduck];` +
             `[v][mduck]amix=inputs=2:duration=first:dropout_transition=0,loudnorm=I=-14:TP=-1.0:LRA=11[aout]`;

  execFileSync(FFMPEG, [
    '-y', '-i', subVideo, '-i', voiceAbs, '-stream_loop', '-1', '-i', bedAbs,
    '-filter_complex', af, '-map', '0:v', '-map', '[aout]',
    '-shortest', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart',
    masterOut
  ], { stdio: 'ignore' });

  // 4. Двойная обложка
  if (tl.cover && tl.cover.background) {
    await renderDualCovers(path.resolve(ROOT, tl.cover.background), tl.cover, contentDir);
  }

  console.log(`REEL MASTER READY: ${masterOut}`);
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2]) {
  buildReel(process.argv[2]).catch(err => { console.error(err); process.exit(1); });
}
