/* Калькулятор бюджета объекта: /kalkulyator-byudzheta/
   Проектная часть (изыскания, проект и РНС, экспертиза, обследование, СЗЗ, ФСО, ввод)
   импортирует единую ценовую модель из /js/project-price.js — цифры совпадают 1-в-1
   с калькулятором проектирования (/kalkulyator-proektirovaniya/).
   Строительная часть считается по рыночным ставкам из content/calc-budget.json. */
import { calculatePrice } from './project-price.js?v=1';

(function () {
  var root = document.getElementById('calc');
  if (!root) return;

  var RATES = null;
  try { RATES = JSON.parse(document.getElementById('calc-rates').textContent); } catch (e) { return; }

  var TYPE_MAP = {
    sklad: 'warehouse',
    magazin: 'shop',
    proizvodstvo: 'production'
  };

  var REGION_LABELS = {
    mo: 'Московская область',
    lo: 'Ленинградская область',
    capitals: 'Москва или Санкт-Петербург',
    other: 'Остальные регионы'
  };

  var $ = function (id) { return document.getElementById(id); };

  var num = function (id) {
    var v = parseFloat(String(($(id) || {}).value || '').replace(/\s/g, '').replace(',', '.'));
    return isFinite(v) && v > 0 ? v : 0;
  };

  var intNum = function (id, fallback) {
    var raw = String(($(id) || {}).value || '').trim();
    if (!raw) return fallback;
    var v = parseInt(raw, 10);
    return isFinite(v) && v >= 0 ? v : fallback;
  };

  var rawTrim = function (id) {
    return String(($(id) || {}).value || '').trim();
  };

  var rubles = new Intl.NumberFormat('ru-RU');
  var exactMoney = function (n) {
    return rubles.format(Math.round(n)) + ' ₽';
  };

  var fmt = function (n) {
    if (!n) return '0 ₽';
    if (n >= 999500) {
      var mln = n / 1e6;
      if (mln < 10) {
        var rounded2 = Math.round(mln * 100) / 100;
        var s2 = (rounded2 % 1 === 0 ? rounded2.toFixed(1) : String(rounded2)).replace('.', ',');
        return s2 + ' млн ₽';
      }
      return (Math.round(mln * 10) / 10).toFixed(1).replace('.', ',') + ' млн ₽';
    }
    if (n >= 1e4) return Math.round(n / 1e3) + ' тыс. ₽';
    return Math.round(n).toLocaleString('ru-RU') + ' ₽';
  };

  var pair = function (lo, hi, isExact) {
    if (!lo && !hi) return '0 ₽';
    if (Math.round(lo) === Math.round(hi)) return isExact ? exactMoney(lo) : fmt(lo);
    return fmt(lo) + ' — ' + fmt(hi);
  };

  function selectedKey() {
    var el = root.querySelector('input[name="objtype"]:checked');
    return el ? el.value : 'sklad';
  }

  function calc() {
    var key = selectedKey();
    var t = RATES.types[key] || RATES.types.sklad;
    var c = RATES.common;

    var area = num('c-area');                       // общая площадь здания, м²
    var floors = Math.max(1, intNum('c-floors', 1)); // надземных этажей (мин. 1)
    var region = ($('c-region') && $('c-region').value) || 'mo';
    var plot = num('c-plot');                       // площадь участка, соток
    var docks = t.docks ? num('c-docks') : 0;
    var power = num('c-power');
    var warm = $('c-warm') ? $('c-warm').checked : true;
    var reconstruction = $('c-reconstruction') ? $('c-reconstruction').checked : false;
    var outsideZoneEl = $('c-outside-zone');
    var omitEcologyEl = $('c-omit-ecology');
    var fso = $('c-fso') ? $('c-fso').checked : false;

    // Скрываем поле «Число ворот с доками», если у типа объекта нет доков (Магазин)
    var docksField = $('c-docks') && $('c-docks').closest('.field');
    if (docksField) docksField.hidden = !t.docks;

    // Показываем опцию СЗЗ только для производства (как в калькуляторе проектирования)
    var zoneVisible = key === 'proizvodstvo';
    if (outsideZoneEl) {
      outsideZoneEl.disabled = !zoneVisible;
      var zoneLabel = outsideZoneEl.closest('label');
      if (zoneLabel) zoneLabel.hidden = !zoneVisible;
    }
    var outsideZone = zoneVisible && outsideZoneEl ? outsideZoneEl.checked : false;

    // Расчёт проектной части и ввода по единой модели project-price.js
    var projectType = TYPE_MAP[key] || 'warehouse';
    var omitEcology = omitEcologyEl ? omitEcologyEl.checked : true;
    var p = area > 0 ? calculatePrice({
      area: area,
      floors: floors,
      type: projectType,
      region: region,
      reconstruction: reconstruction,
      outsideZone: outsideZone,
      omitEcology: omitEcology,
      fso: fso
    }) : null;

    // Опция Минэкологии МО видна только для МО без экспертизы (1-в-1 с первым калькулятором)
    var ecologyVisible = region === 'mo' && p && p.expert === false;
    if (omitEcologyEl) {
      omitEcologyEl.disabled = !ecologyVisible;
      var ecoLabel = omitEcologyEl.closest('label');
      if (ecoLabel) ecoLabel.hidden = !ecologyVisible;
    }

    // Покрытия: пустое поле → автоприкидка, явный "0" → 0 м² (площадка уже есть)
    var paveRaw = rawTrim('c-pave');
    var paveAuto = paveRaw === '';
    var pave = paveAuto ? Math.round(area * t.yard_share) : num('c-pave');

    // Проверка достаточности площади участка под пятно застройки + покрытия
    var footprint = Math.round(area / floors);
    var plotSqm = Math.round(plot * 100);
    var plotOverflow = plotSqm > 0 && (footprint + pave > plotSqm);

    var rows = [];
    var add = function (stage, name, lo, hi, dep, isExact) {
      rows.push({ stage: stage, name: name, lo: lo, hi: hi, dep: dep, exact: !!isExact });
    };

    var shell = warm ? t.shell : t.shell_cold;
    var shellLo = area * shell[0], shellHi = area * shell[1];

    // --- Этап 1: Проектирование, изыскания и РНС (модель калькулятора проектирования) ---
    if (p) {
      add(1, 'Градостроительный план (ГПЗУ)', 0, 0, 'Государственная услуга, 14 рабочих дней', true);
      var surveyNote = p.expert
        ? 'Геодезия, геология, экология — состав для экспертизы'
        : (region === 'mo' && omitEcology
            ? 'Геодезия и геология (без экологии по ответу Минэкологии МО)'
            : 'Геодезия, геология, экология — базовый состав');
      add(1, 'Инженерные изыскания', p.surveys, p.surveys, surveyNote, true);
      add(1, 'Проект и сопровождение РНС', p.project, p.project,
        (p.expert ? 'Сценарий с экспертизой' : 'Обычный объект по модели')
        + ', ' + (REGION_LABELS[region] || 'МО') + ' · срок ~' + p.months + ' мес.', true);
      if (p.expertise > 0) {
        add(1, 'Негосударственная экспертиза', p.expertise, p.expertise,
          p.reasons.join(' · ') || 'Обязательна по ст. 49 ГрК РФ', true);
      }
      if (p.inspection > 0) {
        add(1, 'Обследование и обмеры', p.inspection, p.inspection,
          'Требуется при реконструкции объекта', true);
      }
      if (p.sanitary > 0) {
        add(1, 'Проект СЗЗ', p.sanitary, p.sanitary,
          'Санитарно-защитная зона выходит за границы участка', true);
      }
      if (p.security > 0) {
        add(1, 'Согласование ФСО', p.security, p.security,
          'Дополнительное согласование по расположению участка', true);
      }
      add(1, 'Разрешение на строительство (госпошлина)', 0, 0,
        'Госпошлина не взимается, выдача за 5 рабочих дней', true);
    }

    // --- Этап 2: Строительство и сети (рыночные ориентиры подрядчиков) ---
    add(2, 'Коробка здания', shellLo, shellHi,
      (warm ? 'Отапливаемое, ' : 'Неотапливаемое, ')
      + Math.round(shell[0] / 1000) + '–' + Math.round(shell[1] / 1000) + ' тыс. ₽/м² × ' + area + ' м²');
    add(2, 'Пол под нагрузку', area * t.floor[0], area * t.floor[1],
      Math.round(t.floor[0] / 100) / 10 + '–' + Math.round(t.floor[1] / 100) / 10 + ' тыс. ₽/м²');
    if (t.docks && docks) {
      add(2, 'Ворота и доковое оборудование', docks * c.dock[0], docks * c.dock[1],
        'Ворота, перегрузочный мост, герметизатор × ' + docks);
    }
    add(2, 'Пожаротушение',
      c.fire_project[0] + area * t.fire[0], c.fire_project[1] + area * t.fire[1],
      'Проект плюс монтаж по площади');
    if (power) {
      add(2, 'Подключение к электросетям', power * c.power_per_kw[0], power * c.power_per_kw[1],
        power + ' кВт по ставке технологического присоединения');
    }
    if (pave > 0) {
      add(2, 'Площадка и благоустройство', pave * c.paving[0], pave * c.paving[1],
        'Покрытия ' + pave + ' м²' + (paveAuto ? ' — прикинуто от площади здания' : ''));
    }

    // --- Этап 3: Ввод в эксплуатацию ---
    add(3, 'Технический план', c.tech_plan[0], c.tech_plan[1], 'Кадастровый инженер');
    if (p) {
      add(3, 'Ввод в эксплуатацию (сопровождение)', p.commissioning, p.commissioning,
        'Госпошлина не взимается; подготовка комплекта и сопровождение до РНВ', true);
    }

    var lo = 0, hi = 0;
    rows.forEach(function (r) { lo += r.lo; hi += r.hi; });

    return {
      rows: rows, lo: lo, hi: hi, area: area, floors: floors, region: region,
      pave: pave, footprint: footprint, plotSqm: plotSqm, plotOverflow: plotOverflow,
      type: t.title, warm: warm, price: p
    };
  }

  var SHADES = ['#ff5a1f', '#ff8a5c', '#ffb092', '#ffd0bc', '#ffe6dc'];
  var STAGE_TITLES = {
    1: '01 · Проектирование, изыскания и РНС (модель «Сферы», без НДС)',
    2: '02 · Строительство и сети (рыночные ориентиры подрядчиков)',
    3: '03 · Ввод объекта в эксплуатацию'
  };

  function render() {
    var r = calc();
    var out = $('calc-out');
    if (!r.area || !r.price) {
      out.innerHTML = '<p class="calc__hint">Укажите площадь здания больше нуля — и расчёт появится здесь.</p>';
      $('calc-act').hidden = true;
      if ($('calc-sticky')) $('calc-sticky').hidden = true;
      return;
    }
    $('calc-act').hidden = false;

    var p = r.price;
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

    var scenarioHtml = '<div class="calc__scenario">'
      + '<span class="calc__badge' + (p.expert ? ' calc__badge--expert' : '') + '">'
      + (p.expert ? 'С экспертизой' : 'Обычный объект (без экспертизы)') + '</span>'
      + (p.reasons.length ? '<span class="calc__reasons">' + p.reasons.join(' · ') + '</span>' : '')
      + '<span class="calc__time">Проект и подача на РНС: <b>' + p.months + ' мес.</b></span>'
      + '</div>';

    var warnHtml = r.plotOverflow
      ? '<div class="calc__warn"><b>Не хватает площади участка:</b> пятно застройки ('
        + r.footprint.toLocaleString('ru-RU') + ' м²) + покрытия ('
        + r.pave.toLocaleString('ru-RU') + ' м²) = '
        + (r.footprint + r.pave).toLocaleString('ru-RU') + ' м², а площадь участка — '
        + r.plotSqm.toLocaleString('ru-RU') + ' м². Проверьте отступы и процент застройки по ГПЗУ или уменьшите площадь покрытий.</div>'
      : '';

    var html = scenarioHtml + warnHtml
      + '<div class="calc__struct"><div class="calc__bar">' + seg + '</div>'
      + '<div class="calc__legend">' + leg + '</div></div>'
      + '<table class="calc__table"><thead><tr><th>Статья</th><th>От чего зависит</th>'
      + '<th>Сумма</th></tr></thead><tbody>';

    var currentStage = 0;
    r.rows.forEach(function (x) {
      if (x.stage !== currentStage) {
        currentStage = x.stage;
        html += '<tr class="calc__group"><td colspan="3">' + STAGE_TITLES[currentStage] + '</td></tr>';
      }
      var sh = base ? 100 * mid(x) / base : 0;
      html += '<tr><td class="calc__nm">' + x.name + '</td>'
        + '<td class="calc__dep">' + x.dep + '</td>'
        + '<td class="calc__sum">' + pair(x.lo, x.hi, x.exact)
        + (sh >= 1 ? '<b class="calc__share">' + Math.round(sh) + ' %</b>' : '') + '</td></tr>';
    });

    html += '</tbody></table>'
      + '<div class="calc__total">'
      + '<div><span>Проектирование и РНС (до стройки)</span><b>' + exactMoney(p.permit) + '</b></div>'
      + '<div><span>Итого бюджет объекта</span><b>' + pair(r.lo, r.hi) + '</b></div>'
      + '<div><span>В пересчёте на метр</span><b>' + pair(perLo, perHi) + ' за м²</b></div>'
      + '</div>'
      + '<p class="calc__hint">Проектная часть и ввод рассчитаны по модели «Сферы» без НДС (совпадает с '
      + '<a href="/kalkulyator-proektirovaniya/">калькулятором проектирования</a>). '
      + 'Строительные статьи — без сетей водоснабжения, канализации и примыкания к дороге: '
      + 'они считаются по конкретному участку. ' + RATES.note + '</p>';
    out.innerHTML = html;

    // Текст расчёта уходит вместе с заявкой: менеджер видит все параметры и цифры сразу.
    var lines = [
      r.type + (r.warm ? ', отапливаемое' : ', неотапливаемое')
      + ', ' + r.area + ' м², ' + r.floors + ' надземн. эт., ' + (REGION_LABELS[r.region] || r.region)
      + ' (' + (p.expert ? 'С экспертизой: ' + p.reasons.join(', ') : 'Без экспертизы') + ')'
    ];
    r.rows.forEach(function (x) { lines.push(x.name + ': ' + pair(x.lo, x.hi, x.exact)); });
    lines.push('Итого до РНС: ' + exactMoney(p.permit) + ' (с вводом: ' + exactMoney(p.total) + ')');
    lines.push('Итого бюджет объекта: ' + pair(r.lo, r.hi) + ' (' + pair(perLo, perHi) + ' за м²)');
    var f = document.querySelector('[name="raschet"]');
    if (f) f.value = lines.join('\n');
    // Обновляем мобильную липкую мини-панель итогов
    var sticky = $('calc-sticky');
    if (sticky) {
      sticky.hidden = false;
      var stTotal = $('calc-sticky-total');
      var stSub = $('calc-sticky-sub');
      if (stTotal) stTotal.textContent = pair(r.lo, r.hi);
      if (stSub) stSub.textContent = 'Проект и РНС: ' + exactMoney(p.permit) + ' · ' + (p.expert ? 'с экспертизой' : 'без экспертизы');
      watchTotalVisible();
    }
    syncPresets();
  }

  var calcEngagedSent = false;
  function trackCalcEngaged() {
    if (calcEngagedSent) return;
    calcEngagedSent = true;
    try { if (window.ym) ym(110089691, 'reachGoal', 'calc_engaged'); } catch (e) {}
  }
  root.addEventListener('input', function () { trackCalcEngaged(); render(); });
  root.addEventListener('change', function () { trackCalcEngaged(); render(); });
  // Автовыбор типа объекта из ссылки бота (?type=sklad|magazin|proizvodstvo)
  try {
    var qType = new URLSearchParams(location.search).get('type');
    if (qType && RATES.types[qType]) {
      var radio = root.querySelector('input[name="objtype"][value="' + qType + '"]');
      if (radio) radio.checked = true;
    }
  } catch (e) {}

  var totalObserver = null;
  function watchTotalVisible() {
    var sticky = $('calc-sticky');
    var totalEl = root.querySelector('.calc__total');
    if (!sticky || !totalEl || !('IntersectionObserver' in window)) return;
    if (totalObserver) totalObserver.disconnect();
    totalObserver = new IntersectionObserver(function (entries) {
      var seen = entries.some(function (en) { return en.isIntersecting; });
      sticky.classList.toggle('is-hidden', seen);
    }, { threshold: 0.15 });
    totalObserver.observe(totalEl);
  }

  function syncPresets() {
    var val = String(Math.round(num('c-area')));
    root.querySelectorAll('.calc__preset').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-area') === val);
    });
  }

  root.querySelectorAll('.calc__preset').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var areaInput = $('c-area');
      if (!areaInput) return;
      areaInput.value = btn.getAttribute('data-area') || '1500';
      trackCalcEngaged();
      render();
    });
  });

  var goBtn = $('calc-sticky-go');
  if (goBtn) {
    goBtn.addEventListener('click', function () {
      var target = root.querySelector('.calc__total') || $('calc-out');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  var dl = $('calc-print');
  if (dl) dl.addEventListener('click', function () {
    try { if (window.ym) ym(110089691, 'reachGoal', 'calc_pdf_download'); } catch (e) {}
    window.print();
  });
  render();
})();
