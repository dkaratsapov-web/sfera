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
