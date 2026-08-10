#!/usr/bin/env node
/**
 * Отправка страниц в IndexNow — протокол мгновенного уведомления поисковиков
 * об изменениях. Его поддерживают Яндекс и Bing: страницы попадают в очередь
 * на обход быстрее, чем при обычном ожидании краулера.
 *
 * Как это работает:
 *   1. В корне сайта лежит файл-ключ /<KEY>.txt, внутри которого тот же ключ
 *      (public/41050cd4cfa2f470580c71150623813b.txt) — так поисковик убеждается,
 *      что запрос отправил владелец сайта.
 *   2. Скрипт берёт список URL и отправляет его на api.indexnow.org.
 *
 * ВАЖНО: сначала задеплойте сайт (файл-ключ должен быть доступен по адресу
 * https://проектирование-под-ключ.рф/<KEY>.txt), и только потом запускайте.
 *
 * Использование:
 *   npm run build                     # чтобы появился out/sitemap.xml
 *   node scripts/indexnow.mjs         # отправить все URL из sitemap
 *   node scripts/indexnow.mjs /articles/inzhenernye-izyskaniya/ /articles/
 *                                     # отправить только указанные страницы
 *   node scripts/indexnow.mjs --dry   # показать список, ничего не отправляя
 */

import fs from 'fs';
import path from 'path';

const HOST = 'проектирование-под-ключ.рф';
const KEY = '41050cd4cfa2f470580c71150623813b';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const SITEMAP = path.join(process.cwd(), 'out', 'sitemap.xml');

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const explicit = args.filter((a) => !a.startsWith('--'));

function urlsFromSitemap() {
  if (!fs.existsSync(SITEMAP)) {
    console.error('Нет ' + SITEMAP + '. Сначала выполните: npm run build');
    process.exit(1);
  }
  const xml = fs.readFileSync(SITEMAP, 'utf8');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

const urlList = explicit.length
  ? explicit.map((u) => (u.startsWith('http') ? u : 'https://' + HOST + (u.startsWith('/') ? u : '/' + u)))
  : urlsFromSitemap();

if (!urlList.length) {
  console.error('Список URL пуст.');
  process.exit(1);
}

console.log('Страниц к отправке: ' + urlList.length);
urlList.forEach((u) => console.log('  ' + u));

if (dry) {
  console.log('\n--dry: ничего не отправлено.');
  process.exit(0);
}

const body = { host: HOST, key: KEY, keyLocation: 'https://' + HOST + '/' + KEY + '.txt', urlList };

const res = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body)
});

const text = await res.text();
console.log('\nОтвет IndexNow: ' + res.status + (text ? ' ' + text : ''));
if (res.status === 200 || res.status === 202) {
  console.log('Принято. Обход происходит не мгновенно — обычно от нескольких часов до суток.');
} else if (res.status === 403) {
  console.log('Ключ не найден или не совпадает. Проверьте, что https://' + HOST + '/' + KEY + '.txt отдаёт ' + KEY);
} else if (res.status === 422) {
  console.log('URL не соответствуют указанному хосту либо ключ неверен.');
} else if (res.status === 429) {
  console.log('Слишком много запросов — повторите позже.');
}
