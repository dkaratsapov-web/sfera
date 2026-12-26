#!/usr/bin/env node
/**
 * Генератор бесшовных вертикальных 9:16 (1080x1920) 3D-архитектурных фонов (без впечённого текста!)
 * для Instagram Reels № 01 «5 самых частых причин отказа в РнС в Московской области».
 *
 * Благодаря мягкой альфа-маске краёв диорамы нет ни одного горизонтального шва,
 * а при zoompan двигается только сама 3D-сцена — весь векторный HUD и выноски накладываются
 * поверх в 1080p строго внутри безопасной зоны 900x1400.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/reels-studio';
const require = createRequire(`${STUDIO}/package.json`);
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');

const ROOT = path.resolve(import.meta.dirname, '../..');
const DIO_DIR = path.join(ROOT, 'public/admin/max/dioramas');
const OUT_DIR = path.join(ROOT, 'build/reels/01-5-prichin-otkaza-rns-mo/plates');

fs.mkdirSync(OUT_DIR, { recursive: true });

async function makeClean3DPlate(outName, dioFile, opts = {}) {
  const srcPath = path.join(DIO_DIR, dioFile);
  const meta = await sharp(srcPath).metadata();
  const sw = meta.width || 1632;
  const sh = meta.height || 2048;

  // Считываем точный цвет верхнего студийного фона диорамы, чтобы фон 9:16 совпал 1-в-1 без шва
  const { data: px } = await sharp(srcPath).extract({ left: Math.round(sw / 2), top: 8, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  const bgHex = `#${[px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join('')}`;

  const crop = opts.crop || { left: 0, top: 0.06, width: 1, height: 0.88 };
  const exLeft = Math.round(sw * crop.left);
  const exTop = Math.round(sh * crop.top);
  const exW = Math.min(sw - exLeft, Math.round(sw * crop.width));
  const exH = Math.min(sh - exTop, Math.round(sh * crop.height));

  const targetW = opts.targetW || 1080;
  const targetH = Math.round(exH * (targetW / exW));
  const extractedRgb = await sharp(srcPath)
    .extract({ left: exLeft, top: exTop, width: exW, height: exH })
    .resize(targetW, targetH)
    .ensureAlpha()
    .toBuffer();

  // Плавная альфа-растушёвка верхнего и нижнего края диорамы (110 px) -> 0 швов при любом кропе!
  const alphaMaskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}">
    <defs>
      <linearGradient id="am" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="10%" stop-color="#FFFFFF" stop-opacity="1"/>
        <stop offset="90%" stop-color="#FFFFFF" stop-opacity="1"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect width="${targetW}" height="${targetH}" fill="url(#am)"/>
  </svg>`;
  const maskPng = new Resvg(alphaMaskSvg, { fitTo: { mode: 'width', value: targetW } }).render().asPng();
  const feathered = await sharp(extractedRgb).composite([{ input: maskPng, blend: 'dest-in' }]).png().toBuffer();

  const yCenter = opts.yCenter || 990;
  const placeTop = Math.round(yCenter - targetH / 2);
  const placeLeft = Math.round((1080 - targetW) / 2);

  const cropInTop = Math.max(0, -placeTop);
  const cropInLeft = Math.max(0, -placeLeft);
  const dstTop = Math.max(0, placeTop);
  const dstLeft = Math.max(0, placeLeft);
  const visW = Math.min(targetW - cropInLeft, 1080 - dstLeft);
  const visH = Math.min(targetH - cropInTop, 1920 - dstTop);

  const visibleDio = await sharp(feathered)
    .extract({ left: cropInLeft, top: cropInTop, width: visW, height: visH })
    .toBuffer();

  // Мягкий студийный градиент под HUD сверху и под субтитры снизу
  const studioShadeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920">
    <defs>
      <linearGradient id="sh" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0D121D" stop-opacity="0.88"/>
        <stop offset="28%" stop-color="#0D121D" stop-opacity="0.34"/>
        <stop offset="38%" stop-color="#0D121D" stop-opacity="0.0"/>
        <stop offset="72%" stop-color="#0D121D" stop-opacity="0.0"/>
        <stop offset="82%" stop-color="#0D121D" stop-opacity="0.68"/>
        <stop offset="100%" stop-color="#090D15" stop-opacity="0.94"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#sh)"/>
  </svg>`;
  const shadePng = new Resvg(studioShadeSvg, { fitTo: { mode: 'width', value: 1080 } }).render().asPng();

  const outPath = path.join(OUT_DIR, outName);
  await sharp({ create: { width: 1080, height: 1920, channels: 4, background: bgHex } })
    .composite([
      { input: visibleDio, left: dstLeft, top: dstTop },
      { input: shadePng, left: 0, top: 0 },
    ])
    .jpeg({ quality: 94, mozjpeg: true })
    .toFile(outPath);
}

async function run() {
  await makeClean3DPlate('00a-hook.jpg', 'dio-stages.jpg', { crop: { left: 0.0, top: 0.08, width: 1.0, height: 0.86 }, yCenter: 1010 });
  await makeClean3DPlate('00b-hook-fix.jpg', 'dio-stages.jpg', { crop: { left: 0.04, top: 0.12, width: 0.92, height: 0.80 }, yCenter: 1000 });
  await makeClean3DPlate('01a-raznochteniya.jpg', 'dio-bti.jpg', { crop: { left: 0.05, top: 0.12, width: 0.92, height: 0.82 }, yCenter: 995 });
  await makeClean3DPlate('01b-tep-sync.jpg', 'dio-bti.jpg', { crop: { left: 0.0, top: 0.08, width: 1.0, height: 0.86 }, yCenter: 1000 });
  await makeClean3DPlate('02a-pipes-conflict.jpg', 'dio-szz.jpg', { crop: { left: 0.0, top: 0.12, width: 0.86, height: 0.78 }, yCenter: 995 });
  await makeClean3DPlate('02b-topo-clean.jpg', 'dio-crane.jpg', { crop: { left: 0.0, top: 0.08, width: 1.0, height: 0.86 }, yCenter: 1000 });
  await makeClean3DPlate('03a-zso-risk.jpg', 'dio-fire.jpg', { crop: { left: 0.0, top: 0.08, width: 1.0, height: 0.86 }, yCenter: 1000 });
  await makeClean3DPlate('03b-zso-tanks.jpg', 'dio-fire.jpg', { crop: { left: 0.04, top: 0.14, width: 0.92, height: 0.82 }, yCenter: 970 });
  await makeClean3DPlate('04a-szz-out.jpg', 'dio-szz.jpg', { crop: { left: 0.0, top: 0.08, width: 1.0, height: 0.86 }, yCenter: 1000 });
  await makeClean3DPlate('04b-szz-msp-ok.jpg', 'dio-bti.jpg', { crop: { left: 0.02, top: 0.10, width: 0.96, height: 0.84 }, yCenter: 995 });
  await makeClean3DPlate('05a-road-airport.jpg', 'dio-szz.jpg', { crop: { left: 0.0, top: 0.06, width: 0.92, height: 0.82 }, yCenter: 1005 });
  await makeClean3DPlate('05b-parallel-gantt.jpg', 'dio-szz.jpg', { crop: { left: 0.0, top: 0.06, width: 1.0, height: 0.84 }, yCenter: 940 });
  await makeClean3DPlate('06-cta-loop.jpg', 'dio-stages.jpg', { crop: { left: 0.0, top: 0.08, width: 1.0, height: 0.86 }, yCenter: 1015 });
  console.log('Clean seamless 9:16 3D plates ready.');
}

run().catch(err => { console.error(err); process.exit(1); });
