#!/usr/bin/env node
/**
 * Публикатор очереди контента: берёт согласованные карточки из content/plan/
 * и выкладывает их в Telegram и MAX.
 *
 * Карточка публикуется, когда совпали три условия:
 *   status: "Согласовано"          — согласование делает владелец в админке;
 *   platform: Telegram | MAX       — сайт выкладывается сборкой, не отсюда;
 *   дата выхода наступила          — publish_at, а если его нет — date.
 *
 * Без согласования не уходит ничего: молчание согласием не считается.
 * После публикации статус меняется на «Опубликовано», в карточку
 * записываются ссылка и время — коммит делает workflow.
 *
 * Запуск:
 *   node scripts/publish-queue.mjs --dry     разбор очереди без отправки
 *   node scripts/publish-queue.mjs           публикация
 *
 * Токены — только из переменных окружения, в репозитории их нет:
 *   TG_TOKEN, TG_CHANNEL        бот админом канала
 *   MAX_TOKEN, MAX_CHAT_ID      бот админом канала в MAX
 */

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const ROOT = process.cwd();
const DIR = join(ROOT, 'content', 'plan');
const DRY = process.argv.includes('--dry');

// Адреса вынесены, чтобы конвейер можно было прогнать на заглушке,
// не трогая живые каналы.
const TG_API = process.env.TG_API_BASE || 'https://api.telegram.org/bot';
// Адрес API — тот же, на котором работает бот: botapi.max.ru. Прежний
// platform-api2 остался от первых проб и не отвечает, то есть публикация
// в MAX молча не уходила бы.
const MAX_API = process.env.MAX_API_BASE || 'https://botapi.max.ru';

const TG_LIMIT = 4096;      // предел одного сообщения
const TG_CAPTION = 1024;    // предел подписи к фотографии

/* ── разбор карточки ────────────────────────────────────────────────────── */

function parse(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  let key = null;
  for (const line of m[1].split('\n')) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && key) {
      (meta[key] = Array.isArray(meta[key]) ? meta[key] : []).push(unquote(item[1]));
      continue;
    }
    const kv = /^([a-zA-Z_][\w]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    key = kv[1];
    meta[key] = kv[2] === '' || kv[2] === '[]' ? (kv[2] === '[]' ? [] : '') : unquote(kv[2]);
  }
  return { meta, body: m[2].trim() };
}

const unquote = (s) => String(s).trim().replace(/^["']|["']$/g, '');

/** Дата карточки: «01.10.2026» или «01.10.2026 10:30» → объект Date. */
function when(meta) {
  const raw = String(meta.publish_at || meta.date || '').trim();
  const m = /^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(raw);
  if (!m) return null;
  return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], (+(m[4] || 0)) - 3, +(m[5] || 0)));
}

/* ── подготовка текста ──────────────────────────────────────────────────── */

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Markdown карточки → HTML, который понимает Telegram. */
function toHtml(md) {
  return md
    .split('\n')
    .map((line) => {
      const h = /^#{2,4}\s+(.*)$/.exec(line);
      if (h) return '<b>' + esc(h[1]) + '</b>';
      return esc(line);
    })
    .join('\n')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>')
    .replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\n{3,}/g, '\n\n');
}

