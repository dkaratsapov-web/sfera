/* Боковая панель на узких экранах: открывается кнопкой и закрывается
   нажатием мимо неё или по Escape. На широких экранах скрипт ничего
   не делает — панель там видна всегда. */
(function () {
  var panel = document.getElementById('sfaPanel');
  var burger = document.getElementById('sfaBurger');
  var veil = document.getElementById('sfaVeil');
  if (!panel || !burger || !veil) return;

  function open(on) {
    panel.classList.toggle('is-open', on);
    veil.hidden = !on;
  }
  burger.addEventListener('click', function () { open(!panel.classList.contains('is-open')); });
  veil.addEventListener('click', function () { open(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });
  // Переход по разделу закрывает панель: иначе на телефоне она остаётся
  // поверх новой страницы на время загрузки.
  panel.addEventListener('click', function (e) {
    if (e.target.closest('a')) open(false);
  });
})();

/* ── Диалоги кабинета ──────────────────────────────────────────────────
   Браузерный confirm() показывает адрес сайта и кнопки операционной
   системы: человек видит предупреждение браузера, а не вопрос кабинета,
   и по нему не понять, что именно случится. Здесь то же самое, но своим
   видом и своими словами на кнопках — «Удалить», «Отправить», а не «ОК».

   Вызов не блокирующий, в отличие от confirm(): действие передаётся
   обработчиком, который сработает при подтверждении. */
(function () {
  var box = null, onYes = null, onNo = null;

  function close(yes) {
    if (!box) return;
    box.hidden = true;
    var y = onYes, n = onNo;
    onYes = onNo = null;
    if (yes && y) y();
    if (!yes && n) n();
  }

  function build() {
    box = document.createElement('div');
    box.className = 'sfd';
    box.hidden = true;
    box.innerHTML = '<div class="sfd__box" role="dialog" aria-modal="true">'
      + '<div class="sfd__t" id="sfdT"></div><div class="sfd__m" id="sfdM"></div>'
      + '<div class="sfd__a"><button type="button" class="sfd__btn" id="sfdNo">Отмена</button>'
      + '<button type="button" class="sfd__btn sfd__btn--yes" id="sfdYes">Да</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      if (e.target === box) close(false);           // клик мимо окна — отмена
      if (e.target.id === 'sfdNo') close(false);
      if (e.target.id === 'sfdYes') close(true);
    });
    document.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      if (e.key === 'Enter') { e.preventDefault(); close(true); }
    });
  }

  /**
   * sfConfirm('Удалить пост?', действие, { title, yes, no, danger })
   * Текст может быть в двух частях: 'Заголовок\n\nподробности'.
   */
  window.sfConfirm = function (message, yes, opts) {
    opts = opts || {};
    if (!box) build();
    var parts = String(message).split('\n\n');
    var head = opts.title || (parts.length > 1 ? parts.shift() : '');
    document.getElementById('sfdT').textContent = head || 'Подтвердите действие';
    document.getElementById('sfdM').textContent = parts.join('\n\n');
    var bYes = document.getElementById('sfdYes');
    bYes.textContent = opts.yes || 'Да';
    bYes.className = 'sfd__btn ' + (opts.danger ? 'sfd__btn--bad' : 'sfd__btn--yes');
    document.getElementById('sfdNo').textContent = opts.no || 'Отмена';
    onYes = yes || null;
    onNo = opts.cancel || null;
    box.hidden = false;
    bYes.focus();
  };

  /** Сообщение без выбора: одна кнопка, Escape и клик мимо закрывают. */
  window.sfAlert = function (message, opts) {
    opts = opts || {};
    if (!box) build();
    var parts = String(message).split('\n\n');
    var head = opts.title || (parts.length > 1 ? parts.shift() : '');
    document.getElementById('sfdT').textContent = head || 'Сообщение';
    document.getElementById('sfdM').textContent = parts.join('\n\n');
    var bYes = document.getElementById('sfdYes');
    bYes.textContent = opts.yes || 'Понятно';
    bYes.className = 'sfd__btn sfd__btn--yes';
    document.getElementById('sfdNo').style.display = 'none';
    onYes = opts.then || null;
    onNo = opts.then || null;
    box.hidden = false;
    bYes.focus();
    // Кнопка «Отмена» прячется только для этого окна — вернём её следующему.
    var back = function () { document.getElementById('sfdNo').style.display = ''; };
    setTimeout(function () {
      var o = onYes, c = onNo;
      onYes = function () { back(); if (o) o(); };
      onNo = function () { back(); if (c) c(); };
    }, 0);
  };
})();
