/**
 * Общее для работы с внешними площадками: Дзен и VC.
 *
 * Отсюда, из рабочей сессии, площадки недоступны — прокси их не пускает.
 * Поэтому код запускается прогоном GitHub Actions, где интернет есть, а
 * вход делается сохранённой сессией браузера (storageState) из секрета:
 * логин с паролем не подходит — там капча и подтверждение по телефону.
 *
 * Правило безопасности одно и оно жёсткое: по умолчанию всё, что пишется
 * на площадку, уходит ЧЕРНОВИКОМ. Публикация — только с явным флагом.
 * Ошибка в селекторе не должна приводить к публикации полуфабриката.
 */

import fs from 'fs';
import path from 'path';

export const OUT = 'build/platforms';

/** Фронтматтер и тело markdown-файла. */
export function readDoc(file) {
  const text = fs.readFileSync(file, 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return { meta: {}, body: text.trim() };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 1) continue;
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return { meta, body: m[2].trim() };
}

/**
 * Markdown в простые абзацы: площадки не принимают нашу разметку как есть,
 * а редактор у обеих — визуальный. Заголовки отдаём отдельными абзацами,
 * ссылки — текстом с адресом в скобках: вставлять их кликами по тулбару
 * ненадёжно, а потерять ссылку хуже, чем отдать её текстом.
 */
export function toBlocks(md) {
  return md
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const h = /^#{2,4}\s+(.*)$/.exec(p);
      if (h) return { type: 'h', text: h[1] };
      const text = p
        .replace(/\*\*(.+?)\*\*/gs, '$1')
        .replace(/\[(.+?)\]\((https?:[^)]+)\)/gs, '$1 ($2)')
        .replace(/\n/g, ' ');
      return { type: 'p', text };
    });
}

/** Сессия площадки из переменной окружения (секрет прогона). */
export function stateFromEnv(name) {
  const raw = process.env[name];
  if (!raw || raw.trim() === '') {
    throw new Error(
      `Нет сессии: секрет ${name} пуст. Как его снять — docs/publikaciya-na-ploshchadkah.md`
    );
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`Секрет ${name} — не JSON storageState: ${e.message}`);
  }
}

/** Запуск браузера с нашей сессией. */
export async function openContext(stateEnv, opts = {}) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'],
  });
  const context = await browser.newContext({
    storageState: stateFromEnv(stateEnv),
    viewport: { width: 1440, height: 1000 },
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    ...opts,
  });
  return { browser, context };
}

/**
 * Снимок состояния на случай, когда вёрстка площадки не совпала с
 * ожиданием. Без него отладка вслепую невозможна: площадки меняют
 * разметку без предупреждения, а прогон идёт без глаз.
 */
export async function evidence(page, name) {
  fs.mkdirSync(OUT, { recursive: true });
  const png = path.join(OUT, `${name}.png`);
  const html = path.join(OUT, `${name}.html`);
  try {
    await page.screenshot({ path: png, fullPage: true });
    fs.writeFileSync(html, await page.content());
    console.log(`  снимок: ${png}`);
  } catch (e) {
    console.log(`  снимок не сделан: ${e.message}`);
  }
}

/** Результат прогона в файл — его забирает артефакт и читаю я. */
export function saveResult(name, data) {
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, `${name}.json`);
  fs.writeFileSync(f, JSON.stringify(data, null, 2));
  console.log(`  результат: ${f}`);
  return f;
}

/** Первый подошедший селектор из списка. Площадки меняют разметку. */
export async function firstOf(page, selectors, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const sel of selectors) {
      const el = page.locator(sel).first();
      if (await el.count().catch(() => 0)) {
        if (await el.isVisible().catch(() => false)) return el;
      }
    }
    await page.waitForTimeout(300);
  }
  return null;
}
