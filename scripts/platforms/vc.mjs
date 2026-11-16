/**
 * VC: посмотреть свои публикации и завести материал черновиком.
 *
 *   node scripts/platforms/vc.mjs list
 *   node scripts/platforms/vc.mjs draft 07-nazvanie
 *   node scripts/platforms/vc.mjs draft 07-… --publish
 *
 * Два пути входа. Если задан VC_TOKEN — работаем через API площадки, это
 * надёжнее браузера. Если токена нет — студией в браузере по сохранённой
 * сессии (VC_STATE).
 *
 * Отдельное предупреждение, которое важнее техники: блог ведётся от имени
 * частного специалиста, и площадка метит коммерческим по совокупности
 * признаков. Поэтому перед отправкой материал проверяется нашим же
 * скриптом, и при ошибке отправка не происходит вовсе: utm-метки, больше
 * одной ссылки и продающий финал не должны попасть на площадку даже
 * случайно.
 */

import fs from 'fs';
import { execFileSync } from 'child_process';
import { readDoc, toBlocks, openContext, evidence, saveResult, firstOf } from './lib.mjs';

const cmd = process.argv[2] || 'list';
const arg = process.argv[3] || '';
const doPublish = process.argv.includes('--publish');
const TOKEN = process.env.VC_TOKEN || '';
const API = 'https://api.vc.ru/v2.1';

/** Проверка правил площадки. Без неё не отправляем ничего. */
function guard(slug) {
  try {
    execFileSync('python3', ['scripts/check-kontent.py', 'vc', '--only-errors'], {
      stdio: 'inherit',
    });
  } catch (e) {
    throw new Error(
      'check-kontent.py нашёл ошибки по VC — отправка отменена. ' +
      'Для этой площадки они означают риск коммерческого статуса блога.'
    );
  }
  const file = `content/vc/${slug}.md`;
  if (!fs.existsSync(file)) throw new Error(`нет файла ${file}`);
  const { meta, body } = readDoc(file);
  if (/utm_/.test(body)) throw new Error('в тексте есть utm-метка — на VC нельзя');
  const links = body.match(/https?:\/\/[^\s)]+/g) || [];
  if (links.length > 1) throw new Error(`ссылок ${links.length}, площадка терпит одну`);
  return { meta, body };
}

async function apiCall(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: {
      'X-Device-Token': TOKEN,
      'User-Agent': 'sfera-content-bot/1.0',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* отдадим как есть */ }
  return { status: res.status, json, text: text.slice(0, 2000) };
}

async function listApi() {
  const r = await apiCall('/timeline?markdown=false&sorting=date&subsitesIds=');
  console.log('ответ API:', r.status);
  saveResult('vc-list', { at: new Date().toISOString(), status: r.status, body: r.json || r.text });
  if (r.status !== 200) {
    console.log('API не ответил как ожидалось. Текст ответа сохранён — по нему поправлю вызов.');
  }
}

async function listBrowser() {
  const { browser, context } = await openContext('VC_STATE');
  const page = await context.newPage();
  try {
    await page.goto('https://vc.ru/me', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(4000);
    await evidence(page, 'vc-list');
    const items = await page.evaluate(() => {
      const out = [];
      const seen = new Set();
      for (const a of Array.from(document.querySelectorAll('a[href*="vc.ru/"]'))) {
        const href = a.href;
        const title = (a.innerText || '').trim().split('\n')[0];
        if (!title || title.length < 15 || seen.has(href)) continue;
        seen.add(href);
        out.push({ title, url: href });
      }
      return out;
    });
    console.log(`найдено материалов: ${items.length}`);
    items.slice(0, 30).forEach((i) => console.log(`  — ${i.title}`));
    saveResult('vc-list', { at: new Date().toISOString(), count: items.length, items });
  } finally {
    await context.close();
    await browser.close();
  }
}

async function draftBrowser(slug) {
  const { meta, body } = guard(slug);
  const blocks = toBlocks(body);
  console.log(`материал: ${meta.title}`);
  console.log(`абзацев: ${blocks.length}, знаков: ${body.length}`);

  const { browser, context } = await openContext('VC_STATE');
  const page = await context.newPage();
  try {
    await page.goto('https://vc.ru/writing', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(5000);
    if (/login|auth/.test(page.url())) {
      await evidence(page, 'vc-auth');
      throw new Error('Сессия VC истекла: редактор перебросил на вход. Обновите секрет VC_STATE.');
    }
    await evidence(page, 'vc-editor-open');

    const titleEl = await firstOf(page, [
      '[placeholder*="аголовок"]',
      '[data-placeholder*="аголовок"]',
      'h1[contenteditable="true"]',
      '[contenteditable="true"]',
    ], 20000);
    if (!titleEl) {
      await evidence(page, 'vc-editor-fail');
      throw new Error('не нашёл поле заголовка — смотри снимок vc-editor-fail.png');
    }
    await titleEl.click();
    await page.keyboard.type(meta.title || slug, { delay: 10 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);

    for (const b of blocks) {
      await page.keyboard.type(b.text, { delay: 2 });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(2000);
    await evidence(page, 'vc-editor-filled');

    if (!doPublish) {
      console.log('черновик оставлен в редакторе VC. Публиковать — руками или с --publish.');
      saveResult('vc-draft', { slug, title: meta.title, blocks: blocks.length, published: false });
      return;
    }
    const pub = await firstOf(page, [
      'button:has-text("Опубликовать")',
      'button:has-text("Отправить")',
      '[data-testid*="publish"]',
    ], 15000);
    if (!pub) {
      await evidence(page, 'vc-publish-fail');
      throw new Error('кнопку публикации не нашёл — черновик остался, смотри снимок');
    }
    await pub.click();
    await page.waitForTimeout(6000);
    await evidence(page, 'vc-published');
    saveResult('vc-draft', { slug, title: meta.title, blocks: blocks.length, published: true });
    console.log('опубликовано.');
  } finally {
    await context.close();
    await browser.close();
  }
}

try {
  if (cmd === 'list') {
    if (TOKEN) await listApi();
    else await listBrowser();
  } else if (cmd === 'draft') {
    await draftBrowser(arg);
  } else {
    throw new Error(`не знаю команду «${cmd}». Есть: list, draft`);
  }
} catch (e) {
  console.error('СБОЙ:', e.message);
  process.exitCode = 1;
}
