/* Paid traffic (Yandex.Direct / CPC): hide social distractions (Telegram/Dzen) */
(function () {
  try {
    var sp = new URLSearchParams(location.search);
    var med = (sp.get('utm_medium') || '').toLowerCase();
    var isPaidHit = med === 'cpc' || med === 'ppc' || med === 'cpm' || sp.has('yclid') || sp.has('gclid');
    if (isPaidHit) sessionStorage.setItem('sfera_is_cpc', '1');
    if (isPaidHit || sessionStorage.getItem('sfera_is_cpc') === '1') {
      document.documentElement.classList.add('is-cpc');
    }
  } catch (e) {}
})();

/* ============================================================
   СФЕРА — интерактив лендинга
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Cookie-уведомление (152-ФЗ) ---------- */
  var IS_MODAL_FRAME = document.documentElement.classList.contains('is-modal') || location.search.indexOf('modal=1') > -1;
  if (IS_MODAL_FRAME) document.documentElement.classList.add('is-modal');
  try {
    if (!IS_MODAL_FRAME && !localStorage.getItem('cookie_ok')) {
      var cb = document.createElement('div');
      cb.className = 'cookie-banner';
      cb.innerHTML = '<p class="cookie-banner__text">Мы используем файлы cookie и сервисы аналитики (Яндекс.Метрика), ' +
        'чтобы сайт работал корректно и удобно. Продолжая пользоваться сайтом, вы соглашаетесь с их использованием. ' +
        'Подробнее — в <a href="/politika-konfidencialnosti/">Политике конфиденциальности</a>.</p>' +
        '<button type="button" class="cookie-banner__btn">Принять</button>';
      var show = function () {
        document.body.appendChild(cb);
        document.body.classList.add('has-cookie');
        cb.querySelector('.cookie-banner__btn').addEventListener('click', function () {
          try { localStorage.setItem('cookie_ok', '1'); } catch (e) {}
          document.body.classList.remove('has-cookie');
          cb.classList.add('is-hide');
          setTimeout(function () { if (cb.parentNode) cb.parentNode.removeChild(cb); }, 300);
        });
      };
      if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
    }
  } catch (e) {}

  /* ---------- Mobile nav ---------- */
  var burger = document.getElementById('burger');
  var nav = document.getElementById('nav');
  if (burger && nav) {
    // Пока меню открыто, страница под ним не должна прокручиваться:
    // иначе подложка уезжает, а панель остаётся висеть.
    function setNav(open) {
      nav.classList.toggle('is-open', open);
      burger.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.classList.toggle('nav-lock', open);
    }
    burger.addEventListener('click', function () { setNav(!nav.classList.contains('is-open')); });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setNav(false);
    });
    // Клик по подложке и Esc закрывают меню
    document.addEventListener('click', function (e) {
      if (!nav.classList.contains('is-open')) return;
      if (nav.contains(e.target) || burger.contains(e.target)) return;
      setNav(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) setNav(false);
    });
  }

  /* ---------- Quiz modal ---------- */
  var quizModal = document.getElementById('quizModal');
  var quizSized = false;
  function equalizeQuiz() {
    if (!quizModal) return;
    var steps = quizModal.querySelectorAll('.quiz__step');
    var max = 0;
    steps.forEach(function (s) {
      var prevDisplay = s.style.display;
      s.style.visibility = 'hidden'; s.style.position = 'absolute'; s.style.display = 'block'; s.style.width = '100%';
      if (s.offsetHeight > max) max = s.offsetHeight;
      s.style.visibility = ''; s.style.position = ''; s.style.display = prevDisplay; s.style.width = '';
    });
    if (max) steps.forEach(function (s) { s.style.minHeight = max + 'px'; });
  }
  function openQuiz() {
    if (!quizModal) return;
    quizModal.hidden = false;
    document.body.classList.add('modal-open');
    if (nav) nav.classList.remove('is-open');
    if (burger) burger.classList.remove('is-open');
    if (!quizSized) { quizSized = true; setTimeout(equalizeQuiz, 30); }
  }
  function closeQuiz() {
    if (!quizModal) return;
    quizModal.hidden = true;
    document.body.classList.remove('modal-open');
  }
  document.querySelectorAll('[data-quiz-open]').forEach(function (b) {
    b.addEventListener('click', function (e) { e.preventDefault(); openQuiz(); });
  });
  document.querySelectorAll('[data-quiz-close]').forEach(function (b) {
    b.addEventListener('click', closeQuiz);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && quizModal && !quizModal.hidden) closeQuiz();
  });

  /* ---------- Lead modal («Оставить заявку») ---------- */
  var leadModal = document.getElementById('leadModal');
  var leadTitleEl = leadModal ? leadModal.querySelector('.lead-modal__title') : null;
  var leadSubEl = leadModal ? leadModal.querySelector('.lead-modal__sub') : null;
  var leadTitleDefault = leadTitleEl ? leadTitleEl.textContent : '';
  var leadSubDefault = leadSubEl ? leadSubEl.textContent : '';
  function openLead(title, sub) {
    if (!leadModal) return;
    if (leadTitleEl) leadTitleEl.textContent = title || leadTitleDefault;
    if (leadSubEl) leadSubEl.textContent = sub || leadSubDefault;
    leadModal.hidden = false;
    document.body.classList.add('modal-open');
    if (nav) nav.classList.remove('is-open');
    if (burger) burger.classList.remove('is-open');
  }
  function closeLead() { if (leadModal) { leadModal.hidden = true; document.body.classList.remove('modal-open'); var lf = leadModal.querySelector('form[data-form]'); if (lf) lf.setAttribute('data-form', 'lead'); } }

  /* ---------- Ловец лидов: временно отключён (легко вернуть) ---------- */
  document.querySelectorAll('[data-lead-open]').forEach(function (b) {
    function fire(e) { e.preventDefault(); openLead(b.getAttribute('data-lead-title'), b.getAttribute('data-lead-sub')); }
    b.addEventListener('click', fire);
    if (b.tagName !== 'BUTTON' && b.tagName !== 'A') {
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') fire(e); });
    }
  });
  document.querySelectorAll('[data-lead-close]').forEach(function (b) { b.addEventListener('click', closeLead); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && leadModal && !leadModal.hidden) closeLead(); });

  /* ---------- Swipe hints (mobile horizontal scrollers) ---------- */
  [['.types', '.types__hint'], ['.services', '.services__hint'], ['.projects', '.projects__hint'], ['.stages', '.stages__hint']].forEach(function (p) {
    var sc = document.querySelector(p[0]), hi = document.querySelector(p[1]);
    if (sc && hi) sc.addEventListener('scroll', function () { hi.classList.add('is-hidden'); }, { once: true, passive: true });
  });

  /* ---------- Pause hero animations when offscreen (perf) ---------- */
  var heroEl = document.querySelector('.hero');
  if (heroEl && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      heroEl.classList.toggle('hero--paused', !es[0].isIntersecting);
    }, { threshold: 0 }).observe(heroEl);
  }

  /* ---------- Case modal (портфолио) ---------- */
  var caseModal = document.getElementById('caseModal');
  function openCase(card) {
    if (!caseModal) return;
    var media = document.getElementById('caseMedia');
    var g1 = card.getAttribute('data-g1') || '#3a47ff';
    var g2 = card.getAttribute('data-g2') || '#7c4dff';
    var img = card.getAttribute('data-img') || '';
    var titleEl = card.querySelector('h3');
    var full = card.querySelector('.project__full');
    var tagEl = card.querySelector('.project__tag');
    media.style.setProperty('--g1', g1);
    media.style.setProperty('--g2', g2);
    // Пока фотосъёмка объекта не готова, показываем ту же подпись, что и на карточке,
    // иначе наверху окна висит пустая заливка.
    if (img) {
      media.classList.remove('project__img--soon');
      media.innerHTML = '<img src="' + img + '" alt="" onerror="this.style.display=\'none\'">';
    } else {
      media.classList.add('project__img--soon');
      media.innerHTML = '<span>Фотосъёмка объекта готовится</span>';
    }
    var caseTag = document.getElementById('caseTag');
    caseTag.textContent = tagEl ? tagEl.textContent : '';
    caseTag.style.display = tagEl ? 'inline-block' : 'none';
    document.getElementById('caseTitle').textContent = titleEl ? titleEl.textContent : '';
    document.getElementById('caseBody').innerHTML = full ? full.innerHTML : '';
    caseModal.scrollTop = 0;
    caseModal.hidden = false;
    document.body.classList.add('modal-open');
  }
  function closeCase() {
    if (caseModal) { caseModal.hidden = true; document.body.classList.remove('modal-open'); }
  }
  document.querySelectorAll('[data-case-open]').forEach(function (card) {
    card.addEventListener('click', function () { openCase(card); });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCase(card); }
    });
  });
  document.querySelectorAll('[data-case-close]').forEach(function (b) { b.addEventListener('click', closeCase); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && caseModal && !caseModal.hidden) closeCase(); });

  /* ---------- Документы (PDF) во всплывающем окне, а не в новой вкладке ---------- */
  var docModal = document.getElementById('docModal');
  var docImg = document.getElementById('docImg');
  var docBody = docModal ? docModal.querySelector('.doc-modal__body') : null;
  function openDoc(imgSrc, title) {
    if (!docModal || !docImg) return;
    docImg.src = imgSrc || '';
    docImg.alt = title || 'Документ';
    var t = document.getElementById('docTitle');
    if (t) t.textContent = title || 'Документ';
    if (docBody) docBody.scrollTop = 0;
    docModal.hidden = false;
    document.body.classList.add('modal-open');
  }
  function closeDoc() {
    if (!docModal) return;
    docModal.hidden = true;
    document.body.classList.remove('modal-open');
  }
  document.querySelectorAll('[data-doc]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      openDoc(a.getAttribute('data-doc-img') || a.getAttribute('data-doc'), a.getAttribute('data-doc-title') || 'Документ');
    });
  });
  document.querySelectorAll('[data-doc-close]').forEach(function (b) { b.addEventListener('click', closeDoc); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && docModal && !docModal.hidden) closeDoc(); });

  /* ---------- Projects map (Яндекс.Карты, ленивая загрузка для производительности) ---------- */
  var mapEl = document.getElementById('projectsMap');
  if (mapEl) {
var points = [
      { lat: 56.25169, lng: 34.34875, t: "Магазин / торговый объект", a: "Тверская область, г. Ржев, ул. Краностроителей" },
      { lat: 56.19584, lng: 36.96656, t: "Офисное здание", a: "Московская область, г. Солнечногорск, ул. Краснофлотская" },
      { lat: 56.18872, lng: 36.80567, t: "Магазин / торговый объект", a: "Московская область, г.о. Солнечногорск, д. Кривцово" },
      { lat: 55.37628, lng: 39.05029, t: "Магазин / торговый объект", a: "Московская область, г.о. Егорьевск, г. Егорьевск, ул. Крестьянская" },
      { lat: 57.25197, lng: 37.86294, t: "Магазин / торговый объект", a: "Тверская область, г. Калязин, ул. Коминтерна" },
      { lat: 56.0744, lng: 37.05311, t: "Склад", a: "Московская область, г.о. Солнечногорск, д.п. Поварово, мкр. Поваровка, уч. 12/1" },
      { lat: 56.84899, lng: 35.93285, t: "Производственное здание", a: "Тверская область, г. Тверь, ул. Индустриальная" },
      { lat: 56.06333, lng: 37.19257, t: "Производственное здание", a: "Московская область, г.о. Солнечногорск, д. Хоругвино" },
      { lat: 56.31351, lng: 37.44747, t: "Склад", a: "Московская область, Дмитровский г.о., вблизи д. Рождествено" },
      { lat: 55.98450, lng: 36.82600, t: "Магазин 1 008 м² (РНС)", a: "Московская область, м.о. Истра, д. Бужарово" },
      { lat: 56.34850, lng: 37.53550, t: "Здание бытового обслуживания 1 382 м² (РНС)", a: "Московская область, г. Дмитров, ул. Космонавтов" },


      { lat: 56.32142, lng: 36.73581, t: "Склад", a: "Московская область, г.о. Клин, г. Клин, Волоколамское ш., уч. 1, стр. 7" },
      { lat: 55.80125, lng: 37.93509, t: "Склад", a: "Московская область, г.о. Балашиха, г. Балашиха" },
      { lat: 55.96889, lng: 37.31786, t: "Склад", a: "Московская область, г.о. Солнечногорск, пгт. Андреевка, ул. Староандреевская" },
      { lat: 55.97722, lng: 37.29394, t: "Гараж / стоянка", a: "Московская область, г.о. Солнечногорск, д. Голубое" },
      { lat: 55.56483, lng: 38.22631, t: "Склад", a: "Московская область, Раменский м.о., д. Тимонино" },
      { lat: 56.32804, lng: 37.50363, t: "Склад", a: "Московская область, Дмитровский м.о., г. Дмитров" },
      { lat: 55.78102, lng: 37.9644, t: "Склад", a: "Московская область, г.о. Балашиха, д. Дятловка" },
      { lat: 55.58285, lng: 37.60924, t: "Бытовое обслуживание", a: "Московская область, Богородский г.о., с. Кудиново" },
      { lat: 56.16812, lng: 36.99301, t: "Обследование / изыскания", a: "Московская область, г.о. Солнечногорск, д. Перепечино" },
      { lat: 55.59801, lng: 37.60402, t: "Магазин / торговый объект", a: "Московская область, Одинцовский г.о., г. Звенигород, ул. Парковая, д. 16" },
      { lat: 55.58407, lng: 37.62107, t: "Автосервис / автомойка", a: "Московская область, г.о. Истра, с.п. Лучинское" },
      { lat: 57.42338, lng: 34.95669, t: "Магазин / торговый объект", a: "Тверская область, Спировский м.о., пгт. Спирово, ул. Железнодорожная, д. 6" },
      { lat: 55.42558, lng: 38.28884, t: "Автосервис / автомойка", a: "Московская область, г.о. Бронницы, г. Бронницы, ул. Советская, з/у 142б" },
      { lat: 56.71418, lng: 36.76877, t: "Производственное здание", a: "Тверская область, Конаковский м.о., г. Конаково" },
      { lat: 55.59416, lng: 37.60776, t: "С/х объект", a: "Московская область, Сергиево-Посадский г.о., в р-не д. Кудрино" },
      { lat: 55.93114, lng: 36.8839, t: "Автосервис / автомойка", a: "Московская область, Богородский г.о., г. Старая Купавна, ул. Магистральная" },
      { lat: 56.84728, lng: 35.93587, t: "Производственное здание", a: "Тверская область, г. Тверь, пр-т Николая Корыткова, д. 45" },
      { lat: 54.17267, lng: 37.63496, t: "Прочее / инженерия", a: "Тульская область, Узловский район, с.п. Каменецкое" },
      { lat: 55.75859, lng: 37.61481, t: "Нежилое здание", a: "Москва, Староватутинский пр-д, вл. 4, стр. 1" },
      { lat: 55.06245, lng: 38.77519, t: "Магазин / торговый объект", a: "Московская область, г.о. Коломна, г. Коломна, ул. Спирина, д. 5" },
      { lat: 55.59472, lng: 37.58339, t: "Магазин / торговый объект", a: "Московская область, г.о. Лосино-Петровский, п. Свердловский, ул. Дзержинского, д. 21" },
      { lat: 56.51970, lng: 37.33850, t: "Здание бытового обслуживания 643,5 м² (Введён)", a: "Московская область, Дмитровский м.о., с. Семёновское (РнВ RU50-04-40222-2026)" },
      { lat: 56.52120, lng: 37.34180, t: "Здание бытового обслуживания 436,8 м² (Введён)", a: "Московская область, Дмитровский м.о., с. Семёновское (РнВ RU50-04-40223-2026)" },
      { lat: 55.97350, lng: 36.68800, t: "Магазин 647,6 м² (Введён)", a: "Московская область, м.о. Истра, с.п. Ядроминское" },
      { lat: 55.98100, lng: 36.67900, t: "Магазин 588,41 м² (РНС)", a: "Московская область, м.о. Истра, с.п. Ядроминское, ЛПХ «Троица»" },
      { lat: 55.82600, lng: 36.22950, t: "Магазин 1 098,91 м² (РНС)", a: "Московская область, Рузский м.о., с. Рождествено, ул. 2-я Строительная" },
      { lat: 56.02680, lng: 35.53450, t: "Нежилое здание 1 210,3 м² (РНС)", a: "Московская область, м.о. Шаховская, с. Судислово" },
      { lat: 55.67620, lng: 36.53780, t: "Магазин 699,65 м² (РНС)", a: "Московская область, Рузский м.о., п. Колюбакино" },
      { lat: 55.67300, lng: 37.90250, t: "Объект дорожного сервиса 751,6 м² (Введён)", a: "Московская область, г.о. Люберцы, г. Люберцы, ул. Транспортная" },
      { lat: 57.36350, lng: 37.62580, t: "Производственно-складское здание 243,85 м²", a: "Тверская область, г. Кашин, ул. Строителей, д. 1" },
      { lat: 55.15850, lng: 37.45650, t: "Магазин 410,31 м² (РНС)", a: "Московская область, м.о. Чехов, г. Чехов, ул. Полиграфистов, д. 17А" }
    ];
    var initMap = function () {
      window.ymaps.ready(function () {
        var map = new ymaps.Map(mapEl, {
          center: [56.0, 37.2], zoom: 8, controls: ['zoomControl']
        }, { suppressMapOpenBlock: true, avoidFractionalZoom: false });
        map.behaviors.disable('scrollZoom');
        var coords = [];
        points.forEach(function (p) {
          var pm = new ymaps.Placemark([p.lat, p.lng], {
            balloonContentHeader: p.t,
            balloonContentBody: p.a,
            hintContent: p.t + ' — ' + p.a
          }, { preset: 'islands#orangeDotIcon', iconColor: '#ff5a1f' });
          map.geoObjects.add(pm); coords.push([p.lat, p.lng]);
        });
        if (coords.length > 1) map.setBounds(ymaps.util.bounds.fromPoints(coords), { checkZoomRange: true, zoomMargin: [24, 24, 44, 24] });
      });
    };
    var loadMap = function () {
      if (window.ymaps) { initMap(); return; }
      var sc = document.createElement('script');
      sc.src = 'https://api-maps.yandex.ru/2.1/?apikey=6d0d355d-8b26-4ff4-91a5-b35345d207d3&lang=ru_RU';
      sc.onload = initMap;
      document.head.appendChild(sc);
    };
    if ('IntersectionObserver' in window) {
      var mio = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { mio.disconnect(); loadMap(); }
      }, { rootMargin: '400px' });
      mio.observe(mapEl);
    } else { loadMap(); }
  }

  /* ---------- Toast ---------- */
  var toastEl = document.getElementById('toast');
  var toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 3500);
  }

  /* ---------- Phone mask (с корректным удалением) ---------- */
  function maskPhone(input) {
    var prev = '';
    input.addEventListener('input', function (e) {
      if (input.setCustomValidity) input.setCustomValidity('');
      var d = input.value.replace(/\D/g, '');
      // Удаление формат-символа (скобки/пробел/дефис): цифры не уменьшились —
      // значит стёрли разделитель, убираем и последнюю цифру, иначе поле «залипает».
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
  }
  document.querySelectorAll('input[type="tel"]').forEach(maskPhone);
  // Формы, которые появляются позже (чат-виджет), берут маску отсюда же —
  // чтобы правило ввода телефона на сайте было одно на всех.
  window.sferaMaskPhone = maskPhone;

  /* ---------- Отправка заявок и антиспам-сигналы ---------- */
  var LEAD_ENDPOINT = '/lead.php';

  // Номер счётчика нужен и здесь, и ниже в целях по переходам.
  var YM_COUNTER = 110089691;
  var cachedYmClientId = '';

  // Пассивный сбор поведенческих сигналов (без записи вводимого текста).
  var _sig = {
    firstFieldTs: 0,
    keys: 0,
    pastes: 0,
    inputs: 0,
    pointer: false,
    trustedScroll: false,
    maxScrollY: 0,
    lastClickTs: 0,
    webdriver: false
  };
  try { _sig.webdriver = Boolean(navigator.webdriver); } catch (e) {}
  try {
    if (!sessionStorage.getItem('lead_entry_page')) {
      sessionStorage.setItem('lead_entry_page', location.pathname + location.search);
    }
  } catch (e) {}

  (function initBehaviorSignals() {
    var opts = { passive: true, capture: true };
    var navKeys = { PageDown: 1, PageUp: 1, ArrowDown: 1, ArrowUp: 1, ' ': 1, Spacebar: 1, End: 1, Home: 1 };
    function isField(el) {
      if (!el || !el.tagName) return false;
      var t = el.tagName.toUpperCase();
      return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT';
    }
    function markFieldStart() {
      if (!_sig.firstFieldTs && window.performance && performance.now) {
        _sig.firstFieldTs = performance.now();
      }
    }
    document.addEventListener('focusin', function (e) {
      if (isField(e.target)) markFieldStart();
    }, opts);
    document.addEventListener('input', function (e) {
      if (isField(e.target)) { markFieldStart(); _sig.inputs++; }
    }, opts);
    document.addEventListener('change', function (e) {
      if (isField(e.target)) { markFieldStart(); _sig.inputs++; }
    }, opts);
    document.addEventListener('keydown', function (e) {
      if (!e.isTrusted) return;
      if (isField(e.target)) _sig.keys++;
      else if (navKeys[e.key]) _sig.trustedScroll = true;
    }, opts);
    document.addEventListener('paste', function (e) {
      if (e.isTrusted && isField(e.target)) _sig.pastes++;
    }, opts);
    document.addEventListener('pointermove', function (e) {
      if (e.isTrusted) _sig.pointer = true;
    }, opts);
    document.addEventListener('pointerdown', function (e) {
      if (e.isTrusted) {
        _sig.pointer = true;
        _sig.lastClickTs = performance.now ? performance.now() : Date.now();
      }
    }, opts);
    document.addEventListener('touchstart', function (e) {
      if (e.isTrusted) {
        _sig.pointer = true;
        _sig.lastClickTs = performance.now ? performance.now() : Date.now();
      }
    }, opts);
    document.addEventListener('wheel', function (e) {
      if (e.isTrusted) _sig.trustedScroll = true;
    }, opts);
    document.addEventListener('touchmove', function (e) {
      if (e.isTrusted) _sig.trustedScroll = true;
    }, opts);
    window.addEventListener('scroll', function () {
      var y = window.scrollY || document.documentElement.scrollTop || 0;
      if (y > _sig.maxScrollY) _sig.maxScrollY = Math.round(y);
      var now = performance.now ? performance.now() : Date.now();
      if (_sig.lastClickTs && (now - _sig.lastClickTs) <= 1200) {
        _sig.trustedScroll = true;
      }
    }, opts);
  })();

  function getBehaviorSignals(form) {
    var now = (window.performance && performance.now) ? performance.now() : 0;
    var dwellMs = Math.round(now);
    var fillMs = _sig.firstFieldTs ? Math.max(0, Math.round(now - _sig.firstFieldTs)) : 0;
    var belowFold = false;
    if (form && form.getBoundingClientRect) {
      var rect = form.getBoundingClientRect();
      var absTop = rect.top + (window.scrollY || document.documentElement.scrollTop || 0);
      var vh = Math.max(window.innerHeight || 760, 650);
      var inModal = !!(form.closest && form.closest('.modal, .popup, .chat'));
      belowFold = !inModal && absTop > vh;
    }
    var entryPage = '';
    try { entryPage = sessionStorage.getItem('lead_entry_page') || ''; } catch (e) {}
    return {
      dwellMs: dwellMs,
      fillMs: fillMs,
      keys: _sig.keys,
      pastes: _sig.pastes,
      inputs: _sig.inputs,
      pointer: _sig.pointer,
      trustedScroll: _sig.trustedScroll,
      maxScrollY: _sig.maxScrollY,
      webdriver: _sig.webdriver,
      belowFold: belowFold,
      hasHash: Boolean(location.hash && location.hash.length > 1),
      screen: (window.screen ? (screen.width + 'x' + screen.height) : ''),
      entryPage: entryPage
    };
  }
  window.sferaGetSignals = getBehaviorSignals;

  /** Проверка российского номера: 10 цифр после +7, код [3,4,6,7,8,9], без 7+ одинаковых цифр подряд. */
  function validateRuPhone(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
    if (d.length !== 11 || d[0] !== '7') return false;
    var sub = d.slice(1);
    if (!/^[346789]\d{9}$/.test(sub)) return false;
    if (/(\d)\1{6,}/.test(sub)) return false;
    return true;
  }
  window.sferaValidateRuPhone = validateRuPhone;

  function readYmCookie() {
    try {
      var m = document.cookie.match(/(?:^|;\s*)_ym_uid=([^;]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }

  function refreshYmClientId() {
    if (!cachedYmClientId) cachedYmClientId = readYmCookie();
    try {
      if (window.ym) {
        ym(YM_COUNTER, 'getClientID', function (id) {
          if (id) {
            cachedYmClientId = String(id);
            try { localStorage.setItem('lead_ym_cid', cachedYmClientId); } catch (e) {}
          }
        });
      }
    } catch (e) {}
  }
  refreshYmClientId();
  window.addEventListener('load', function () { setTimeout(refreshYmClientId, 1200); });

  // Первое и последнее касание: сохраняем UTM-метки и кликовые ID Директа (yclid/ysclid/gclid).
  try {
    var qp = new URLSearchParams(location.search);
    var utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
    var clickKeys = ['yclid', 'ysclid', 'gclid'];
    if (utmKeys.some(function (k) { return qp.get(k); })) {
      var u = {}; utmKeys.forEach(function (k) { if (qp.get(k)) u[k] = qp.get(k); });
      localStorage.setItem('lead_utm', JSON.stringify(u));
      if (!localStorage.getItem('lead_utm_first')) {
        localStorage.setItem('lead_utm_first', JSON.stringify(u));
      }
    }
    if (clickKeys.some(function (k) { return qp.get(k); })) {
      var cids = {};
      try { cids = JSON.parse(localStorage.getItem('lead_click_ids') || '{}') || {}; } catch (e) { cids = {}; }
      clickKeys.forEach(function (k) { if (qp.get(k)) cids[k] = qp.get(k); });
      localStorage.setItem('lead_click_ids', JSON.stringify(cids));
    }
    if (document.referrer && document.referrer.indexOf(location.host) === -1 && !localStorage.getItem('lead_ref')) {
      localStorage.setItem('lead_ref', document.referrer);
    }
  } catch (e) {}

  function getAttribution() {
    var a = {};
    var cid = cachedYmClientId || readYmCookie();
    if (!cid) {
      try { cid = localStorage.getItem('lead_ym_cid') || ''; } catch (e) {}
    }
    if (cid) a.ym_client_id = cid;
    try {
      var uu = localStorage.getItem('lead_utm');
      if (uu) { var uo = JSON.parse(uu); for (var k in uo) a[k] = uo[k]; }
      var cc = localStorage.getItem('lead_click_ids');
      if (cc) { var co = JSON.parse(cc); for (var ck in co) a[ck] = co[ck]; }
      var uf = localStorage.getItem('lead_utm_first');
      if (uf) {
        var fo = JSON.parse(uf);
        if (fo.utm_source && fo.utm_source !== (JSON.parse(uu || '{}').utm_source || '')) {
          a.first_source = fo.utm_source + (fo.utm_campaign ? ' / ' + fo.utm_campaign : '');
        }
      }
      var rr = localStorage.getItem('lead_ref');
      if (rr) a.referrer = rr;
    } catch (e) {}
    return a;
  }
  window.sferaGetAttribution = getAttribution;

  function collectForm(form) {
    var d = { form: form.getAttribute('data-form'), page: location.pathname };
    var attr = getAttribution();
    for (var ak in attr) d[ak] = attr[ak];
    var sig = getBehaviorSignals(form);
    d.signals = sig;
    if (sig.screen) d.screen = sig.screen;
    if (sig.entryPage) d.entry_page = sig.entryPage;
    form.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') { d[el.name] = el.checked ? 'да' : 'нет'; return; }
      if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; return; }
      if (el.value) d[el.name] = el.value;
    });
    return d;
  }

  function showInlineSent(form) {
    if (!form) return;
    var box = form.querySelector('.form-inline-ok');
    if (!box) {
      box = document.createElement('div');
      box.className = 'form-inline-ok';
      box.setAttribute('role', 'status');
      box.style.cssText = 'margin-top:12px;padding:12px 14px;border-radius:10px;background:#eef8f0;color:#14532d;font-size:14px;font-weight:600;line-height:1.4';
      form.appendChild(box);
    }
    box.textContent = 'Заявка отправлена. Мы свяжемся с вами в ближайшее время.';
  }

  function sendLead(data, onOk, onErr) {
    if (!LEAD_ENDPOINT) { onOk && onOk({ ok: true, tracked: true }); return; } // демо-режим
    fetch(LEAD_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) {
        return r.json().catch(function () { return { ok: r.ok }; }).then(function (body) {
          if (!r.ok || !body || body.ok === false) return Promise.reject(body || {});
          return body;
        });
      })
      .then(function (body) { onOk && onOk(body); })
      .catch(function (err) { onErr && onErr(err); });
  }

  // Переход на страницу «спасибо» (для цели в Метрике), back — вернуться откуда пришли
  /**
   * Цель в Метрику при заявке. Отправляется до перехода на «спасибо»,
   * иначе страница успеет смениться. Две цели: общая и по виду формы —
   * общая нужна Директу для оптимизации, вторая для разбора.
   */
  function reachLead(form) {
    try {
      if (!window.ym) return;
      ym(YM_COUNTER, 'reachGoal', 'lead');
      var kind = (form && form.getAttribute('data-form')) || '';
      if (kind) ym(YM_COUNTER, 'reachGoal', 'lead_' + kind.replace(/[^a-z0-9_]/gi, '_'));
    } catch (e) {}
  }

  function goThankYou() {
    if (location.pathname.indexOf('/spasibo') === 0) return;
    try { sessionStorage.setItem('sfera_lead_just_sent', '1'); } catch (e) {}
    var targetWin = (IS_MODAL_FRAME && window.top && window.top !== window) ? window.top : window;
    var back = targetWin.location.pathname + targetWin.location.search + targetWin.location.hash;
    targetWin.location.href = '/spasibo/?back=' + encodeURIComponent(back);
  }

  document.querySelectorAll('form[data-form]').forEach(function (form) {
    // Honeypot-поле для отсечения ботов (люди его не видят и не заполняют).
    if (!form.querySelector('input[name="website"]')) {
      var hp = document.createElement('input');
      hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1;
      hp.setAttribute('autocomplete', 'off'); hp.setAttribute('aria-hidden', 'true');
      hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
      form.appendChild(hp);
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      // Проверка российского телефона: 10 цифр после +7, код [3,4,6,7,8,9], без 7+ одинаковых цифр подряд.
      var phone = form.querySelector('input[name="phone"]');
      if (phone) {
        if (!validateRuPhone(phone.value)) {
          phone.focus();
          if (phone.setCustomValidity && phone.reportValidity) {
            phone.setCustomValidity('Введите корректный российский номер телефона');
            phone.reportValidity();
          } else {
            toast('Введите корректный российский номер телефона');
          }
          return;
        }
        if (phone.setCustomValidity) phone.setCustomValidity('');
      }
      var btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      var payload = collectForm(form);
      var hpInput = form.querySelector('input[name="website"]');
      var hpTriggered = Boolean(hpInput && hpInput.value && hpInput.value.trim() !== '');
      sendLead(payload,
        function (res) {
          form.reset();
          if (hpTriggered || (res && res.tracked === false)) {
            showInlineSent(form);
            if (btn) btn.disabled = false;
            return;
          }
          reachLead(form);
          goThankYou();
        },
        function (err) {
          var msg = (err && err.error === 'invalid_phone')
            ? 'Введите корректный российский номер телефона'
            : 'Не удалось отправить. Позвоните нам: +7 (910) 531-95-08';
          toast(msg);
          if (btn) btn.disabled = false;
        }
      );
    });
  });

  /* ---------- Фильтры статей по направлениям ---------- */
  /* Карточки уже в разметке — фильтр только прячет лишние, поэтому поисковикам
     страница отдаётся целиком, а переключение не грузит сервер. */
  (function () {
    var filters = document.querySelectorAll('.art-filter');
    var grid = document.getElementById('articlesGrid');
    if (!filters.length || !grid) return;
    var cards = grid.querySelectorAll('.article-card');
    var empty = document.querySelector('.art-empty');

    var search = document.getElementById('artSearch');
    var clearBtn = document.querySelector('.art-search__clear');
    var cat = 'all';
    var query = '';

    // Поиск идёт по data-kw карточки: заголовок, описание, ключевые запросы
    // и направление. Слова ищутся все сразу и в любом порядке.
    function matches(c) {
      if (cat !== 'all' && c.getAttribute('data-cat') !== cat) return false;
      if (!query) return true;
      var hay = c.getAttribute('data-kw') || '';
      var words = query.split(/\s+/);
      for (var i = 0; i < words.length; i++) {
        if (words[i] && hay.indexOf(words[i]) === -1) return false;
      }
      return true;
    }

    function apply() {
      var shown = 0;
      cards.forEach(function (c) {
        var ok = matches(c);
        c.hidden = !ok;
        if (ok) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    }

    filters.forEach(function (b) {
      b.addEventListener('click', function () {
        filters.forEach(function (x) {
          var on = x === b;
          x.classList.toggle('is-active', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        cat = b.getAttribute('data-cat');
        apply();
        var url = cat === 'all' ? location.pathname
          : location.pathname + '?cat=' + encodeURIComponent(cat);
        history.replaceState(null, '', url);
      });
    });

    if (search) {
      var t;
      search.addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () {
          query = search.value.trim().toLowerCase().replace(/ё/g, 'е');
          if (clearBtn) clearBtn.hidden = !query;
          apply();
        }, 120);
      });
      // Enter не должен перезагружать страницу — фильтрация уже применена
      search.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') e.preventDefault();
        if (e.key === 'Escape') { search.value = ''; search.dispatchEvent(new Event('input')); }
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        search.value = '';
        search.dispatchEvent(new Event('input'));
        search.focus();
      });
    }

    // Открыли ссылку с фильтром — сразу применяем его
    var q = new URLSearchParams(location.search).get('cat');
    if (q) {
      var btn = [].slice.call(filters).filter(function (x) { return x.getAttribute('data-cat') === q; })[0];
      if (btn) btn.click();
    }
  })();

  /* ---------- Мобильная кнопка связи (FAB) ---------- */
  var mfab = document.getElementById('mfab');
  if (mfab) {
    var mfabToggle = mfab.querySelector('.mfab__toggle');
    function closeMfab() { mfab.classList.remove('open'); mfabToggle.setAttribute('aria-expanded', 'false'); }
    mfabToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = mfab.classList.toggle('open');
      mfabToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (mfab.classList.contains('open') && !mfab.contains(e.target)) closeMfab();
    });
    mfab.querySelectorAll('.mfab__item').forEach(function (a) { a.addEventListener('click', closeMfab); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMfab(); });
  }

  /* ---------- Animated counters ---------- */
  function animateCount(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var suffix = el.getAttribute('data-suffix') || '';
    var dur = 7000, start = null;
    var isFloat = target % 1 !== 0;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      // ease-out expo — сильное замедление ближе к концу
      var eased = p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
      var val = target * eased;
      var shown = isFloat ? val.toFixed(1) : Math.round(val).toLocaleString('ru-RU');
      el.textContent = shown + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------- Stagger index for cascading card reveal ---------- */
  ['.types', '.services', '.projects', '.stages', '.team__list', '.faq'].forEach(function (sel) {
    document.querySelectorAll(sel).forEach(function (group) {
      Array.prototype.forEach.call(group.children, function (ch, i) {
        ch.style.setProperty('--i', i % 8);
      });
    });
  });

  /* ---------- Этапы работы: заполнение линии по мере прокрутки ---------- */
  (function () {
    var flow = document.querySelector('[data-flow]');
    if (!flow) return;
    var steps = Array.prototype.slice.call(flow.querySelectorAll('.flow__step'));
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      flow.style.setProperty('--p', 1);
      steps.forEach(function (st) { st.classList.add('is-on'); });
      return;
    }
    // В вертикальном режиме рельс должен кончаться на центре последнего узла,
    // а не тянуться под последнюю карточку — считаем края по факту.
    function railEnds() {
      var first = steps[0] && steps[0].querySelector('.flow__ico');
      var lastIco = steps[steps.length - 1] && steps[steps.length - 1].querySelector('.flow__ico');
      if (!first || !lastIco) return;
      var fr = flow.getBoundingClientRect(), a = first.getBoundingClientRect(), z = lastIco.getBoundingClientRect();
      flow.style.setProperty('--rail-start', (a.top + a.height / 2 - fr.top) + 'px');
      flow.style.setProperty('--rail-end', (fr.bottom - (z.top + z.height / 2)) + 'px');
    }
    var ticking = false, last = -1;
    function update() {
      ticking = false;
      var r = flow.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      // 0 — блок только показался снизу, 1 — ушёл выше середины экрана
      var p = (vh * 0.82 - r.top) / (vh * 0.45 + r.height * 0.25);
      p = p < 0 ? 0 : p > 1 ? 1 : p;
      if (Math.abs(p - last) < 0.004) return;
      last = p;
      flow.style.setProperty('--p', p.toFixed(3));
      var n = steps.length || 1;
      steps.forEach(function (st, i) {
        // узел стоит в середине своей колонки: (i + 0.5) / n
        st.classList.toggle('is-on', p >= (i + 0.5) / n - 0.02);
      });
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }
    function onResize() { railEnds(); onScroll(); }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('load', onResize);
    railEnds();
    update();
  })();

  /* ---------- Reveal + counters via IntersectionObserver ---------- */
  var counted = new WeakSet();
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        en.target.querySelectorAll('[data-count]').forEach(function (c) {
          if (!counted.has(c)) { counted.add(c); animateCount(c); }
        });
        io.unobserve(en.target);
      });
    }, { threshold: 0, rootMargin: '0px 0px -80px 0px' });

    document.querySelectorAll('.section').forEach(function (s) {
      s.classList.add('reveal');
      io.observe(s);
    });
  } else {
    document.querySelectorAll('.section').forEach(function (s) { s.classList.add('is-in'); });
    document.querySelectorAll('[data-count]').forEach(animateCount);
  }

  /* ---------- FAQ: close siblings ---------- */
  var faqItems = document.querySelectorAll('.faq__item');
  faqItems.forEach(function (item) {
    item.addEventListener('toggle', function () {
      if (item.open) {
        faqItems.forEach(function (o) { if (o !== item) o.open = false; });
      }
    });
  });

  /* ============================================================
     QUIZ — многошаговый
     ============================================================ */
  var quiz = document.getElementById('quizApp');
  if (quiz) {
    var steps = Array.prototype.slice.call(quiz.querySelectorAll('.quiz__step[data-step]'));
    var realSteps = steps.filter(function (s) { return s.getAttribute('data-step') !== 'done'; });
    var doneStep = quiz.querySelector('[data-step="done"]');
    var total = realSteps.length;
    var bar = document.getElementById('quizBar');
    var stepLabel = document.getElementById('quizStepLabel');
    var btnNext = document.getElementById('quizNext');
    var btnBack = document.getElementById('quizBack');
    var navEl = document.getElementById('quizNav');
    var current = 0;
    var answers = {};

    function isMulti(stepEl) { return stepEl.querySelector('[data-multi]') !== null; }
    function isContacts(stepEl) { return stepEl.querySelector('.quiz__contacts') !== null; }

    function validStep(idx) {
      var s = realSteps[idx];
      if (isContacts(s)) {
        var phone = s.querySelector('input[name="phone"]');
        return phone && phone.value.replace(/\D/g, '').length >= 11;
      }
      return !!answers[idx] && (!Array.isArray(answers[idx]) || answers[idx].length > 0);
    }

    function render() {
      realSteps.forEach(function (s, i) { s.classList.toggle('is-active', i === current); });
      doneStep.classList.remove('is-active');
      var pct = ((current + 1) / total) * 100;
      bar.style.width = pct + '%';
      stepLabel.textContent = 'Шаг ' + (current + 1) + ' из ' + total;
      btnBack.style.visibility = current === 0 ? 'hidden' : 'visible';
      btnNext.textContent = current === total - 1 ? 'Отправить заявку →' : 'Далее →';
      btnNext.disabled = !validStep(current);
    }

    // option clicks
    realSteps.forEach(function (s, idx) {
      s.querySelectorAll('.quiz-opt').forEach(function (opt) {
        opt.addEventListener('click', function () {
          if (isMulti(s)) {
            opt.classList.toggle('is-selected');
            answers[idx] = Array.prototype.slice.call(s.querySelectorAll('.quiz-opt.is-selected')).map(function (o) { return o.getAttribute('data-value'); });
          } else {
            s.querySelectorAll('.quiz-opt').forEach(function (o) { o.classList.remove('is-selected'); });
            opt.classList.add('is-selected');
            answers[idx] = opt.getAttribute('data-value');
          }
          btnNext.disabled = !validStep(current);
        });
      });
      // contacts live validation
      s.querySelectorAll('input, select').forEach(function (inp) {
        inp.addEventListener('input', function () { btnNext.disabled = !validStep(current); });
      });
    });

    btnNext.addEventListener('click', function () {
      if (!validStep(current)) return;
      if (current < total - 1) {
        current++;
        render();
      } else {
        // finish
        var contacts = realSteps[current];
        var qPhoneEl = contacts.querySelector('input[name="phone"]');
        answers.name = (contacts.querySelector('input[name="name"]') || {}).value || '';
        answers.phone = (qPhoneEl || {}).value || '';
        answers.time = (contacts.querySelector('select[name="time"]') || {}).value || '';
        if (qPhoneEl && !validateRuPhone(answers.phone)) {
          qPhoneEl.focus();
          if (qPhoneEl.setCustomValidity && qPhoneEl.reportValidity) {
            qPhoneEl.setCustomValidity('Введите корректный российский номер телефона');
            qPhoneEl.reportValidity();
          } else {
            toast('Введите корректный российский номер телефона');
          }
          return;
        }
        realSteps.forEach(function (s) { s.classList.remove('is-active'); });
        bar.style.width = '100%';
        stepLabel.textContent = 'Готово';
        doneStep.classList.add('is-active');
        navEl.style.display = 'none';
        var quizPayload = getAttribution();
        var qSig = getBehaviorSignals(quizEl);
        quizPayload.form = 'quiz';
        quizPayload.page = location.pathname;
        quizPayload.name = answers.name;
        quizPayload.phone = answers.phone;
        quizPayload.time = answers.time;
        quizPayload.answers = answers;
        quizPayload.signals = qSig;
        if (qSig.screen) quizPayload.screen = qSig.screen;
        if (qSig.entryPage) quizPayload.entry_page = qSig.entryPage;
        sendLead(
          quizPayload,
          function (res) {
            if (res && res.tracked === false) return;
            reachLead(null);
            try { if (window.ym) ym(YM_COUNTER, 'reachGoal', 'lead_quiz'); } catch (e) {}
            goThankYou();
          },
          function () { toast('Не удалось отправить. Позвоните нам: +7 (910) 531-95-08'); }
        );
      }
    });

    btnBack.addEventListener('click', function () {
      if (current > 0) { current--; render(); }
    });

    render();
  }

  /* ---------- Header shadow on scroll ---------- */
  var header = document.querySelector('.header');
  var scrolled = false;
  window.addEventListener('scroll', function () {
    var s = window.scrollY > 8;
    if (s !== scrolled) { scrolled = s; if (header) header.classList.toggle('is-scrolled', s); }
  }, { passive: true });

  /* ---------- Цели Метрики: ФАКТИЧЕСКИЙ переход в мессенджер ----------
     Цель срабатывает не по клику, а только если после клика по ссылке
     мессенджера страница реально ушла в фон (приложение/вкладка открылись)
     в течение 1.5 сек — это практический максимум «фактического перехода». */
  (function () {
    var YM_ID = YM_COUNTER;
    function goalFor(href) {
      if (!href) return null;
      if (/wa\.me|whatsapp/i.test(href)) return 'whatsapp_open';
      if (/(^|\/\/)t\.me/i.test(href)) return 'telegram_open';
      if (/max\.ru/i.test(href)) return 'max_open';
      if (/^tel:/i.test(href)) return 'phone_call';
      return null;
    }
    var pending = null, timer = null;
    function arm(goal) { pending = goal; clearTimeout(timer); timer = setTimeout(function () { pending = null; }, 1500); }
    function confirmOpen() {
      if (!pending) return;
      try { if (window.ym) ym(YM_ID, 'reachGoal', pending); } catch (e) {}
      pending = null; clearTimeout(timer);
    }
    document.querySelectorAll('a[href]').forEach(function (a) {
      var goal = goalFor(a.getAttribute('href'));
      if (goal) a.addEventListener('click', function () { arm(goal); });
    });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') confirmOpen(); });
    window.addEventListener('blur', confirmOpen);
    window.addEventListener('pagehide', confirmOpen);

    /* Дзен считаем иначе — по самому клику, одной целью на все места.
       У мессенджеров цель ждёт фактического ухода вкладки, потому что клик
       по кнопке ещё не значит, что приложение открылось. Со ссылкой на канал
       такой проверки не нужно: она ведёт на обычную страницу, интерес виден
       уже по клику. Делегирование на document — чтобы цель работала и для
       ссылок, которые появляются позже (бургер-меню собирается на лету). */
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || !/dzen\.ru/i.test(a.getAttribute('href') || '')) return;
      try { if (window.ym) ym(YM_ID, 'reachGoal', 'dzen_open'); } catch (err) {}
    }, true);
  })();

  /* ---------- Параллакс чертежа в первом экране ---------- */
  /* Только мышь и только если человек не просил убрать анимации.
     Значение пишем в CSS-переменную раз в кадр — перерасчёта вёрстки нет. */
  (function () {
    var hero = document.querySelector('.hero');
    var mock = hero && hero.querySelector('.hero__mockup');
    if (!mock) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    hero.classList.add('hero--tilt');
    var raf = 0, mx = 0, my = 0;
    function apply() {
      raf = 0;
      mock.style.setProperty('--px', mx.toFixed(1) + 'px');
      mock.style.setProperty('--py', my.toFixed(1) + 'px');
    }
    hero.addEventListener('mousemove', function (e) {
      var r = hero.getBoundingClientRect();
      mx = ((e.clientX - r.left) / r.width - .5) * 18;
      my = ((e.clientY - r.top) / r.height - .5) * 14;
      if (!raf) raf = requestAnimationFrame(apply);
    }, { passive: true });
    hero.addEventListener('mouseleave', function () {
      mx = my = 0;
      if (!raf) raf = requestAnimationFrame(apply);
    });
  })();

  /* ---------- Мягкий наклон карточек типов объектов ----------
     Не больше двух градусов и только там, где есть настоящий курсор:
     на тач-экранах наклон не нужен, а mousemove там и не приходит.
     Считаем в rAF, пишем в CSS-переменные — ни одного layout-свойства. */
  (function () {
    if (!window.matchMedia) return;
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var MAX = 2; // градусов
    document.querySelectorAll('.type-card').forEach(function (card) {
      card.setAttribute('data-tilt', '');
      var raf = 0, rx = 0, ry = 0;
      function apply() {
        raf = 0;
        card.style.setProperty('--rx', rx.toFixed(2) + 'deg');
        card.style.setProperty('--ry', ry.toFixed(2) + 'deg');
      }
      card.addEventListener('mousemove', function (e) {
        var r = card.getBoundingClientRect();
        ry = ((e.clientX - r.left) / r.width - .5) * (MAX * 2);
        rx = -((e.clientY - r.top) / r.height - .5) * (MAX * 2);
        if (!raf) raf = requestAnimationFrame(apply);
      }, { passive: true });
      card.addEventListener('mouseleave', function () {
        rx = ry = 0;
        if (!raf) raf = requestAnimationFrame(apply);
      });
    });
  })();

  /* ---------- Стрелки в кнопках ----------
     Текст кнопок приходит из контента, стрелка в нём — обычный символ.
     Оборачиваем её, чтобы двигать отдельно и не дёргать саму подпись. */
  (function () {
    var RE = /\s*(→|↗|›|»)\s*$/;
    document.querySelectorAll('.btn').forEach(function (b) {
      if (b.querySelector('.btn__arr') || b.children.length) return;
      var t = b.textContent;
      var m = t.match(RE);
      if (!m) return;
      b.textContent = t.replace(RE, '');
      var i = document.createElement('span');
      i.className = 'btn__arr';
      i.setAttribute('aria-hidden', 'true');
      i.textContent = m[1];
      b.appendChild(i);
    });
  })();

  /* ---------- Открытие крупных изображений ----------
     Кадр раскрывается один раз, когда доходит до экрана. Мелкие превью
     не трогаем: там эффект читается как мельтешение. */
  (function () {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // На узких экранах карточки проектов лежат в горизонтальной прокрутке:
    // то, что уехало вбок, наблюдатель не увидит, и кадр остался бы закрытым.
    // Поэтому там раскрываем только крупное фото секции.
    var wide = !window.matchMedia || matchMedia('(min-width: 900px)').matches;
    var sel = wide ? '.team__photo, .project__img' : '.team__photo';

    // Прячем только то, что ещё ниже экрана: изображение, уже попавшее
    // в первый экран, анимировать незачем — и оно гарантированно видимо,
    // даже если наблюдатель по какой-то причине не отработает.
    var targets = [].slice.call(document.querySelectorAll(sel))
      .filter(function (el) { return el.getBoundingClientRect().top > innerHeight * .9; });
    if (!targets.length) return;
    targets.forEach(function (el) { el.setAttribute('data-img-reveal', ''); });

    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-shown');
        io.unobserve(e.target);
      });
    }, { threshold: .12, rootMargin: '0px 0px -5% 0px' });
    targets.forEach(function (el) { io.observe(el); });

    // Страховка: если через десять секунд кадр всё ещё закрыт, открываем его.
    // Картинка не должна пропасть ни при каких обстоятельствах.
    setTimeout(function () {
      targets.forEach(function (el) { el.classList.add('is-shown'); });
    }, 10000);
  })();

  /* ---------- Текст «О компании» ----------
     Режем абзацы на предложения и зажигаем их по мере прокрутки.
     Работаем предложениями, а не буквами: так текст читается, а не мигает. */
  (function () {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var box = document.querySelector('.about__text');
    if (!box) return;
    var sentences = [];
    [].slice.call(box.querySelectorAll('p')).forEach(function (p) {
      if (p.children.length) return;           // абзацы с разметкой не трогаем
      var parts = p.textContent.match(/[^.!?]+[.!?]*\s*/g);
      if (!parts || parts.length < 2) return;
      p.textContent = '';
      parts.forEach(function (t) {
        var sp = document.createElement('span');
        sp.className = 'sen';
        sp.textContent = t;
        p.appendChild(sp);
        sentences.push(sp);
      });
    });
    if (!sentences.length) return;

    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-lit');
        io.unobserve(e.target);
      });
    }, { threshold: .9, rootMargin: '0px 0px -22% 0px' });
    sentences.forEach(function (sp) { io.observe(sp); });
  })();

  /* ---------- Лёгкая глубина у фото команды ----------
     Сдвиг до 22 пикселей в обе стороны — ощущение объёма без «езды»
     картинки по странице. Только на широких экранах и с настоящим курсором:
     на телефоне это лишняя работа для каждого кадра прокрутки. */
  (function () {
    if (!window.matchMedia) return;
    if (!matchMedia('(min-width: 900px)').matches) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var el = document.querySelector('.team__photo');
    if (!el) return;
    el.setAttribute('data-parallax', '');

    var MAX = 22, raf = 0, vh = innerHeight;
    function update() {
      raf = 0;
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      // -1 у нижней кромки экрана, +1 у верхней
      var k = ((r.top + r.height / 2) / vh - .5) * -2;
      k = Math.max(-1, Math.min(1, k));
      el.style.setProperty('--par', (k * MAX).toFixed(1) + 'px');
    }
    function onScroll() { if (!raf) raf = requestAnimationFrame(update); }
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', function () { vh = innerHeight; onScroll(); }, { passive: true });
    update();
  })();


  /* ---------- Авто-скрытие плавающих виджетов в зоне футера ---------- */
  (function () {
    var foot = document.querySelector('footer.footer');
    if (!foot || typeof IntersectionObserver === 'undefined') return;
    var io = new IntersectionObserver(function (entries) {
      document.body.classList.toggle('near-footer', entries[0].isIntersecting);
    }, { threshold: 0.04 });
    io.observe(foot);
  })();

  /* ---------- Поп-ап калькулятора (по клику на кнопку калькулятора) ---------- */
  (function () {
    if (IS_MODAL_FRAME) return;
    var triggers = document.querySelectorAll('.mobile-project-calc, .quiz-fab, .hero__mob-actions a[href*="kalkulyator"]');
    if (!triggers.length) return;

    var CALC_URLS = {
      project: '/kalkulyator-proektirovaniya/?modal=1',
      budget: '/kalkulyator-byudzheta/?modal=1'
    };
    var modal = null;
    var iframe = null;
    var activeTab = 'project';

    function setTab(tab) {
      activeTab = tab === 'budget' ? 'budget' : 'project';
      if (!modal || !iframe) return;
      modal.querySelectorAll('[data-calc-tab]').forEach(function (btn) {
        var on = btn.getAttribute('data-calc-tab') === activeTab;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      var nextSrc = CALC_URLS[activeTab];
      if (iframe.getAttribute('data-src') !== nextSrc) {
        iframe.setAttribute('data-src', nextSrc);
        iframe.src = nextSrc;
      }
    }

    function closeCalcPopup() {
      if (!modal || modal.hidden) return;
      modal.hidden = true;
      document.body.classList.remove('modal-open');
    }

    function ensureModal() {
      if (modal) return;
      modal = document.createElement('div');
      modal.className = 'calc-popup';
      modal.id = 'calcPopup';
      modal.hidden = true;
      modal.innerHTML =
        '<div class="calc-popup__overlay" data-calc-close></div>' +
        '<div class="calc-popup__dialog" role="dialog" aria-modal="true" aria-label="Калькулятор стоимости">' +
          '<div class="calc-popup__bar">' +
            '<div class="calc-popup__tabs" role="tablist" aria-label="Выбор калькулятора">' +
              '<button type="button" class="calc-popup__tab is-active" role="tab" aria-selected="true" data-calc-tab="project">Проектирование и РНС</button>' +
              '<button type="button" class="calc-popup__tab" role="tab" aria-selected="false" data-calc-tab="budget">Бюджет стройки</button>' +
            '</div>' +
            '<button type="button" class="calc-popup__close" data-calc-close aria-label="Закрыть">×</button>' +
          '</div>' +
          '<div class="calc-popup__body">' +
            '<iframe class="calc-popup__frame" title="Калькулятор стоимости" loading="eager"></iframe>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
      iframe = modal.querySelector('.calc-popup__frame');
      modal.querySelectorAll('[data-calc-close]').forEach(function (el) {
        el.addEventListener('click', closeCalcPopup);
      });
      modal.querySelectorAll('[data-calc-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          setTab(btn.getAttribute('data-calc-tab'));
        });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal && !modal.hidden) closeCalcPopup();
      });
    }

    var popupGoalSent = false;
    function openCalcPopup(tab) {
      ensureModal();
      setTab(tab || activeTab);
      modal.hidden = false;
      document.body.classList.add('modal-open');
      if (nav) nav.classList.remove('is-open');
      if (burger) burger.classList.remove('is-open');
      if (!popupGoalSent) {
        popupGoalSent = true;
        try { if (window.ym) ym(YM_COUNTER, 'reachGoal', 'calc_popup_open'); } catch (e) {}
      }
    }

    triggers.forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        openCalcPopup('project');
      });
    });
  })();

  /* ---------- Микроцель Метрики: взаимодействие с калькулятором ПИР ---------- */
  (function () {
    var pf = document.getElementById('project-calc-form');
    if (!pf) return;
    var sent = false;
    function fire() {
      if (sent) return;
      sent = true;
      try { if (window.ym) ym(YM_COUNTER, 'reachGoal', 'calc_engaged'); } catch (e) {}
    }
    pf.addEventListener('input', fire, { once: true });
    pf.addEventListener('change', fire, { once: true });
  })();


  /* ---------- Full-bleed Hero Slider ---------- */
  (function () {
    var root = document.querySelector('.hero--cinema');
    if (!root) return;
    var slides = root.querySelectorAll('[data-hero-slide]');
    var dots = root.querySelectorAll('[data-hero-dot]');
    if (slides.length < 2) return;
    var idx = 0, timer = null;
    function show(n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.classList.toggle('is-active', i === idx); });
      dots.forEach(function (d, i) { d.classList.toggle('is-active', i === idx); });
    }
    function start() { stop(); timer = setInterval(function () { show(idx + 1); }, 6500); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    var prev = root.querySelector('[data-hero-prev]');
    var next = root.querySelector('[data-hero-next]');
    if (prev) prev.addEventListener('click', function () { show(idx - 1); start(); });
    if (next) next.addEventListener('click', function () { show(idx + 1); start(); });
    dots.forEach(function (d, i) { d.addEventListener('click', function () { show(i); start(); }); });
    start();
  })();

})();
