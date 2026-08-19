/* Чат-ассистент сайта «Сфера».
   Отвечает по материалам сайта (сервер: /chat.php → YandexGPT) и принимает контакт.
   Вся разметка создаётся здесь: на страницах виджета нет — ни лишних байт, ни сдвигов вёрстки.
   Ключей и текстов ассистента в браузере нет, они приходят с сервера. */
(function () {
  'use strict';

  var API = '/chat.php';
  var YM_ID = 110089691;
  var STORE = 'sfera_chat_v1';
  var TTL = 12 * 60 * 60 * 1000;   // историю храним полсуток

  var cfg = null;          // приветствие, быстрые вопросы, дисклеймер — с сервера
  var msgs = [];           // [{role:'user'|'bot', text, links}]
  var opened = false, busy = false, leadSent = false, wantContact = false;
  var el = {};

  function goal(name) { try { if (window.ym) ym(YM_ID, 'reachGoal', name); } catch (e) {} }

  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- хранение истории между страницами ---------- */
  function save() {
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ t: Date.now(), msgs: msgs.slice(-14), lead: leadSent }));
    } catch (e) {}
  }
  function restore() {
    try {
      var s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (s && Date.now() - s.t < TTL && s.msgs && s.msgs.length) { msgs = s.msgs; leadSent = !!s.lead; }
    } catch (e) {}
  }

  /* ---------- запросы ---------- */
  function post(body, done, fail) {
    var x = new XMLHttpRequest();
    x.open('POST', API, true);
    x.setRequestHeader('Content-Type', 'application/json');
    x.timeout = 30000;
    x.onload = function () {
      var d = null;
      try { d = JSON.parse(x.responseText); } catch (e) {}
      if (d && d.ok) done(d); else fail(d);
    };
    x.onerror = x.ontimeout = function () { fail(null); };
    x.send(JSON.stringify(body));
  }

  function ctx() {
    return {
      page: location.pathname,
      referrer: document.referrer || '',
      dialog: msgs.map(function (m) { return (m.role === 'user' ? 'Клиент: ' : 'Ассистент: ') + m.text; }).join('\n')
    };
  }

  /* ---------- отрисовка ---------- */
  function bubble(m) {
    var wrap = make('div', 'chat__msg chat__msg--' + (m.role === 'user' ? 'me' : 'bot'));
    wrap.appendChild(make('div', 'chat__bubble', m.text));
    if (m.links && m.links.length) {
      var ls = make('div', 'chat__links');
      ls.appendChild(make('b', null, 'Подробнее'));
      m.links.forEach(function (l) {
        if (!l.url || l.url.charAt(0) !== '/') return;      // только внутренние адреса
        var a = make('a', 'chat__link', l.title || l.url);
        a.href = l.url;
        ls.appendChild(a);
      });
      if (ls.childNodes.length > 1) wrap.appendChild(ls);
    }
    return wrap;
  }

  function scroll() { el.body.scrollTop = el.body.scrollHeight; }

  function render() {
    el.body.innerHTML = '';
    msgs.forEach(function (m) { el.body.appendChild(bubble(m)); });
    if (!msgs.length && cfg) {
      el.body.appendChild(bubble({ role: 'bot', text: cfg.greeting }));
      var q = make('div', 'chat__quick');
      (cfg.quick || []).forEach(function (t) {
        var b = make('button', 'chat__chip', t);
        b.type = 'button';
        b.addEventListener('click', function () { send(t); });
        q.appendChild(b);
      });
      el.body.appendChild(q);
    }
    if (busy) {
      var d = make('div', 'chat__msg chat__msg--bot');
      d.appendChild(make('div', 'chat__bubble chat__typing')).innerHTML = '<i></i><i></i><i></i>';
      el.body.appendChild(d);
    }
    if (wantContact && !leadSent) el.body.appendChild(form());
    scroll();
  }

  /* ---------- мини-форма контакта ---------- */
  function form() {
    var f = make('form', 'chat__lead');
    f.appendChild(make('div', 'chat__lead-t', cfg && cfg.contactPrompt ? cfg.contactPrompt : 'Оставьте телефон — перезвоним.'));
    var name = make('input', 'chat__inp'); name.type = 'text'; name.name = 'name'; name.placeholder = 'Имя'; name.autocomplete = 'name';
    var tel = make('input', 'chat__inp'); tel.type = 'tel'; tel.name = 'phone'; tel.placeholder = '+7 (___) ___-__-__'; tel.required = true; tel.autocomplete = 'tel';
    var hp = make('input'); hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.className = 'chat__hp';
    var btn = make('button', 'btn btn--primary chat__send-lead', 'Жду звонка'); btn.type = 'submit';
    var ok = make('label', 'chat__consent');
    var box = make('input'); box.type = 'checkbox'; box.required = true; box.checked = true;
    var sp = make('span');
    sp.innerHTML = 'Согласен на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a>';
    ok.appendChild(box); ok.appendChild(sp);
    f.appendChild(name); f.appendChild(tel); f.appendChild(hp); f.appendChild(btn); f.appendChild(ok);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!tel.value.replace(/\D/g, '') || tel.value.replace(/\D/g, '').length < 10) { tel.focus(); return; }
      btn.disabled = true; btn.textContent = 'Отправляем…';
      var b = ctx();
      b.action = 'lead'; b.name = name.value; b.phone = tel.value; b.website = hp.value;
      post(b, function (d) {
        leadSent = true; wantContact = false;
        msgs.push({ role: 'bot', text: d.text || 'Заявка принята, спасибо.' });
        goal('chat_lead'); save(); render();
      }, function () {
        btn.disabled = false; btn.textContent = 'Жду звонка';
        f.appendChild(make('div', 'chat__err', 'Не отправилось. Позвоните или напишите в мессенджер — кнопки справа.'));
      });
    });
    return f;
  }

  /* ---------- отправка вопроса ---------- */
  function send(text) {
    text = (text || '').trim();
    if (!text || busy) return;
    msgs.push({ role: 'user', text: text.slice(0, 600) });
    el.input.value = '';
    busy = true; wantContact = false;
    goal('chat_message');
    save(); render();
    var b = ctx();
    b.action = 'ask';
    b.messages = msgs.slice(-8).map(function (m) { return { role: m.role, text: m.text }; });
    post(b, function (d) {
      busy = false;
      msgs.push({ role: 'bot', text: d.text, links: d.links || [] });
      if (d.mode === 'lead') { leadSent = true; goal('chat_lead'); }
      wantContact = !!d.ask_contact && !leadSent;
      save(); render();
    }, function (d) {
      busy = false;
      msgs.push({ role: 'bot', text: d && d.error === 'fast'
        ? 'Секунду — я ещё думаю над прошлым вопросом.'
        : 'Связь с ассистентом сейчас недоступна. Оставьте телефон — инженер перезвонит, или напишите в мессенджер.' });
      if (!(d && d.error === 'fast')) wantContact = !leadSent;
      render();
    });
  }

  /* ---------- панель ---------- */
  function build() {
    var p = make('div', 'chat');
    p.id = 'sfera-chat';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Чат с ассистентом проектной компании «Сфера»');
    p.hidden = true;

    var head = make('div', 'chat__head');
    var ttl = make('div', 'chat__ttl');
    ttl.appendChild(make('b', null, (cfg && cfg.bot && cfg.bot.name) || 'Ассистент «Сферы»'));
    ttl.appendChild(make('span', null, (cfg && cfg.bot && cfg.bot.subtitle) || ''));
    var close = make('button', 'chat__x'); close.type = 'button'; close.setAttribute('aria-label', 'Закрыть чат');
    close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    close.addEventListener('click', toggle);
    head.appendChild(ttl); head.appendChild(close);

    el.body = make('div', 'chat__body');

    var foot = make('form', 'chat__foot');
    el.input = make('input', 'chat__field');
    el.input.type = 'text'; el.input.placeholder = 'Ваш вопрос…'; el.input.maxLength = 600;
    el.input.setAttribute('aria-label', 'Вопрос ассистенту');
    var go = make('button', 'chat__go'); go.type = 'submit'; go.setAttribute('aria-label', 'Отправить');
    go.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12 2-12 2z"/></svg>';
    foot.appendChild(el.input); foot.appendChild(go);
    foot.addEventListener('submit', function (e) { e.preventDefault(); send(el.input.value); });

    var note = make('div', 'chat__note', (cfg && cfg.disclaimer) || '');

    p.appendChild(head); p.appendChild(el.body); p.appendChild(foot); p.appendChild(note);
    document.body.appendChild(p);
    el.panel = p;
  }

  function toggle() {
    if (!el.panel) return;
    opened = !opened;
    el.panel.hidden = !opened;
    el.launch.classList.toggle('chat-fab--on', opened);
    el.launch.setAttribute('aria-expanded', opened ? 'true' : 'false');
    document.documentElement.classList.toggle('chat-open', opened);
    if (opened) {
      goal('chat_open');
      render();
      if (window.matchMedia('(min-width:700px)').matches) el.input.focus();
    }
  }

  function launcher() {
    var b = make('button', 'chat-fab');
    b.type = 'button';
    b.setAttribute('aria-label', 'Задать вопрос ассистенту');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML =
      '<span class="chat-fab__ic"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      '<path d="M12 3C6.9 3 2.8 6.4 2.8 10.6c0 2.3 1.2 4.3 3.1 5.7-.1 1-.6 2.4-1.5 3.4 1.7-.2 3.4-.9 4.6-1.7.9.2 1.9.3 3 .3 5.1 0 9.2-3.4 9.2-7.7S17.1 3 12 3z"/></svg></span>' +
      '<span class="chat-fab__lbl">Задать вопрос</span>';
    b.addEventListener('click', function () { if (!el.panel) build(); toggle(); });
    document.body.appendChild(b);
    el.launch = b;
    dodgeCookie();
  }

  /* На узких экранах плашка про cookie лежит внизу во всю ширину — пока она
     видна, поднимаем кнопку чата над ней, а после закрытия возвращаем на место. */
  function dodgeCookie() {
    var c = document.querySelector('.cookie-banner');
    var h = (c && !c.classList.contains('is-hide') && c.offsetHeight) ? c.offsetHeight + 10 : 0;
    // На широком экране плашка стоит по центру: кнопку она не задевает, а панель — да.
    var left = h ? c.getBoundingClientRect().left : 1e4;
    document.documentElement.style.setProperty('--chat-lift', left < 410 ? h + 'px' : '0px');
    document.documentElement.style.setProperty('--fab-lift', left < 210 ? h + 'px' : '0px');
    if (c && !c.__chatWatch) {
      c.__chatWatch = 1;
      try { new MutationObserver(dodgeCookie).observe(c, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    }
  }
  window.addEventListener('resize', function () { dodgeCookie(); });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && opened) toggle(); });
  try { new MutationObserver(function () { dodgeCookie(); }).observe(document.body, { childList: true }); } catch (e) {}

  /* ---------- старт ---------- */
  function init() {
    restore();
    post({ action: 'init' }, function (d) {
      cfg = d;
      launcher();
    }, function () { /* сервер не отвечает — кнопку не показываем, формы на сайте работают как обычно */ });
  }

  if (document.readyState === 'complete') init();
  else window.addEventListener('load', function () { setTimeout(init, 800); });
})();
