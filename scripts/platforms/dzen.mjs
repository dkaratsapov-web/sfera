/**
 * Дзен: посмотреть, что опубликовано, и завести статью черновиком.
 *
 *   node scripts/platforms/dzen.mjs list
 *   node scripts/platforms/dzen.mjs stats
 *   node scripts/platforms/dzen.mjs draft 37-uchastok-v-dvuh-zonah
 *   node scripts/platforms/dzen.mjs draft 37-… --publish      # только явно
 *
 * Открытого способа публикации у площадки нет: ни API, ни импорта для
 * обычного автора. Поэтому работаем студией в браузере сохранённой
 * сессией (секрет DZEN_STATE). Это и причина, по которой по умолчанию
 * создаётся черновик: вёрстка студии меняется, и цена ошибки при
 * публикации выше, чем лишний клик «Опубликовать» руками.
 */

import fs from 'fs';
import { readDoc, toBlocks, openContext, evidence, saveResult, firstOf } from './lib.mjs';

const STUDIO = 'https://dzen.ru/profile/editor';
const cmd = process.argv[2] || 'list';
const arg = process.argv[3] || '';
const doPublish = process.argv.includes('--publish');

async function studio(page) {
  await page.goto(STUDIO, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  // Если сессия протухла, площадка показывает вход — дальше идти нельзя.
  const url = page.url();
  if (/passport|auth/.test(url)) {
    await evidence(page, 'dzen-auth');
    throw new Error('Сессия Дзена истекла: студия перебросила на вход. Обновите секрет DZEN_STATE.');
  }
}

/** Список публикаций из студии. Разметку площадка меняет, поэтому
 *  собираем по нескольким признакам сразу и сохраняем снимок. */
async function list(page) {
  await studio(page);
  await evidence(page, 'dzen-list');
  const items = await page.evaluate(() => {
    const out = [];
    const seen = new Set();
    const links = Array.from(document.querySelectorAll('a[href*="/a/"], a[href*="/media/"]'));
    for (const a of links) {
      const href = a.href;
      if (!href || seen.has(href)) continue;
      const title = (a.innerText || '').trim().split('\n')[0];
      if (!title || title.length < 12) continue;
      seen.add(href);
      const card = a.closest('article, [class*="card"], [class*="item"], li, div');
      const meta = card ? (card.innerText || '').trim().split('\n').slice(0, 8) : [];
      out.push({ title, url: href, meta });
    }
    return out;
  });
  console.log(`публикаций найдено: ${items.length}`);
  items.slice(0, 40).forEach((i) => console.log(`  — ${i.title}`));
  saveResult('dzen-list', { at: new Date().toISOString(), count: items.length, items });
  if (!items.length) {
    console.log('  список пуст: либо вёрстка студии изменилась, либо сессия не та.');
    console.log('  смотри build/platforms/dzen-list.png и .html — по ним поправлю разбор.');
  }
}

/** Статистика: отдельная вкладка студии. Числа забираем как текст —
 *  структура таблицы у площадки непостоянна. */
async function stats(page) {
  await page.goto(`${STUDIO}/publications`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(5000);
  await evidence(page, 'dzen-stats');
  const text = await page.evaluate(() => document.body.innerText.slice(0, 20000));
  saveResult('dzen-stats', { at: new Date().toISOString(), text });
  console.log(text.split('\n').filter(Boolean).slice(0, 60).join('\n'));
}

/** Завести статью: заголовок, текст, обложка, теги. */
async function draft(page, slug) {
  const file = `content/dzen/${slug}.md`;
  if (!fs.existsSync(file)) throw new Error(`нет файла ${file}`);
  const { meta, body } = readDoc(file);
  const blocks = toBlocks(body);
  console.log(`статья: ${meta.title}`);
  console.log(`абзацев: ${blocks.length}, знаков: ${body.length}`);

  await page.goto(`${STUDIO}/type/article/new`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(5000);
  await evidence(page, 'dzen-editor-open');

  const titleEl = await firstOf(page, [
    '[placeholder*="аголовок"]',
    '[data-testid*="title"]',
    'h1[contenteditable="true"]',
    '[contenteditable="true"]',
  ], 20000);
  if (!titleEl) {
    await evidence(page, 'dzen-editor-fail');
    throw new Error('не нашёл поле заголовка — смотри снимок dzen-editor-fail.png');
  }
  await titleEl.click();
  await page.keyboard.type(meta.title || slug, { delay: 10 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);

  // Текст набираем подряд: редактор площадки сам делит абзацы по Enter.
  for (const b of blocks) {
    await page.keyboard.type(b.text, { delay: 2 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(2000);
  await evidence(page, 'dzen-editor-filled');

  if (!doPublish) {
    // Дзен сохраняет черновик сам; на всякий случай даём ему время.
    await page.waitForTimeout(4000);
    console.log('черновик оставлен в студии. Публиковать — руками или прогоном с --publish.');
    saveResult('dzen-draft', { slug, title: meta.title, blocks: blocks.length, published: false });
    return;
  }

  const pub = await firstOf(page, [
    'button:has-text("Опубликовать")',
    '[data-testid*="publish"]',
    'button:has-text("Отправить")',
  ], 15000);
  if (!pub) {
    await evidence(page, 'dzen-publish-fail');
    throw new Error('кнопку публикации не нашёл — черновик остался, смотри снимок');
  }
  await pub.click();
  await page.waitForTimeout(6000);
  await evidence(page, 'dzen-published');
  saveResult('dzen-draft', { slug, title: meta.title, blocks: blocks.length, published: true });
  console.log('опубликовано.');
}

const { browser, context } = await openContext('DZEN_STATE');
const page = await context.newPage();
try {
  if (cmd === 'list') await list(page);
  else if (cmd === 'stats') await stats(page);
  else if (cmd === 'draft') await draft(page, arg);
  else throw new Error(`не знаю команду «${cmd}». Есть: list, stats, draft`);
} catch (e) {
  console.error('СБОЙ:', e.message);
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
