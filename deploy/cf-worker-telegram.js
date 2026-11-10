// Пересылка запросов в Telegram Bot API.
//
// Зачем. Хостинг сайта (reg.ru) закрыл api.telegram.org: соединение с
// сервера отваливается по таймауту, и заявки с форм в Telegram не
// уходили. Этот воркер стоит посередине: сайт обращается к нему, он —
// к Telegram. Cloudflare с сервера доступен, проверено.
//
// Как ставить — docs/telegram-proxy.md.
//
// Своим его делает первый кусок пути: без него воркер отвечает 404 и
// посторонние не смогут гонять через него свои запросы. Токен бота
// через воркер проходит, но не хранится в нём и в журналы не пишется.
const SECRET = 'ЗАМЕНИТЬ-НА-СВОЙ';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);

    if (parts[0] !== SECRET) {
      return new Response('Not found', { status: 404 });
    }

    // Остаток пути уходит в Telegram как есть: и sendMessage, и
    // sendDocument с составным телом, и getMe для проверки.
    const path = '/' + parts.slice(1).join('/');
    const target = 'https://api.telegram.org' + path + url.search;

    // Из заголовков берём только тип содержимого: в составном запросе
    // в нём граница частей, без неё Telegram не разберёт файл.
    const headers = {};
    const ct = request.headers.get('content-type');
    if (ct) headers['content-type'] = ct;

    const method = request.method;
    const body = (method === 'GET' || method === 'HEAD') ? undefined : request.body;

    try {
      const resp = await fetch(target, { method, headers, body });
      return new Response(resp.body, {
        status: resp.status,
        headers: { 'content-type': resp.headers.get('content-type') || 'application/json' },
      });
    } catch (e) {
      // Отвечаем не 200, чтобы сайт понял: не ушло — и положил заявку
      // в очередь, откуда её заберёт запасной путь через GitHub.
      return new Response(JSON.stringify({ ok: false, description: 'proxy error' }), {
        status: 502,
        headers: { 'content-type': 'application/json' },
      });
    }
  },
};
