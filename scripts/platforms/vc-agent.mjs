#!/usr/bin/env node
/**
 * Браузерный + API агент автопубликации на VC.ru для личной колонки ГИПа:
 *
 * Режимы:
 *   1. node scripts/platforms/vc-agent.mjs check
 *      Проверяет авторизацию сессии (X-Device-Token / cookies osnova-remember) через api.vc.ru/v2.31 и браузер.
 *
 *   2. node scripts/platforms/vc-agent.mjs publish <id|slug> [--live]
 *      Строго проверяет материал на правила VC.ru (0 упоминаний бренда «Сфера», 0 UTM-меток, 0 телефонов и продаж,
 *      макс. 1 справочная ссылка на /articles/...), загружает обложку 1280x720 и внутритекстовую схему 1200x640
 *      на CDN Osnova и создаёт структурированную статью (H2, цитаты-памятки, кликабельная ссылка, картинки).
 *      По умолчанию сохраняет готовым ЧЕРНОВИКОМ в вашем профиле VC.ru; с флагом --live публикует сразу в выбранный подсайт.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SESSION_CANDIDATES = [
  process.env.VC_SESSION_FILE || '',
  '/home/agywork/.config/sfera/vc-session.json',
  path.join(ROOT, '../max-queue/vc-session.json'),
].filter(Boolean);

const OUT_DIR = path.join(ROOT, 'build/platforms');
fs.mkdirSync(OUT_DIR, { recursive: true });

function loadVcSession() {
  if (process.env.VC_TOKEN && process.env.VC_TOKEN.trim()) {
    const tok = process.env.VC_TOKEN.trim();
    return {
      token: tok,
      cookies: [{ name: 'osnova-remember', value: tok, domain: '.vc.ru', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' }],
      origins: [],
    };
  }
  if (process.env.VC_STATE && process.env.VC_STATE.trim()) {
    return normalizeSession(JSON.parse(process.env.VC_STATE));
  }
  for (const fp of SESSION_CANDIDATES) {
    if (fs.existsSync(fp)) {
      return normalizeSession(JSON.parse(fs.readFileSync(fp, 'utf-8')));
    }
  }
  throw new Error(
    'Сессия VC.ru не найдена. Вставьте экспорт Cookie-Editor (или X-Device-Token / osnova-remember) в /admin/max/ → вкладка VC → «Автопубликация на VC.ru».'
  );
}

function normalizeSession(raw) {
  if (Array.isArray(raw)) {
    let token = '';
    const cookies = raw.filter(c => c && c.name && c.value != null).map(c => {
      if (c.name === 'osnova-remember') token = String(c.value);
      return {
        name: String(c.name),
        value: String(c.value),
        domain: c.domain || '.vc.ru',
        path: c.path || '/',
        expires: typeof c.expirationDate === 'number' ? c.expirationDate : -1,
        httpOnly: !!c.httpOnly,
        secure: c.secure !== false,
        sameSite: c.sameSite === 'none' ? 'None' : (c.sameSite === 'strict' ? 'Strict' : 'Lax'),
      };
    });
    return { token, cookies, origins: [] };
  }
  let token = raw.token || '';
  const cookies = Array.isArray(raw.cookies) ? raw.cookies : [];
  for (const c of cookies) {
    if (c.name === 'osnova-remember' && c.value) token = String(c.value);
  }
  return { token, cookies, origins: raw.origins || [] };
}

// Жёсткий антибан-фильтр VC.ru перед отправкой
export function assertVcCompliant(art) {
  const full = `${art.title || ''}\n${art.lead || ''}\n${art.body || ''}`;
  if (/utm_/i.test(full) || /utm_/i.test(art.refUrl || '')) {
    throw new Error('БЛОКИРОВКА АНТИБАНА VC: обнаружена UTM-метка (utm_). На VC.ru метки запрещены!');
  }
  if (/\bсфера\b|ооо\s*[«"]?сфера|sfera/i.test(full)) {
    throw new Error('БЛОКИРОВКА АНТИБАНА VC: обнаружено упоминание бренда «Сфера». Пишем строго от 1-го лица ГИПа!');
  }
  if (/обращайтесь|закажите у нас|посчитаем бесплатно|пришлите кадастровый|звоните нам/i.test(full)) {
    throw new Error('БЛОКИРОВКА АНТИБАНА VC: обнаружен рекламный призыв. Завершите материал вопросом к аудитории!');
  }
  if (/\+7\s*\(?\d{3}\)?[\s\-]*\d{3}/.test(full)) {
    throw new Error('БЛОКИРОВКА АНТИБАНА VC: в тексте обнаружен телефон!');
  }
  const links = full.match(/https?:\/\/[^\s)]+/gi) || [];
  if (links.length > 1) {
    throw new Error(`БЛОКИРОВКА АНТИБАНА VC: найдено ссылок ${links.length} (допустима максимум 1 справочная ссылка)!`);
  }
}

function mdInlineToHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\n/g, '<br>');
}

function buildOsnovaBlocks(art, covUp, chartUp) {
  const blocks = [];
  if (covUp) {
    blocks.push({
      type: 'media',
      cover: true,
      data: { items: [{ title: '', image: covUp }], with_background: false, with_border: false },
    });
  }
  if (art.lead) {
    blocks.push({
      type: 'text',
      cover: !covUp,
      data: { text: mdInlineToHtml(art.lead), format: 'html' },
    });
  }
  for (const raw of String(art.body || '').split(/\n{2,}/)) {
    const t = raw.trim();
    if (!t) continue;
    if (t === '[СХЕМА]') {
      if (chartUp) {
        blocks.push({
          type: 'media',
          cover: false,
          data: { items: [{ title: '', image: chartUp }], with_background: false, with_border: false },
        });
      }
      continue;
    }
    const hm = t.match(/^#{2,3}\s+(.*)$/);
    if (hm) {
      blocks.push({ type: 'header', cover: false, data: { text: hm[1].trim(), style: 'h2' } });
      continue;
    }
    if (/^>\s*/.test(t)) {
      const ql = t.replace(/^>\s*/gm, '');
      blocks.push({
        type: 'quote',
        cover: false,
        data: { text: mdInlineToHtml(ql), subline1: '', subline2: '', type: 'default', text_size: 'medium' },
      });
      continue;
    }
    blocks.push({ type: 'text', cover: false, data: { text: mdInlineToHtml(t), format: 'html' } });
  }
  return blocks;
}

