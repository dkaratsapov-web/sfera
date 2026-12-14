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
  var msgs = [];           // [{role:'user'|'bot'|'manager', text, links}]
  var opened = false, busy = false, leadSent = false, wantContact = false;
  var el = {};

  // Диалог живёт на сервере под этим номером: по нему менеджер подключается
  // из Telegram, а итог уходит заявкой, даже если человек ушёл молча.
  var sid = null, mgrCalled = false, mgrJoined = false, pollTimer = null, lastMgrTs = 0;
  function sid_get() {
    try {
      var v = sessionStorage.getItem('sfera_chat_sid');
      if (v && /^[a-z0-9]{8,40}$/.test(v)) return v;
    } catch (e) {}
    var n = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).replace(/[^a-z0-9]/g, '');
    try { sessionStorage.setItem('sfera_chat_sid', n); } catch (e) {}
    return n;
  }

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
      sessionStorage.setItem(STORE, JSON.stringify({ t: Date.now(), msgs: msgs.slice(-14),
        lead: leadSent, mgr: mgrCalled, mts: lastMgrTs }));
    } catch (e) {}
  }
  function restore() {
    try {
      var s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (s && Date.now() - s.t < TTL && s.msgs && s.msgs.length) {
        msgs = s.msgs; leadSent = !!s.lead;
        mgrCalled = !!s.mgr; lastMgrTs = s.mts || 0;
        if (mgrCalled) pollStart();
      }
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
    var b = {};
    if (typeof window.sferaGetAttribution === 'function') {
      var a = window.sferaGetAttribution();
      for (var k in a) b[k] = a[k];
    } else {
      try {
        var uu = localStorage.getItem('lead_utm');
        if (uu) { var uo = JSON.parse(uu); for (var uk in uo) b[uk] = uo[uk]; }
        var cc = localStorage.getItem('lead_click_ids');
        if (cc) { var co = JSON.parse(cc); for (var ck in co) b[ck] = co[ck]; }
        var cid = localStorage.getItem('lead_ym_cid');
        if (cid) b.ym_client_id = cid;
      } catch (e) {}
    }
    b.sid = sid;
    b.page = location.pathname;
    if (!b.referrer) b.referrer = document.referrer || '';
    b.dialog = msgs.map(function (m) { return (m.role === 'user' ? 'Клиент: ' : 'Ассистент: ') + m.text; }).join('\n');
    return b;
  }

  /* ---------- отрисовка ---------- */
  function bubble(m) {
    var wrap = make('div', 'chat__msg chat__msg--' + (m.role === 'user' ? 'me' : 'bot'));
    if (m.role === 'manager') {
      wrap.className += ' chat__msg--mgr';
      wrap.appendChild(make('span', 'chat__who', 'Инженер'));
    }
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

  /* ---------- менеджер в диалоге ---------- */
  // Опрашиваем сервер, пока вкладка открыта: ответ из Telegram появляется
  // здесь через несколько секунд. Скрытая вкладка опрос не ведёт.
  // Состояние кнопки: вызван — ждём, ответил — на связи.
  function mgrState() {
    if (!el.mgr) return;
    if (mgrJoined) { el.mgr.textContent = 'Инженер на связи'; el.mgr.disabled = true; el.mgr.classList.add('chat__mgr--on'); }
    else if (mgrCalled) { el.mgr.textContent = 'Инженер вызван'; el.mgr.disabled = true; }
    else { el.mgr.textContent = 'Позвать инженера'; el.mgr.disabled = false; }
  }

  function pollStart() {
    if (pollTimer) return;
    pollTimer = setInterval(function () {
      if (document.hidden || !opened) return;
      post({ action: 'poll', sid: sid, since: lastMgrTs }, function (d) {
        if (d.joined) mgrJoined = true;
        if (d.messages && d.messages.length) {
          d.messages.forEach(function (m) {
            lastMgrTs = Math.max(lastMgrTs, m.ts || 0);
            msgs.push({ role: 'manager', text: m.text });
          });
          goal('chat_manager_reply');
          save(); render();
        }
        mgrState();
      }, function () {});
    }, 5000);
  }

  function callManager(btn) {
    if (mgrCalled) return;
    mgrCalled = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Зовём…'; }
    var b = ctx();
    b.action = 'manager';
    post(b, function (d) {
      msgs.push({ role: 'bot', text: d.text || 'Инженер приглашён в диалог.' });
      goal('chat_manager_call');
      save(); render();
      pollStart();
      mgrState();
    }, function () {
      mgrCalled = false;
      msgs.push({ role: 'bot', text: 'Не получилось подключить инженера онлайн. Оставьте телефон — перезвоним в рабочее время.' });
      wantContact = !leadSent;
      save(); render();
    });
  }

  // Уход со страницы: сервер закрывает диалог и отправляет его как заявку.
  // Закрытие вкладки поднимает и pagehide, и visibilitychange, поэтому шлём
  // ровно один раз: иначе на сервер уходили два запроса подряд.
  var closeSent = false;
  function closeBeacon() {
    if (closeSent || !sid || !msgs.length) return;
    closeSent = true;
    var body = JSON.stringify({ action: 'close', sid: sid });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(API, new Blob([body], { type: 'application/json' }));
        return;
      }
    } catch (e) {}
    try {
      var x = new XMLHttpRequest();
      x.open('POST', API, false);
      x.setRequestHeader('Content-Type', 'application/json');
      x.send(body);
    } catch (e) {}
  }

  /* ---------- телефон: только цифры и формат +7 ---------- */
  // Основную маску держит main.js — берём её, чтобы правило было одно.
  // Своя копия нужна на случай, если main.js ещё не догрузился.
  function maskTel(input) {
    if (typeof window.sferaMaskPhone === 'function') { window.sferaMaskPhone(input); return; }
    var prev = '';
    input.addEventListener('input', function (e) {
      if (input.setCustomValidity) input.setCustomValidity('');
      var d = input.value.replace(/\D/g, '');
      var isDelete = e && typeof e.inputType === 'string' && e.inputType.indexOf('delete') === 0;
      if (isDelete && d.length === prev.length && d.length > 0) d = d.slice(0, -1);
      if (d) {
        if (d[0] === '8') d = '7' + d.slice(1);
        if (d[0] !== '7') d = '7' + d;
        d = d.slice(0, 11);
      }
      var out = '';
      if (d.length) {
        out = '+7';
        if (d.length > 1) out += ' (' + d.slice(1, 4);
        if (d.length >= 4) out += ') ' + d.slice(4, 7);
        if (d.length >= 7) out += '-' + d.slice(7, 9);
        if (d.length >= 9) out += '-' + d.slice(9, 11);
      }
      input.value = out;
      prev = d;
    });
    // Буквы не должны попадать в поле даже до срабатывания маски
    input.addEventListener('keypress', function (e) {
      if (e.key && e.key.length === 1 && !/[0-9+]/.test(e.key)) e.preventDefault();
    });
    input.addEventListener('paste', function (e) {
      var t = (e.clipboardData || window.clipboardData);
      if (!t) return;
      var v = t.getData('text') || '';
      if (/[^\d\s()+\-]/.test(v)) e.preventDefault();
    });
  }

  /* ---------- мини-форма контакта ---------- */
  function form() {
    var f = make('form', 'chat__lead');
    f.appendChild(make('div', 'chat__lead-t', cfg && cfg.contactPrompt ? cfg.contactPrompt : 'Оставьте телефон — перезвоним.'));
    var name = make('input', 'chat__inp'); name.type = 'text'; name.name = 'name'; name.placeholder = 'Имя'; name.autocomplete = 'name';
    var tel = make('input', 'chat__inp'); tel.type = 'tel'; tel.name = 'phone'; tel.placeholder = '+7 (___) ___-__-__'; tel.required = true; tel.autocomplete = 'tel';
    tel.inputMode = 'tel';
    tel.maxLength = 18;
    maskTel(tel);
    var cad = make('input', 'chat__inp'); cad.type = 'text'; cad.name = 'cadastral'; cad.placeholder = 'Кадастровый № или объект (если есть)';
    var hp = make('input'); hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true'); hp.className = 'chat__hp';
    var btn = make('button', 'btn btn--primary chat__send-lead', 'Получить расчёт и разбор'); btn.type = 'submit';
    var ok = make('label', 'chat__consent');
    var box = make('input'); box.type = 'checkbox'; box.required = true; box.checked = false;
    var sp = make('span');
    sp.innerHTML = 'Согласен на <a href="/soglasie-na-obrabotku-personalnyh-dannyh/" target="_blank" rel="noopener">обработку персональных данных</a>';
    ok.appendChild(box); ok.appendChild(sp);
    f.appendChild(name); f.appendChild(tel); f.appendChild(cad); f.appendChild(hp); f.appendChild(btn); f.appendChild(ok);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var validPhone = window.sferaValidateRuPhone
        ? window.sferaValidateRuPhone(tel.value)
        : (tel.value.replace(/\D/g, '').length >= 11);
      if (!validPhone) {
        tel.focus();
        if (tel.setCustomValidity) { tel.setCustomValidity('Введите корректный российский номер телефона'); tel.reportValidity(); }
        return;
      }
      if (tel.setCustomValidity) tel.setCustomValidity('');
      btn.disabled = true; btn.textContent = 'Отправляем…';
      var b = ctx();
      var sig = window.sferaGetSignals ? window.sferaGetSignals(f) : null;
      if (sig) {
        b.signals = sig;
        if (sig.screen) b.screen = sig.screen;
        if (sig.entryPage) b.entry_page = sig.entryPage;
      }
      var hpTriggered = Boolean(hp.value && hp.value.trim() !== '');
      b.action = 'lead'; b.name = name.value; b.phone = tel.value; if (cad.value) b.cadastral = cad.value; b.website = hp.value;
      post(b, function (d) {
        leadSent = true; wantContact = false;
        msgs.push({ role: 'bot', text: d.text || 'Заявка принята, спасибо.' });
        if (!hpTriggered && d.tracked !== false) goal('chat_lead');
        save(); render();
      }, function () {
        btn.disabled = false; btn.textContent = 'Получить расчёт и разбор';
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
    el.mgr = make('button', 'chat__mgr', 'Позвать инженера');
    el.mgr.type = 'button';
    el.mgr.title = 'Ответит живой человек прямо здесь';
    el.mgr.addEventListener('click', function () { callManager(el.mgr); });
    head.appendChild(ttl); head.appendChild(el.mgr); head.appendChild(close);

    el.body = make('div', 'chat__body');

    var foot = make('form', 'chat__foot');
    el.input = make('input', 'chat__field');
    el.input.type = 'text'; el.input.placeholder = 'Напишите вопрос, площадь объекта или кадастровый №…'; el.input.maxLength = 600;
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
      mgrState();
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
    sid = sid_get();
    restore();
    post({ action: 'init' }, function (d) {
      cfg = d;
      launcher();
    }, function () { /* сервер не отвечает — кнопку не показываем, формы на сайте работают как обычно */ });

    // Итог диалога уходит менеджеру, даже если человек просто закрыл вкладку.
    window.addEventListener('pagehide', closeBeacon);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) closeBeacon();
    });
  }

  if (document.readyState === 'complete') init();
  else window.addEventListener('load', function () { setTimeout(init, 800); });
})();
