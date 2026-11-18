// Скриншоты форм для каталога: поднимите `python3 -m http.server 8231` в out/
// и запустите `node scripts/shots-forms.mjs`. Результат — build/forms/*.png,
// их подхватывает scripts/gen-forms-report.py при сборке PDF.
import pkg from '/opt/node22/lib/node_modules/playwright/index.js';
const { chromium } = pkg;

import { globSync } from 'node:fs';

/** Путь к Chromium: версия каталога в окружении меняется, путь — нет. */
function chromePath() {
  if (process.env.SFERA_CHROME) return process.env.SFERA_CHROME;
  const pats = [
    '/opt/pw-browsers/chromium-*/chrome-linux*/chrome',
    '/opt/pw-browsers/chromium/chrome-linux*/chrome',
  ];
  for (const p of pats) {
    const found = globSync(p).sort();
    if (found.length) return found[found.length - 1];
  }
  return '/usr/bin/google-chrome';
}

import { mkdirSync } from 'node:fs';
const B = 'http://127.0.0.1:8231';
const OUT = '/home/user/sfera/build/forms';
mkdirSync(OUT, { recursive: true });

const shots = [
  { id: 'hero',        url: '/',                    sel: 'form[data-form="hero"]' },
  { id: 'types',       url: '/',                    sel: 'form[data-form="types"]' },
  { id: 'services',    url: '/',                    sel: 'form[data-form="services"]' },
  { id: 'audit',       url: '/',                    sel: 'form[data-form="audit"]' },
  { id: 'final-home',  url: '/',                    sel: 'form[data-form="final"]' },
  { id: 'uslugi-head', url: '/uslugi/',             sel: 'form[data-form="uslugi-head"]' },
  { id: 'uslugi-hub',  url: '/uslugi/',             sel: 'form[data-form="uslugi-hub"]' },
  { id: 'usl-when',    url: '/uslugi/gpzu/',        sel: 'form[data-form="usl-gpzu-when"]' },
  { id: 'usl-final',   url: '/uslugi/gpzu/',        sel: 'form[data-form="usl-gpzu-final"]' },
  { id: 'contacts',    url: '/kontakty/',           sel: 'form[data-form="contacts"]' },
  { id: 'voprosy',     url: '/voprosy/',            sel: 'form[data-form="voprosy"]' },
];

const b = await chromium.launch({ executablePath: chromePath() });
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on('dialog', d => d.dismiss());

async function grab(url, sel, id, prep) {
  await p.goto(B + url, { waitUntil: 'load' });
  await p.evaluate(() => {
    try { localStorage.setItem('cookie_ok', '1'); } catch (e) {}
    document.querySelectorAll('.cookie-banner, .float-msgs, .quiz-fab, .chat-fab, .chat-widget, .chat').forEach(e => e.remove());
  });
  await p.waitForTimeout(250);
  await p.evaluate(() => document.querySelectorAll('.cookie-banner').forEach(e => e.remove()));
  if (prep) await prep();
  const el = await p.$(sel);
  if (!el) { console.log('НЕ НАЙДЕНА', id, sel); return false; }
  await el.scrollIntoViewIfNeeded();
  await p.waitForTimeout(450);
  const box = await el.boundingBox();
  await p.screenshot({ path: `${OUT}/${id}.png`,
    clip: { x: Math.max(0, box.x - 14), y: Math.max(0, box.y - 14), width: box.width + 28, height: box.height + 28 } });
  console.log('снято', id, Math.round(box.width) + '×' + Math.round(box.height));
  return true;
}

for (const s of shots) await grab(s.url, s.sel, s.id);

// попап заявки
await grab('/', 'form[data-form="lead"]', 'lead', async () => {
  await p.evaluate(() => document.querySelector('[data-lead-open]')?.click());
  await p.waitForTimeout(400);
});
// попап проекта с формой
await grab('/proekty/', 'form[data-form="case"]', 'case', async () => {
  await p.evaluate(() => {
    const m = document.getElementById('caseModal');
    if (m) { m.hidden = false; m.style.display = 'block'; }
    document.querySelector('[data-case-open]')?.click();
  });
  await p.waitForTimeout(600);
});
// квиз, шаг контактов
await grab('/', '#quizApp', 'quiz', async () => {
  await p.evaluate(() => {
    const m = document.getElementById('quizModal');
    if (m) { m.hidden = false; m.style.display = 'flex'; }
    document.querySelectorAll('.quiz__step').forEach(s => s.classList.remove('is-active'));
    const c = document.querySelector('.quiz__contacts')?.closest('.quiz__step');
    if (c) c.classList.add('is-active');
  });
  await p.waitForTimeout(500);
});
await b.close();