async function loadChromium() {
  for (const mod of [
    'playwright',
    'playwright-core',
    '/home/agywork/projects/marketing-studio/crm/node_modules/playwright-core/index.mjs',
  ]) {
    try {
      const m = await import(mod);
      if (m?.chromium) return m.chromium;
      if (m?.default?.chromium) return m.default.chromium;
    } catch {}
  }
  throw new Error('Playwright не найден.');
}

async function launchVcBrowser(sess) {
  const chromium = await loadChromium();
  const exe = [
    process.env.SFERA_CHROME || '',
    '/home/agywork/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
  ].find(p => p && fs.existsSync(p));
  const extraLib = '/home/agywork/.local/chrome-libs/usr/lib/x86_64-linux-gnu';
  const env = { ...process.env };
  if (fs.existsSync(extraLib)) {
    env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH ? `${extraLib}:${env.LD_LIBRARY_PATH}` : extraLib;
  }
  const browser = await chromium.launch({
    headless: true,
    ...(exe ? { executablePath: exe } : {}),
    env,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({
    storageState: { cookies: sess.cookies || [], origins: sess.origins || [] },
    viewport: { width: 1440, height: 960 },
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
  });
  return { browser, context };
}

async function cmdCheck() {
  const sess = loadVcSession();
  const { browser, context } = await launchVcBrowser(sess);
  try {
    const page = await context.newPage();
    await page.goto('https://vc.ru', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(2500);
    const me = await page.evaluate(async (tok) => {
      const headers = { Accept: 'application/json' };
      if (tok) headers['X-Device-Token'] = tok;
      const r = await fetch('https://api.vc.ru/v2.31/subsite/me', { credentials: 'include', headers });
      return { status: r.status, body: await r.json().catch(() => null) };
    }, sess.token || '');
    await page.screenshot({ path: path.join(OUT_DIR, 'vc-check.png') });
    if (me.status !== 200 || !me.body?.result?.subsite?.id) {
      throw new Error(`Сессия VC не авторизована (HTTP ${me.status}). Обновите cookies / X-Device-Token.`);
    }
    const sub = me.body.result.subsite;
    console.log(JSON.stringify({ ok: true, id: sub.id, name: sub.name, url: sub.url }, null, 2));
  } finally {
    await browser.close();
  }
}

async function cmdPublish(idOrSlug, goLive = false) {
  const propJson = path.join(ROOT, 'public/bot/import/vc-proposals/vc-proposals.json');
  const data = JSON.parse(fs.readFileSync(propJson, 'utf-8'));
  const art = data.items.find(x => x.id === idOrSlug || x.slug === idOrSlug);
  if (!art) throw new Error(`Черновик "${idOrSlug}" не найден в vc-proposals.json`);
  assertVcCompliant(art);

  const sess = loadVcSession();
  const covPath = path.join(ROOT, 'public/bot/import/vc-proposals', art.coverImage);
  const chartPath = path.join(ROOT, 'public/bot/import/vc-proposals', art.chartImage);

  const { browser, context } = await launchVcBrowser(sess);
  try {
    const page = await context.newPage();
    await page.goto('https://vc.ru/writing', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3000);

    async function uploadInBrowser(absFile) {
      if (!fs.existsSync(absFile)) return null;
      const b64 = fs.readFileSync(absFile).toString('base64');
      const name = path.basename(absFile);
      return page.evaluate(async ({ b64, name, tok }) => {
        const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        const fd = new FormData();
        fd.append('file', new Blob([bin], { type: 'image/jpeg' }), name);
        const headers = {};
        if (tok) headers['X-Device-Token'] = tok;
        const r = await fetch('https://api.vc.ru/v2.31/uploader/upload', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: fd,
        });
        const j = await r.json().catch(() => null);
        return j?.result?.[0] || null;
      }, { b64, name, tok: sess.token || '' });
    }

    const covUp = await uploadInBrowser(covPath);
    const chartUp = await uploadInBrowser(chartPath);
    const blocks = buildOsnovaBlocks(art, covUp, chartUp);

    const res = await page.evaluate(async ({ title, blocks, subsiteId, goLive, tok }) => {
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (tok) headers['X-Device-Token'] = tok;
      const payload = {
        entry: { title, blocks },
        is_published: goLive,
      };
      if (subsiteId > 0) payload.subsite_id = subsiteId;
      const r = await fetch('https://api.vc.ru/v2.31/editor', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
      });
      return { status: r.status, body: await r.json().catch(() => null) };
    }, { title: art.title, blocks, subsiteId: art.subsiteId || 0, goLive, tok: sess.token || '' });

    const shot = path.join(OUT_DIR, `vc-publish-${art.id}.png`);
    await page.screenshot({ path: shot });
    if (res.status < 200 || res.status >= 300 || !res.body?.result?.entry?.id) {
      throw new Error(`Ошибка сохранения на VC.ru (HTTP ${res.status}): ${res.body?.message || JSON.stringify(res.body)}`);
    }
    const entry = res.body.result.entry;
    console.log(JSON.stringify({
      ok: true,
      id: art.id,
      vc_entry_id: entry.id,
      url: entry.url || `https://vc.ru/${entry.id}`,
      mode: goLive ? 'published' : 'saved_as_vc_draft',
      screenshot: shot,
    }, null, 2));
  } finally {
    await browser.close();
  }
}

const [, , cmd, ...rest] = process.argv;
(async () => {
  if (cmd === 'check') await cmdCheck();
  else if (cmd === 'publish') await cmdPublish(rest[0], rest.includes('--live'));
  else console.log('Команды: check | publish <vc-1..vc-5> [--live]');
})().catch(err => {
  console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
  process.exit(1);
});
