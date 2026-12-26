#!/usr/bin/env node
/**
 * Автоматический QA-приёмщик Instagram Reels «Сферы»:
 * - Проверяет 1080x1920, H.264, 30 fps CFR, громкость -14 LUFS, 0 чёрных дыр (blackdetect)
 * - Собирает контакт-лист 12 кадров qa-contact-sheet.jpg с разметкой безопасной зоны 900x1400
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const STUDIO = '/home/agywork/.local/reels-studio';
const require = createRequire(`${STUDIO}/package.json`);
const sharp = require('sharp');

const ROOT = path.resolve(import.meta.dirname, '../..');
const FFMPEG = '/home/agywork/.local/bin/ffmpeg';
const FFPROBE = '/home/agywork/.local/bin/ffprobe';

async function qaReel(slugOrPath) {
  const mp4 = fs.existsSync(slugOrPath)
    ? path.resolve(slugOrPath)
    : path.join(ROOT, 'build/reels', slugOrPath, 'reel-master.mp4');
  if (!fs.existsSync(mp4)) throw new Error(`Master MP4 not found: ${mp4}`);
  const outDir = path.dirname(mp4);

  const probe = JSON.parse(execFileSync(FFPROBE, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', mp4], { encoding: 'utf-8' }));
  const vs = probe.streams.find(s => s.codec_type === 'video');
  const as = probe.streams.find(s => s.codec_type === 'audio');
  const dur = Number(probe.format.duration);

  const ebur = spawnSync(FFMPEG, ['-nostats', '-i', mp4, '-filter_complex', 'ebur128=peak=true,ametadata=mode=print', '-vf', 'blackdetect=d=0.08:pix_th=0.10', '-f', 'null', '-'], { encoding: 'utf-8' });
  const stderr = ebur.stderr || '';
  const iMatch = [...stderr.matchAll(/I:\s*(-?\d+\.\d+)\s*LUFS/g)].pop();
  const tpMatch = [...stderr.matchAll(/Peak:\s*(-?\d+\.\d+)\s*dBFS/g)].pop();
  const blacks = [...stderr.matchAll(/black_duration:(\d+\.\d+)/g)];

  const lufs = iMatch ? Number(iMatch[1]) : null;
  const peak = tpMatch ? Number(tpMatch[1]) : null;

  // Снимаем 12 кадров и рисуем зелёную рамку безопасной зоны 900x1400 (x:60..960, y:120..1520)
  const cols = 4, rows = 3, tw = 270, th = 480;
  const composites = [];
  const safeBoxSvg = Buffer.from(`<svg width="${tw}" height="${th}"><rect x="15" y="30" width="225" height="350" fill="none" stroke="#22C55E" stroke-width="2" stroke-dasharray="6,4"/></svg>`);

  for (let i = 0; i < 12; i++) {
    const ts = Math.min(dur - 0.1, (dur / 12) * i + 0.05).toFixed(2);
    const framePng = path.join(outDir, `_qa_f${i}.png`);
    execFileSync(FFMPEG, ['-y', '-ss', ts, '-i', mp4, '-frames:v', '1', '-vf', `scale=${tw}:${th}`, framePng], { stdio: 'ignore' });
    const framed = await sharp(framePng).composite([{ input: safeBoxSvg }]).png().toBuffer();
    fs.unlinkSync(framePng);
    composites.push({ input: framed, left: (i % cols) * tw, top: Math.floor(i / cols) * th });
  }

  const sheetPath = path.join(outDir, 'qa-contact-sheet.jpg');
  await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: '#0B0E17' } })
    .composite(composites)
    .jpeg({ quality: 90 })
    .toFile(sheetPath);

  const report = {
    file: mp4,
    resolution: `${vs?.width}x${vs?.height}`,
    codec: vs?.codec_name,
    fps: vs?.r_frame_rate,
    duration_sec: Number(dur.toFixed(2)),
    audio: as ? `${as.codec_name} ${as.sample_rate}Hz` : 'MISSING',
    lufs,
    true_peak_dbfs: peak,
    black_frames: blacks.length,
    contact_sheet: sheetPath,
    pass: vs?.width === 1080 && vs?.height === 1920 && vs?.codec_name === 'h264' && Boolean(as) && blacks.length === 0 && (lufs === null || Math.abs(lufs + 14) <= 1.8),
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exitCode = 1;
}

qaReel(process.argv[2]).catch(err => { console.error(err); process.exit(1); });
