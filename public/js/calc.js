/* Калькулятор бюджета объекта: /kalkulyator-byudzheta/
   Считает в браузере, на сервер ничего не уходит, пока человек сам
   не нажмёт «Отправить расчёт нам». Ставки — в content/calc-budget.json,
   они же подставлены в разметку страницы: правятся без правки кода. */
(function () {
  var root = document.getElementById('calc');
  if (!root) return;

  var RATES = null;
  try { RATES = JSON.parse(document.getElementById('calc-rates').textContent); } catch (e) { return; }

  var $ = function (id) { return document.getElementById(id); };
  var num = function (id) {
    var v = parseFloat(String(($(id) || {}).value || '').replace(/\s/g, '').replace(',', '.'));
    return isFinite(v) && v > 0 ? v : 0;
  };
  var fmt = function (n) {
    if (!n) return '0 ₽';
    if (n >= 1e6) return (Math.round(n / 1e5) / 10).toFixed(1).replace('.', ',') + ' млн ₽';
    if (n >= 1e4) return Math.round(n / 1e3) + ' тыс. ₽';
    return Math.round(n).toLocaleString('ru-RU') + ' ₽';
  };
  var pair = function (lo, hi) {
    if (!lo && !hi) return '0 ₽';
    if (Math.round(lo) === Math.round(hi)) return fmt(lo);
    return fmt(lo) + ' — ' + fmt(hi);
  };

  function type() {
    var el = root.querySelector('input[name="objtype"]:checked');
    return RATES.types[el ? el.value : 'sklad'];
  }

  function calc() {
    var t = type(), c = RATES.common;
    var area = num('c-area');                 // площадь здания, м²
    var plot = num('c-plot');                 // площадь участка, соток
    var docks = num('c-docks');
    var power = num('c-power');
    var warm = $('c-warm').checked;
    var paveInput = num('c-pave');
    // Если площадь покрытий не задана, берём её от пятна здания: проезды,
    // разгрузка и парковка занимают примерно столько же, сколько здание.
    var pave = paveInput || Math.round(area * t.yard_share);
    var ha = plot / 100;                      // сотки → гектары

    var rows = [];
    // Строки с нулём тоже показываем: «госпошлина не взимается» — это
    // ответ на вопрос, который собственник всё равно задаст.
    var add = function (name, lo, hi, dep) { rows.push({ name: name, lo: lo, hi: hi, dep: dep }); };

    var shell = warm ? t.shell : t.shell_cold;
    var shellLo = area * shell[0], shellHi = area * shell[1];

    add('Градостроительный план', 0, 0, 'Государственная услуга, 14 рабочих дней');
    add('Инженерные изыскания',
        c.survey_base[0] + ha * c.survey_per_ha[0],
        c.survey_base[1] + ha * c.survey_per_ha[1],
        'Геодезия, геология, экология — по площади участка');
    add('Проектная документация',
        shellLo * c.project_share[0], shellHi * c.project_share[1],
        '3–7 % от стоимости строительства');
    if ($('c-expertise').checked) {
      add('Экспертиза', c.expertise[0], c.expertise[1], 'Считается от сметной стоимости');
    }
    add('Разрешение на строительство', 0, 0, 'Госпошлина не взимается, 5 рабочих дней');
    add('Коробка здания', shellLo, shellHi,
        (warm ? 'Отапливаемое, ' : 'Неотапливаемое, ')
        + Math.round(shell[0] / 1000) + '–' + Math.round(shell[1] / 1000) + ' тыс. ₽ за м² × ' + area + ' м²');
    add('Пол под нагрузку', area * t.floor[0], area * t.floor[1],
        Math.round(t.floor[0] / 100) / 10 + '–' + Math.round(t.floor[1] / 100) / 10 + ' тыс. ₽ за м²');
    if (t.docks && docks) {
      add('Ворота и доковое оборудование', docks * c.dock[0], docks * c.dock[1],
          'Ворота, перегрузочный мост, герметизатор × ' + docks);
    }
    add('Пожаротушение',
        c.fire_project[0] + area * t.fire[0], c.fire_project[1] + area * t.fire[1],
        'Проект плюс монтаж по площади');
    if (power) {
      add('Подключение к электросетям', power * c.power_per_kw[0], power * c.power_per_kw[1],
          power + ' кВт по ставке технологического присоединения');
    }
    add('Площадка и благоустройство', pave * c.paving[0], pave * c.paving[1],
        'Покрытия ' + pave + ' м²' + (paveInput ? '' : ' — прикинуто от площади здания'));
    add('Технический план', c.tech_plan[0], c.tech_plan[1], 'Кадастровый инженер');
    add('Ввод в эксплуатацию', 0, 0, 'Госпошлина не взимается');

    var lo = 0, hi = 0;
    rows.forEach(function (r) { lo += r.lo; hi += r.hi; });
    return { rows: rows, lo: lo, hi: hi, area: area, pave: pave, type: t.title, warm: warm };
  }

  var SHADES = ['#ff5a1f', '#ff8a5c', '#ffb092', '#ffd0bc', '#ffe6dc'];

  function render() {
    var r = calc();
    var out = $('calc-out');
    if (!r.area) {
      out.innerHTML = '<p class="calc__hint">Укажите площадь здания — и расчёт появится здесь.</p>';
      $('calc-act').hidden = true;
      return;
    }
    $('calc-act').hidden = false;

    var mid = function (x) { return (x.lo + x.hi) / 2; };
    var base = (r.lo + r.hi) / 2;
    var sorted = r.rows.slice().filter(function (x) { return mid(x) > 0; })
      .sort(function (a, b) { return mid(b) - mid(a); });
    var top = sorted.slice(0, 5), rest = sorted.slice(5)
      .reduce(function (s, x) { return s + mid(x); }, 0);

    var seg = '', leg = '';
    top.forEach(function (x, i) {
      var sh = 100 * mid(x) / base;
      seg += '<i style="width:' + sh.toFixed(1) + '%;background:' + SHADES[i] + '"></i>';
      leg += '<span><u style="background:' + SHADES[i] + '"></u>' + x.name
           + ' <b>' + Math.round(sh) + ' %</b></span>';
    });
    if (rest > 0) {
      var sh2 = 100 * rest / base;
      seg += '<i style="width:' + sh2.toFixed(1) + '%;background:#c9cfe0"></i>';
      leg += '<span><u style="background:#c9cfe0"></u>Остальные статьи <b>' + Math.round(sh2) + ' %</b></span>';
    }

    var perLo = r.lo / r.area, perHi = r.hi / r.area;

    var html = '<div class="calc__struct"><div class="calc__bar">' + seg + '</div>'
      + '<div class="calc__legend">' + leg + '</div></div>'
      + '<table class="calc__table"><thead><tr><th>Статья</th><th>От чего зависит</th>'
      + '<th>Сумма</th></tr></thead><tbody>';
    r.rows.forEach(function (x) {
      var sh = base ? 100 * mid(x) / base : 0;
      html += '<tr><td class="calc__nm">' + x.name + '</td>'
        + '<td class="calc__dep">' + x.dep + '</td>'
        + '<td class="calc__sum">' + pair(x.lo, x.hi)
        + (sh >= 1 ? '<b class="calc__share">' + Math.round(sh) + ' %</b>' : '') + '</td></tr>';
    });
    html += '</tbody></table>'
      + '<div class="calc__total"><div><span>Итого по объекту</span><b>' + pair(r.lo, r.hi) + '</b></div>'
      + '<div><span>В пересчёте на метр</span><b>' + pair(perLo, perHi) + ' за м²</b></div></div>'
      + '<p class="calc__hint">Без сетей водоснабжения, канализации и примыкания к дороге — '
      + 'они считаются по конкретному участку. ' + RATES.note + '</p>';
    out.innerHTML = html;

    // Текст расчёта уходит вместе с заявкой: менеджер видит цифры сразу.
    var lines = [r.type + (r.warm ? ', отапливаемое' : ', неотапливаемое') + ', ' + r.area + ' м²'];
    r.rows.forEach(function (x) { lines.push(x.name + ': ' + pair(x.lo, x.hi)); });
    lines.push('Итого: ' + pair(r.lo, r.hi) + ' (' + pair(perLo, perHi) + ' за м²)');
    var f = document.querySelector('[name="raschet"]');
    if (f) f.value = lines.join('\n');
    var t = document.getElementById('calc-title');
    if (t) t.textContent = r.type + ' ' + r.area + ' м²';
  }

  root.addEventListener('input', render);
  root.addEventListener('change', render);
  var dl = $('calc-print');
  if (dl) dl.addEventListener('click', function () { window.print(); });
  render();
})();
