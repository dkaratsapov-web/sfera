/* ============================================================
   СФЕРА — интерактив лендинга
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Cookie-уведомление (152-ФЗ) ---------- */
  try {
    if (!localStorage.getItem('cookie_ok')) {
      var cb = document.createElement('div');
      cb.className = 'cookie-banner';
      cb.innerHTML = '<p class="cookie-banner__text">Мы используем файлы cookie и сервисы аналитики (Яндекс.Метрика), ' +
        'чтобы сайт работал корректно и удобно. Продолжая пользоваться сайтом, вы соглашаетесь с их использованием. ' +
        'Подробнее — в <a href="/politika-konfidencialnosti/">Политике конфиденциальности</a>.</p>' +
        '<button type="button" class="cookie-banner__btn">Принять</button>';
      var show = function () {
        document.body.appendChild(cb);
        cb.querySelector('.cookie-banner__btn').addEventListener('click', function () {
          try { localStorage.setItem('cookie_ok', '1'); } catch (e) {}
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
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      burger.classList.toggle('is-open', open);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') { nav.classList.remove('is-open'); burger.classList.remove('is-open'); }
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
  function closeLead() { if (leadModal) { leadModal.hidden = true; document.body.classList.remove('modal-open'); } }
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
    media.innerHTML = img ? '<img src="' + img + '" alt="" onerror="this.style.display=\'none\'">' : '';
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

  /* ---------- Projects map (Яндекс.Карты, ленивая загрузка для производительности) ---------- */
  var mapEl = document.getElementById('projectsMap');
  if (mapEl) {
var points = [
      { lat: 55.6, lng: 37.6, name: "Московская обл.", total: 8, types: "Магазин — 3, Жилое здание — 2, Здание бытового обслуживания — 2, С — 1" },
      { lat: 56.183, lng: 36.978, name: "Солнечногорск", total: 7, types: "Склад — 2, Офисное здание — 1, Магазин — 1, Производственное здание — 1, Гараж — 1, Обследование — 1" },
      { lat: 55.919, lng: 36.868, name: "Истра", total: 3, types: "Автосервис — 2, Магазин — 1" },
      { lat: 56.859, lng: 35.912, name: "Тверь", total: 2, types: "Производственное здание — 2" },
      { lat: 56.344, lng: 37.522, name: "Дмитров", total: 2, types: "Склад — 2" },
      { lat: 55.421, lng: 38.262, name: "Бронницы", total: 2, types: "Жилое здание — 1, Автосервис — 1" },
      { lat: 55.796, lng: 37.938, name: "Балашиха", total: 2, types: "Склад — 2" },
      { lat: 56.263, lng: 34.329, name: "Ржев", total: 1, types: "Магазин — 1" },
      { lat: 56.86, lng: 35.92, name: "Тверская обл.", total: 1, types: "Жилое здание — 1" },
      { lat: 55.383, lng: 39.041, name: "Егорьевск", total: 1, types: "Магазин — 1" },
      { lat: 57.242, lng: 37.863, name: "Калязин", total: 1, types: "Магазин — 1" },
      { lat: 56.333, lng: 36.728, name: "Клин", total: 1, types: "Склад — 1" },
      { lat: 55.567, lng: 38.23, name: "Раменск", total: 1, types: "Склад — 1" },
      { lat: 54.74, lng: 55.96, name: "Респ. Башкортостан", total: 1, types: "Магазин — 1" },
      { lat: 57.421, lng: 34.97, name: "Спирово", total: 1, types: "Магазин — 1" },
      { lat: 56.702, lng: 36.762, name: "Конаково", total: 1, types: "Производственное здание — 1" },
      { lat: 54.19, lng: 37.62, name: "Тульская обл.", total: 1, types: "Прочее — 1" },
      { lat: 55.75, lng: 37.62, name: "Москва", total: 1, types: "Прочее — 1" },
    ];
    var initMap = function () {
      window.ymaps.ready(function () {
        var map = new ymaps.Map(mapEl, {
          center: [55.75, 37.62], zoom: 7, controls: ['zoomControl']
        }, { suppressMapOpenBlock: true, avoidFractionalZoom: false });
        map.behaviors.disable('scrollZoom');
        var coords = [];
        points.forEach(function (p) {
          var pm = new ymaps.Placemark([p.lat, p.lng], {
            iconContent: String(p.total),
            balloonContentHeader: p.name + ' — ' + p.total + ' объект(ов) в 2026',
            balloonContentBody: p.types,
            hintContent: p.name + ': ' + p.total + ' объект(ов) в 2026'
          }, { preset: 'islands#orangeCircleIcon', iconColor: '#ff5a1f' });
          map.geoObjects.add(pm);
          coords.push([p.lat, p.lng]);
        });
        if (coords.length > 1) {
          map.setBounds(ymaps.util.bounds.fromPoints(coords), { checkZoomRange: true, zoomMargin: [8, 8, 36, 8] });
        }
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

  /* ---------- Phone mask (light) ---------- */
  function maskPhone(input) {
    input.addEventListener('input', function () {
      var d = input.value.replace(/\D/g, '');
      if (d.startsWith('8')) d = '7' + d.slice(1);
      if (!d.startsWith('7')) d = '7' + d;
      d = d.slice(0, 11);
      var out = '+7';
      if (d.length > 1) out += ' (' + d.slice(1, 4);
      if (d.length >= 4) out += ') ' + d.slice(4, 7);
      if (d.length >= 7) out += '-' + d.slice(7, 9);
      if (d.length >= 9) out += '-' + d.slice(9, 11);
      input.value = out;
    });
  }
  document.querySelectorAll('input[type="tel"]').forEach(maskPhone);

  /* ---------- Отправка заявок ---------- */
  // ВСТАВЬТЕ сюда URL функции приёма заявок после её деплоя (Yandex Cloud Function).
  // Пока пусто — формы работают в демо-режиме (показывают «отправлено» без реальной отправки).
  var LEAD_ENDPOINT = '/lead.php';

  // Первое касание: сохраняем источник перехода и UTM-метки (для аналитики заявок).
  try {
    var qp = new URLSearchParams(location.search);
    var utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
    if (utmKeys.some(function (k) { return qp.get(k); }) && !localStorage.getItem('lead_utm')) {
      var u = {}; utmKeys.forEach(function (k) { if (qp.get(k)) u[k] = qp.get(k); });
      localStorage.setItem('lead_utm', JSON.stringify(u));
    }
    if (document.referrer && document.referrer.indexOf(location.host) === -1 && !localStorage.getItem('lead_ref')) {
      localStorage.setItem('lead_ref', document.referrer);
    }
  } catch (e) {}

  function collectForm(form) {
    var d = { form: form.getAttribute('data-form'), page: location.pathname };
    form.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') { d[el.name] = el.checked ? 'да' : 'нет'; return; }
      if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; return; }
      if (el.value) d[el.name] = el.value;
    });
    try {
      var uu = localStorage.getItem('lead_utm');
      if (uu) { var uo = JSON.parse(uu); for (var k in uo) d[k] = uo[k]; }
      var rr = localStorage.getItem('lead_ref');
      if (rr) d.referrer = rr;
    } catch (e) {}
    return d;
  }

  function sendLead(data, onOk, onErr) {
    if (!LEAD_ENDPOINT) { onOk && onOk(); return; } // демо-режим
    fetch(LEAD_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.ok ? r : Promise.reject(); })
      .then(function () { onOk && onOk(); })
      .catch(function () { onErr && onErr(); });
  }

  // Переход на страницу «спасибо» (для цели в Метрике), back — вернуться откуда пришли
  function goThankYou() {
    if (location.pathname.indexOf('/spasibo') === 0) return;
    var back = location.pathname + location.search + location.hash;
    location.href = '/spasibo/?back=' + encodeURIComponent(back);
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
      var btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      sendLead(collectForm(form),
        function () { form.reset(); goThankYou(); },
        function () { toast('Не удалось отправить. Позвоните нам: +7 (910) 531-95-08'); if (btn) btn.disabled = false; }
      );
    });
  });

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
        answers.name = (contacts.querySelector('input[name="name"]') || {}).value || '';
        answers.phone = (contacts.querySelector('input[name="phone"]') || {}).value || '';
        answers.time = (contacts.querySelector('select[name="time"]') || {}).value || '';
        realSteps.forEach(function (s) { s.classList.remove('is-active'); });
        bar.style.width = '100%';
        stepLabel.textContent = 'Готово';
        doneStep.classList.add('is-active');
        navEl.style.display = 'none';
        sendLead(
          { form: 'quiz', page: location.pathname, name: answers.name, phone: answers.phone, time: answers.time, answers: answers },
          goThankYou,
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
    var YM_ID = 110089691;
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
  })();

})();