/** Текст без разметки — для площадок, которые её не принимают. */
const toPlain = (md) =>
  md.replace(/^#{1,6}\s+/gm, '').replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '$1 — $2').replace(/\n{3,}/g, '\n\n').trim();

/** Режет длинный текст по абзацам, не разрывая слова посередине. */
function chunks(text, limit) {
  const out = [];
  let buf = '';
  for (const para of text.split('\n\n')) {
    if ((buf + '\n\n' + para).trim().length > limit) {
      if (buf) out.push(buf.trim());
      buf = para.length > limit ? para.slice(0, limit) : para;
    } else {
      buf = buf ? buf + '\n\n' + para : para;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/* ── отправка ───────────────────────────────────────────────────────────── */

async function tgCall(method, payload, file) {
  const token = process.env.TG_TOKEN;
  let res;
  if (file) {
    const form = new FormData();
    for (const [k, v] of Object.entries(payload)) form.append(k, String(v));
    form.append('photo', new Blob([readFileSync(file)]), basename(file));
    res = await fetch(TG_API + token + '/' + method, { method: 'POST', body: form });
  } else {
    res = await fetch(TG_API + token + '/' + method, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error('Telegram: ' + (data.description || res.status));
  return data.result;
}

async function postTelegram(card) {
  const chat = card.meta.channel || process.env.TG_CHANNEL;
  if (!chat) throw new Error('не задан канал: TG_CHANNEL или поле channel в карточке');
  const html = toHtml(card.body);
  const photo = firstMedia(card);
  const parts = chunks(html, photo ? TG_CAPTION : TG_LIMIT);
  let first;

  if (photo) {
    first = await tgCall('sendPhoto',
      { chat_id: chat, caption: parts[0] || '', parse_mode: 'HTML' }, photo);
  } else {
    first = await tgCall('sendMessage',
      { chat_id: chat, text: parts[0], parse_mode: 'HTML', disable_web_page_preview: true });
  }
  for (const part of chunks(parts.slice(1).join('\n\n'), TG_LIMIT)) {
    await tgCall('sendMessage',
      { chat_id: chat, text: part, parse_mode: 'HTML', disable_web_page_preview: true });
  }
  const name = String(chat).replace(/^@/, '');
  return /^-?\d+$/.test(String(chat)) ? '' : 'https://t.me/' + name + '/' + first.message_id;
}

async function postMax(card) {
  const token = process.env.MAX_TOKEN;
  const chat = card.meta.channel || process.env.MAX_CHAT_ID;
  if (!chat) throw new Error('не задан канал: MAX_CHAT_ID или поле channel в карточке');
  // Картинки в MAX заливаются отдельной процедурой — пока отправляем текст.
  const text = toPlain(card.body);
  let id = '';
  for (const part of chunks(text, 4000)) {
    // Токен — заголовком: параметр access_token в адресе MAX отклоняет.
    const res = await fetch(MAX_API + '/messages?chat_id=' + encodeURIComponent(chat), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: token },
      body: JSON.stringify({ text: part }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error('MAX: ' + (data.message || data.error || res.status));
    id = data?.message?.body?.mid || id;
  }
  return id ? 'mid:' + id : '';
}

function firstMedia(card) {
  const list = Array.isArray(card.meta.creatives) ? card.meta.creatives : [];
  for (const rel of list) {
    const p = join(ROOT, String(rel).replace(/^\//, ''));
    if (existsSync(p)) return p;
  }
  return null;
}

/* ── запись результата обратно в карточку ───────────────────────────────── */

function setFields(raw, fields) {
  const m = /^(---\n)([\s\S]*?)(\n---\n?)([\s\S]*)$/.exec(raw);
  if (!m) return raw;
  const head = m[2].split('\n');
  for (const [key, value] of Object.entries(fields)) {
    const line = key + ': "' + String(value).replace(/"/g, "'") + '"';
    const i = head.findIndex((x) => x.startsWith(key + ':'));
    if (i >= 0) head[i] = line; else head.push(line);
  }
  return m[1] + head.join('\n') + m[3] + m[4];
}

/* ── разбор очереди ─────────────────────────────────────────────────────── */

const PLATFORMS = {
  Telegram: postTelegram,
  MAX: postMax,
};

function queue() {
  const now = Date.now();
  const out = [];
  for (const name of readdirSync(DIR).filter((f) => f.endsWith('.md'))) {
    const file = join(DIR, name);
    const raw = readFileSync(file, 'utf8');
    const { meta, body } = parse(raw);
    if (String(meta.status || '').trim() !== 'Согласовано') continue;
    const post = PLATFORMS[String(meta.platform || '').trim()];
    if (!post) continue;
    const at = when(meta);
    out.push({ file, name, raw, meta, body, at, post,
               due: at ? at.getTime() <= now : false });
  }
  return out.sort((a, b) => (a.at?.getTime() || 0) - (b.at?.getTime() || 0));
}

async function main() {
  if (!existsSync(DIR)) { console.log('Нет папки ' + DIR); return; }
  const all = queue();
  const due = all.filter((c) => c.due);

  console.log('Согласовано и ждёт выхода: ' + all.length + ', время пришло у ' + due.length);
  for (const c of all.filter((x) => !x.due)) {
    console.log('  ждёт  ' + fmtDate(c.at) + '  ' + c.meta.platform + '  ' + c.meta.title);
  }
  if (!due.length) { console.log('Публиковать нечего.'); return; }

  let ok = 0, fail = 0;
  for (const c of due) {
    const head = c.meta.platform + '  ' + c.meta.title;
    if (DRY) {
      const media = firstMedia(c);
      const parts = chunks(toHtml(c.body), media ? TG_CAPTION : TG_LIMIT);
      console.log('  [сухой прогон] ' + head
        + '\n      знаков: ' + c.body.length + ', частей: ' + parts.length
        + (media ? ', картинка: ' + basename(media) : ', без картинки')
        + '\n      ──── так это уйдёт ────\n'
        + parts[0].split('\n').map((x) => '      ' + x).join('\n'));
      continue;
    }
    try {
      const url = await c.post(c);
      const raw = setFields(c.raw, {
        status: 'Опубликовано',
        posted_at: new Date().toISOString().slice(0, 16).replace('T', ' '),
        ...(url ? { url } : {}),
      });
      writeFileSync(c.file, raw);
      console.log('  вышло  ' + head + (url ? '  ' + url : ''));
      ok++;
    } catch (e) {
      console.log('  ОШИБКА ' + head + ' — ' + e.message);
      fail++;
    }
  }
  if (!DRY) console.log('Опубликовано: ' + ok + ', с ошибкой: ' + fail);
  if (fail) process.exitCode = 1;
}

const fmtDate = (d) => (d ? d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'без даты');

main();
