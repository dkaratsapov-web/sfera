/* Мини-приложение «Бюджет объекта» для MAX.
   Считает по тем же ставкам, что и калькулятор на сайте: источник один —
   content/calc-budget.json, сборка кладёт его копию в /bot/calc-rates.json.
   Работает автономно: мост MAX используется, если он есть, но ничего
   без него не ломается — страницу можно открыть и обычным браузером. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var R = null, TYPE = null;

  // Мост MAX: даёт данные открывшего и умеет закрывать окно. Если его нет
  // (страница открыта в обычном браузере) — просто работаем без него.
  var bridge = window.WebApp || window.MaxWebApp || null;
  function viewer() {
    try {
      var u = bridge && (bridge.initDataUnsafe && bridge.initDataUnsafe.user || bridge.user);
      if (u) return { id: u.id || u.user_id || '', name: [u.first_name, u.last_name].filter(Boolean).join(' ') || u.name || '' };
    } catch (e) {}
    return { id: '', name: '' };
  }

  var fmt = function (n) {
    if (!n) return '0 ₽';
    if (n >= 1e6) return (Math.round(n / 1e5) / 10).toFixed(1).replace('.', ',') + ' млн ₽';
    if (n >= 1e4) return Math.round(n / 1e3) + ' тыс. ₽';
    return Math.round(n) + ' ₽';
  };
  var pair = function (lo, hi) {
    if (!lo && !hi) return '0 ₽';
    return Math.round(lo) === Math.round(hi) ? fmt(lo) : fmt(lo) + ' — ' + fmt(hi);
  };
  var num = function (id) {
    var v = parseFloat(String(($(id) || {}).value || '').replace(',', '.'));
    return isFinite(v) && v > 0 ? v : 0;
  };

  var SHADES = ['#ff5a1f', '#ff8a5c', '#ffb092', '#ffd0bc', '#ffe6dc'];

  function types() {
    var box = $('types');
    box.innerHTML = '';
    Object.keys(R.types).forEach(function (k, i) {
      var b = document.createElement('button');
      b.textContent = R.types[k].title;
      b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      b.onclick = function () {
        TYPE = k;
        [].forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        render();
      };
      box.appendChild(b);
      if (i === 0) TYPE = k;
    });
  }

  function calc() {
    var t = R.types[TYPE], c = R.common;
    var area = num('area'), plot = num('plot'), docks = num('docks'), power = num('power');
    var warm = $('warm').checked, ha = plot / 100;
    var pave = Math.round(area * t.yard_share);
    var shell = warm ? t.shell : t.shell_cold;
    var sLo = area * shell[0], sHi = area * shell[1];
    var rows = [];
    var add = function (n, lo, hi) { rows.push({ n: n, lo: lo, hi: hi }); };

    add('Изыскания', c.survey_base[0] + ha * c.survey_per_ha[0], c.survey_base[1] + ha * c.survey_per_ha[1]);
    add('Проект', sLo * c.project_share[0], sHi * c.project_share[1]);
    if ($('exp').checked) add('Экспертиза', c.expertise[0], c.expertise[1]);
    add('Коробка здания', sLo, sHi);
    add('Пол под нагрузку', area * t.floor[0], area * t.floor[1]);
    if (t.docks && docks) add('Ворота и доки', docks * c.dock[0], docks * c.dock[1]);
    add('Пожаротушение', c.fire_project[0] + area * t.fire[0], c.fire_project[1] + area * t.fire[1]);
    if (power) add('Электросети', power * c.power_per_kw[0], power * c.power_per_kw[1]);
    add('Площадка и проезды', pave * c.paving[0], pave * c.paving[1]);
    add('Технический план', c.tech_plan[0], c.tech_plan[1]);

    var lo = 0, hi = 0;
    rows.forEach(function (r) { lo += r.lo; hi += r.hi; });
    return { rows: rows, lo: lo, hi: hi, area: area, type: t.title, warm: warm, pave: pave };
  }

  function render() {
    if (!R) return;
    var r = calc();
    $('docksRow').style.display = R.types[TYPE].docks ? '' : 'none';

    if (!r.area) {
      $('total').innerHTML = '<div><span>Укажите площадь</span><b>—</b></div>';
      $('items').innerHTML = ''; $('bar').innerHTML = ''; $('legend').innerHTML = '';
      return;
    }

    $('total').innerHTML =
      '<div><span>Итого по объекту</span><b>' + pair(r.lo, r.hi) + '</b></div>' +
      '<div><span>В пересчёте на метр</span><b>' + pair(r.lo / r.area, r.hi / r.area) + ' за м²</b></div>';

    var mid = function (x) { return (x.lo + x.hi) / 2; };
    var base = (r.lo + r.hi) / 2;
    var sorted = r.rows.slice().filter(function (x) { return mid(x) > 0; })
      .sort(function (a, b) { return mid(b) - mid(a); });
    var top = sorted.slice(0, 4);
    var rest = sorted.slice(4).reduce(function (s, x) { return s + mid(x); }, 0);

    var bar = '', leg = '';
    top.forEach(function (x, i) {
      var sh = 100 * mid(x) / base;
      bar += '<i style="width:' + sh.toFixed(1) + '%;background:' + SHADES[i] + '"></i>';
      leg += '<span><u style="background:' + SHADES[i] + '"></u>' + x.n + ' <b>' + Math.round(sh) + '%</b></span>';
    });
    if (rest > 0) {
      var sh2 = 100 * rest / base;
      bar += '<i style="width:' + sh2.toFixed(1) + '%;background:#5a6180"></i>';
      leg += '<span><u style="background:#5a6180"></u>Остальное <b>' + Math.round(sh2) + '%</b></span>';
    }
    $('bar').innerHTML = bar;
    $('legend').innerHTML = leg;
    $('items').innerHTML = r.rows.map(function (x) {
      return '<div class="item"><span>' + x.n + '</span><b>' + pair(x.lo, x.hi) + '</b></div>';
    }).join('');

    // На листе кнопок нет, поэтому выбранный тип пишем словами.
    $('printType').textContent = r.type + ', ' + r.area + ' м², '
      + (r.warm ? 'отапливаемое' : 'неотапливаемое');

    $('note').textContent = 'Площадка и проезды посчитаны как ' + r.pave + ' м². Без сетей воды, '
      + 'канализации и примыкания к дороге — их цену определяет расстояние до точки. '
      + R.note;
  }

  function text() {
    var r = calc();
    var out = [r.type + (r.warm ? ', отапливаемое' : ', неотапливаемое') + ', ' + r.area + ' м²'];
    r.rows.forEach(function (x) { out.push(x.n + ': ' + pair(x.lo, x.hi)); });
    out.push('Итого: ' + pair(r.lo, r.hi) + ' (' + pair(r.lo / r.area, r.hi / r.area) + ' за м²)');
    return out.join('\n');
  }

  document.addEventListener('input', render);
  document.addEventListener('change', render);

  $('ask').onclick = function () {
    $('form').classList.add('is-open');
    $('phone').focus();
  };
  /* «Сохранить в PDF» — это печать с выбором «Сохранить как PDF»: так
     устроено во всех браузерах и на телефоне тоже. Своего генератора
     ради одной страницы заводить незачем. */
  $('savePdf').onclick = function () { window.print(); };

  $('toSite').onclick = function () {
    var url = 'https://проектирование-под-ключ.рф/kalkulyator-byudzheta/';
    if (bridge && typeof bridge.openLink === 'function') bridge.openLink(url);
    else window.open(url, '_blank');
  };

  /* Маска телефона.

     Поле принимает только цифры и всегда начинается с +7: человек на
     телефоне не должен думать, писать ему восьмёрку или семёрку, со
     скобками или без. Вставку из буфера тоже разбираем — там прилетает
     что угодно, от «8 910 …» до «+7(910)531-95-08».

     Курсор после правки ставим в конец: это упрощение, но в этой форме
     поле заполняют одним заходом, а не правят середину. */
  function phoneDigits(v) {
    var d = String(v).replace(/\D/g, '');
    /* Семёрок в начале может оказаться сколько угодно: одна наша, из
       маски, другая — если человек сам набрал или вставил «+7». Снимаем
       все: российский номер без кода страны с семёрки не начинается —
       мобильные идут с девятки, городские с тройки, четвёрки или восьмёрки. */
    while (d.charAt(0) === '7') d = d.slice(1);
    // Привычная восьмёрка перед номером — тоже код выхода, а не номер.
    if (d.charAt(0) === '8') d = d.slice(1);
    return d.slice(0, 10);
  }

  function phoneMask(v) {
    var d = phoneDigits(v);
    var out = '+7';
    if (d.length) out += ' (' + d.slice(0, 3);
    if (d.length >= 3) out += ') ' + d.slice(3, 6);
    if (d.length >= 6) out += '-' + d.slice(6, 8);
    if (d.length >= 8) out += '-' + d.slice(8, 10);
    return out;
  }

  var phoneEl = $('phone');
  function onPhone() {
    var was = phoneEl.value;
    var now = phoneMask(was);
    if (now !== was) phoneEl.value = now;
  }
  phoneEl.addEventListener('input', onPhone);
  phoneEl.addEventListener('focus', function () {
    if (!phoneEl.value) phoneEl.value = '+7 ';
  });
  phoneEl.addEventListener('blur', function () {
    if (phoneDigits(phoneEl.value).length === 0) phoneEl.value = '';
  });
  // Стирать +7 бессмысленно: он всё равно вернётся, а курсор прыгнет.
  phoneEl.addEventListener('keydown', function (e) {
    if ((e.key === 'Backspace' || e.key === 'Delete')
        && phoneDigits(phoneEl.value).length === 0) e.preventDefault();
  });

  function utm(k) {
    // Метки приходят либо обычным хвостом «?…», либо после «#» — в MAX
    // адрес приложения должен совпадать с зарегистрированным, поэтому
    // там метки уезжают в хэш.
    try {
      var q = new URLSearchParams(location.search).get(k);
      if (q) return q;
      var h = String(location.hash || '').replace(/^#/, '');
      return new URLSearchParams(h).get(k) || '';
    } catch (e) { return ''; }
  }

  $('send').onclick = function () {
    var name = $('name').value.trim();
    var phone = $('phone').value.trim();
    if (phoneDigits(phone).length < 10) {
      $('err').textContent = 'Введите номер полностью — десять цифр после +7.';
      $('err').classList.add('is-open');
      $('phone').focus();
      return;
    }
    if (name.length < 2) {
      $('err').textContent = 'Напишите, как к вам обращаться.';
      $('err').classList.add('is-open');
      $('name').focus();
      return;
    }
    $('err').classList.remove('is-open');
    $('send').disabled = true;
    $('send').textContent = 'Отправляем…';
    var v = viewer();
    // Адрес относительный: мини-приложение открывается с нашего же домена,
    // а кириллическое имя в части встроенных браузеров не разрешается.
    fetch('/lead-send.php', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        form: 'max-miniapp', page: '/max/' + location.search, phone: phone, name: name,
        object: $('obj').value.trim(), raschet: text(),
        max_user: v.id ? v.id + (v.name ? ' · ' + v.name : '') : '',
        // Метки из ссылки бота: по ним в отчёте видно, какой канал посева
        // привёл человека, а не просто «пришли из MAX».
        utm_source: utm('utm_source'), utm_medium: utm('utm_medium'),
        utm_campaign: utm('utm_campaign'), utm_content: utm('utm_content')
      })
    }).then(function (res) {
      if (!res.ok) throw new Error();
      $('app').style.display = 'none';
      $('done').classList.add('is-open');
    }).catch(function () {
      $('err').textContent = 'Не отправилось. Позвоните: +7 (910) 531-95-08';
      $('err').classList.add('is-open');
      $('send').disabled = false;
      $('send').textContent = 'Отправить расчёт';
    });
  };

  fetch('/bot/calc-rates.json').then(function (r) { return r.json(); }).then(function (d) {
    R = d; types(); render();
    // Блок канала показываем, только если адрес задан в данных: пустая
    // кнопка «подписаться», ведущая никуда, хуже её отсутствия.
    if (d.channel && d.channel.url) {
      var a = $('sub');
      a.href = d.channel.url;
      a.querySelector('.chan__t').textContent = d.channel.title || 'Канал компании';
      a.querySelector('.chan__d').textContent = d.channel.text || '';
      a.hidden = false;
    }
  }).catch(function () {
    $('total').innerHTML = '<div><span>Не загрузились ставки</span><b>обновите страницу</b></div>';
  });
})();
