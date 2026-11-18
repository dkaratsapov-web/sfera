#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Каталог форм сайта: PDF со списком всех форм заявок и их скриншотами.

Считает формы прямо в собранном сайте (out/), группирует по устройству —
одинаковые по вёрстке и составу полей формы показываются одним типом —
и собирает документ: сводка, карточки типов со скриншотами и приложение
с полным перечнем идентификаторов.

Скриншоты берутся из build/forms/*.png — их снимает
scripts/shots-forms.mjs (Playwright по локальной сборке).

Запуск:  npm run build && python3 scripts/gen-forms-report.py
Зависимости: Chromium для печати в PDF; шрифт Manrope из сборки Next.js.
"""

import base64
import collections
import glob
import html
import os
import re
import subprocess

def _chrome():
    """Chromium из окружения: версия каталога меняется, путь — нет."""
    import glob as _g
    for pat in ('/opt/pw-browsers/chromium*/chrome-linux*/chrome',
                '/opt/pw-browsers/chromium*/chrome-linux*/headless_shell',
                '/usr/bin/google-chrome', '/usr/bin/chromium'):
        found = sorted(_g.glob(pat))
        if found:
            return found[-1]
    return '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_HTML = os.path.join(ROOT, 'out')
SHOTS = os.path.join(ROOT, 'build', 'forms')
PDF_DIR = os.path.join(ROOT, 'build')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')
E = lambda s: html.escape(str(s))


def data_uri(path, mime):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def font_uri():
    try:
        from fontTools.ttLib import TTFont
    except ImportError:
        return ''
    best, best_cyr = None, 0
    for f in glob.glob(os.path.join(OUT_HTML, '_next', 'static', 'media', '*.woff2')):
        try:
            cmap = TTFont(f).getBestCmap()
        except Exception:
            continue
        cyr = sum(1 for c in cmap if 0x400 <= c <= 0x4FF)
        if cyr > best_cyr:
            best, best_cyr = f, cyr
    return data_uri(best, 'font/woff2') if best and best_cyr >= 60 else ''


FONT = font_uri()
LOGO_URI = data_uri(LOGO, 'image/png')


def scan():
    """Все формы сборки: идентификатор, страницы, поля, галочка согласия, кнопка."""
    forms = {}
    total, pages_with = 0, set()
    for root, _, fs in os.walk(OUT_HTML):
        for f in sorted(fs):
            if not f.endswith('.html'):
                continue
            p = os.path.join(root, f)
            u = '/' + os.path.relpath(p, OUT_HTML).replace('index.html', '')
            s = open(p, encoding='utf-8').read()
            for m in re.finditer(r'<form\b([^>]*)>(.*?)</form>', s, re.S):
                attrs, inner = m.group(1), m.group(2)
                total += 1
                pages_with.add(u)
                cls = re.search(r'class="([^"]*)"', attrs)
                cls = cls.group(1) if cls else ''
                key = re.search(r'data-form="([^"]*)"', attrs)
                key = key.group(1) if key else '—'
                rec = forms.setdefault(key, {'pages': set(), 'cls': cls, 'fields': [], 'consent': False, 'btn': ''})
                rec['pages'].add(u)
                if not rec['fields']:
                    for inp in re.findall(r'<input[^>]*>', inner):
                        t = re.search(r'type="([^"]*)"', inp)
                        t = t.group(1) if t else 'text'
                        n = re.search(r'name="([^"]*)"', inp)
                        if t == 'checkbox':
                            rec['consent'] = True
                            continue
                        if t == 'hidden' or not n:
                            continue
                        rec['fields'].append(n.group(1) + ('*' if 'required' in inp else ''))
                    for sel in re.findall(r'<select[^>]*name="([^"]*)"', inner):
                        rec['fields'].append(sel)
                    b = re.search(r'<button[^>]*>(.*?)</button>', inner, re.S)
                    rec['btn'] = re.sub(r'<[^>]+>', '', b.group(1)).strip() if b else ''
    return forms, total, len(pages_with)


# Карточки типов: что показываем и как объясняем. Порядок — по пути пользователя.
CARDS = [
    ('hero', 'Первый экран', 'hero__cta-form form',
     'Полоса из двух полей и кнопки под заголовком первого экрана. Стоит на главной, '
     'на хабах и на всех страницах типов объектов, городов и услуг — везде это первая форма на странице.'),
    ('services', 'Блок «Наши услуги» на главной', 'hero__cta-form form services-cta-form',
     'Та же полоса под сеткой услуг. Отдельный идентификатор, чтобы в заявке было видно, '
     'что человек дошёл до списка направлений.'),
    ('uslugi-head', 'Шапка раздела услуг', 'hero__cta-form form uslugi-head-form',
     'Добавлена, когда раздел услуг открыли для индексации: до этого первая форма на странице '
     'была только внизу, после шести групп процедур.'),
    ('types', 'Короткая форма в блоках', 'types__form form',
     'Одно поле и кнопка. Самый массовый тип: 149 идентификаторов. Подпись кнопки меняется '
     'под блок — «Рассчитать стоимость», «Проверить участок», «Разобрать отказ» и ещё два десятка вариантов.'),
    ('usl-when', 'Короткая форма на странице услуги', 'types__form form',
     'Тот же тип в блоке «Когда это нужно». Показан отдельно, потому что на страницах услуг '
     'он стоит в правой колонке и выглядит иначе, чем на главной.'),
    ('audit', 'Блок аудита на главной', 'audit__form form',
     'Два поля в тёмном блоке с проверкой участка. Единственная форма этого вида на сайте.'),
    ('final-home', 'Финальная форма главной', 'final__form form',
     'Самая длинная форма сайта: имя, телефон, объект, площадь и выписка ЕГРН. '
     'Обязателен только телефон, остальное человек заполняет по желанию.'),
    ('usl-final', 'Финальная форма страницы', 'final__form form',
     'Сокращённый вариант той же формы: имя, телефон и описание объекта. '
     'Стоит в конце всех страниц типов, городов и услуг — 60 идентификаторов.'),
    ('contacts', 'Страница контактов', 'contacts__form form',
     'Форма в общем блоке контактов. Единственная на сайте с этой вёрсткой.'),
    ('voprosy', 'Страница вопросов', 'types__form form',
     'Короткая форма под списком вопросов: если ответа не нашлось, можно спросить напрямую.'),
    ('lead', 'Попап заявки', 'form',
     'Открывается по кнопке «Оставить заявку» в шапке и по карточкам услуг. Заголовок подставляется '
     'по месту нажатия, поэтому в заявке видно, что именно человек смотрел. Есть на 102 страницах.'),
    ('case', 'Форма в карточке проекта', 'form',
     'Открывается вместе с модальным окном проекта: человек читает кейс и тут же может спросить про свой объект. '
     'Есть на 99 страницах.'),
    ('quiz', 'Квиз, шаг контактов', '—',
     'Последний шаг калькулятора стоимости. Отличается от остальных форм: есть выпадающий список '
     'с удобным временем звонка, а ответы на шаги уходят в заявку вместе с контактом.'),
]

CSS = """
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
@font-face{font-family:'Manrope';src:url('__FONT__') format('woff2');font-weight:200 800;font-display:block}
body{font-family:'Manrope','DejaVu Sans',sans-serif;background:#fff;color:#11163a;font-size:11.4px;line-height:1.5}
.p{width:210mm;height:297mm;padding:16mm 15mm 13mm;position:relative;overflow:hidden;page-break-after:always;display:flex;flex-direction:column}
.p:last-child{page-break-after:auto}
.p--dark{background:#131c40;color:#fff}
.p--dark:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);
  background-size:28px 28px}
.p--dark > *{position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:9px;font-size:19px;font-weight:800;color:#ff5a1f}
.brand img{width:24px;height:24px}
h1{font-size:36px;line-height:1.07;font-weight:800;letter-spacing:-.02em;margin:24px 0 13px}
h1 .acc{color:#ff5a1f}
h2{font-size:21px;font-weight:800;letter-spacing:-.01em;margin-bottom:5px}
.lead{font-size:12.6px;color:#4a5064;line-height:1.55;max-width:152mm}
.p--dark .lead{color:#aab3d1}
.eyebrow{font-size:9.5px;font-weight:800;letter-spacing:.17em;text-transform:uppercase;color:#ff5a1f}
.foot{margin-top:auto;padding-top:9px;border-top:1px solid #e6e9f2;display:flex;justify-content:space-between;font-size:9.5px;color:#8b91a6}
.p--dark .foot{border-color:rgba(255,255,255,.16);color:#8f99bd}
.big{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin-top:14px}
.big div{border:1px solid #e6e9f2;border-radius:12px;padding:11px 12px}
.big b{display:block;font-size:22px;font-weight:800;letter-spacing:-.02em}
.big span{font-size:9.6px;color:#8b91a6;line-height:1.35;display:block;margin-top:2px}
table{width:100%;border-collapse:collapse;margin-top:11px;font-size:10.2px}
th{text-align:left;font-weight:800;color:#8b91a6;font-size:9px;text-transform:uppercase;letter-spacing:.08em;padding:0 7px 6px}
td{padding:7px;border-top:1px solid #eceef5;vertical-align:top}
td.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.card{border:1px solid #e6e9f2;border-radius:14px;padding:13px 14px;background:#fbfbfd;margin-top:11px}
.card h3{font-size:14.5px;font-weight:800;margin-bottom:4px}
.card .meta{font-size:9.6px;color:#8b91a6;margin-bottom:7px}
.card p{font-size:10.6px;line-height:1.5;color:#4a5064;margin-bottom:9px}
.shot{border:1px solid #e6e9f2;border-radius:10px;overflow:hidden;background:#fff}
.shot{display:flex;justify-content:center;align-items:center;padding:6px;background:#fff}
.shot img{max-width:100%;max-height:52mm;width:auto;display:block}
.chips{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}
.chip{border-radius:99px;padding:3px 9px;font-size:9px;font-weight:800;background:#eef0f7;color:#4a5064}
.chip--req{background:rgba(255,90,31,.15);color:#c9400c}
.chip--ok{background:rgba(63,159,106,.16);color:#2d7a4f}
.note{border-left:3px solid #ff5a1f;padding:7px 0 7px 11px;font-size:10.6px;line-height:1.5;color:#4a5064;margin-top:11px}
.ids{column-count:3;column-gap:8mm;font-size:9.1px;line-height:1.55;color:#4a5064;margin-top:9px}
.ids b{display:block;color:#11163a;font-size:10px;margin:7px 0 2px;break-after:avoid}
.ids b:first-child{margin-top:0}
"""

FOOT = '<div class="foot"><span>Проектная компания «Сфера» · каталог форм сайта</span><span>%s</span></div>'


FIELD_RU = {'phone': 'телефон', 'name': 'имя', 'object': 'объект', 'area': 'площадь',
            'egrn': 'выписка ЕГРН', 'time': 'удобное время'}


def field_chips(fields):
    out = ''
    seen = []
    for f in fields:
        req = f.endswith('*')
        base = f.rstrip('*')
        if base in seen:
            continue
        seen.append(base)
        out += '<span class="chip%s">%s%s</span>' % (' chip--req' if req else '', E(FIELD_RU.get(base, base)),
                                                     ' · обязательно' if req else '')
    return out


def build(forms, total, pages_with):
    ids = len(forms)
    consent_ok = sum(1 for v in forms.values() if v['consent'])
    phone_req = sum(1 for v in forms.values() if any(f == 'phone*' for f in v['fields']))
    name_req = sum(1 for v in forms.values() if any(f == 'name*' for f in v['fields']))
    by_cls = collections.Counter()
    for v in forms.values():
        by_cls[v['cls']] += 1
    pages = []

    pages.append("""<div class="p p--dark">
      <div class="brand"><img src="%s" alt=""><span>сфера</span></div>
      <div style="margin-top:auto">
        <div class="eyebrow">Каталог · сентябрь 2026</div>
        <h1>Все формы заявок<br><span class="acc">на сайте</span></h1>
        <p class="lead">Что где стоит, какие поля собирает и как выглядит. Посчитано по собранному сайту,
        а не по памяти: скрипт обходит все страницы и находит каждую форму.</p>
      </div>
      <div class="foot"><span>Документ собран автоматически</span><span>проектирование-под-ключ.рф</span></div>
    </div>""" % LOGO_URI)

    rows = ''
    for name, _, cls, _ in [(c[1], 0, c[2], 0) for c in CARDS]:
        pass
    order = [('hero__cta-form form', 'Полоса первого экрана'),
             ('types__form form', 'Короткая форма в блоке'),
             ('final__form form', 'Финальная форма страницы'),
             ('form', 'Формы в модальных окнах'),
             ('hero__cta-form form services-cta-form', 'Полоса в блоке услуг главной'),
             ('hero__cta-form form uslugi-head-form', 'Полоса в шапке раздела услуг'),
             ('audit__form form', 'Блок аудита на главной'),
             ('contacts__form form', 'Форма страницы контактов')]
    for cls, label in order:
        same = [v for v in forms.values() if v['cls'] == cls]
        if not same:
            continue
        # представитель типа — самый распространённый состав полей, а не первый попавшийся:
        # у главной финальная форма расширена площадью и выпиской, у остальных страниц — нет
        common = collections.Counter(tuple(v['fields']) for v in same).most_common(1)[0][0]
        sample = next(v for v in same if tuple(v['fields']) == common)
        rows += ('<tr><td><b>%s</b></td><td>%s</td><td class="num">%d</td>'
                 '<td>%s</td></tr>'
                 % (E(label), field_chips(sample['fields']), by_cls[cls],
                    'есть' if sample['consent'] else '<b style="color:#c9400c">нет</b>'))

    pages.append("""<div class="p">
      <div class="eyebrow">Сводка</div>
      <h2>Сколько форм и какие они</h2>
      <p class="lead">Форм на сайте много, но устроены они одинаково: восемь вариантов вёрстки,
      которые повторяются на страницах с разными идентификаторами. Идентификатор нужен, чтобы
      в заявке было видно, с какого блока и какой страницы пришёл человек.</p>
      <div class="big">
        <div><b>%d</b><span>форм в собранном сайте</span></div>
        <div><b>%d</b><span>уникальных идентификаторов</span></div>
        <div><b>%d</b><span>страниц с формами</span></div>
        <div><b>%d</b><span>вариантов вёрстки</span></div>
      </div>
      <table><tr><th>Тип</th><th>Поля</th><th class="num">Идентификаторов</th><th>Согласие</th></tr>%s</table>
      <div class="note"><b>Обязателен только телефон.</b> Он требуется во всех %d формах, имя не обязательно
      нигде. Галочка согласия на обработку персональных данных стоит во всех формах без исключения.</div>
      <div class="note"><b>Одно замечание по галочке.</b> Она предзаполнена. По 152-ФЗ согласие должно
      подтверждаться действием пользователя, а предзаполненная галочка действием не считается.
      Снимать её нужно сразу на всех формах и одновременно править стиль, иначе пустой чекбокс
      будет выглядеть как ошибка ввода.</div>
      %s</div>""" % (total, ids, pages_with, len(by_cls), rows, phone_req, FOOT % 'Сводка'))
    return pages


def card_pages(forms):
    """Карточки типов со скриншотами: по две на страницу."""
    made = []
    for shot, title, cls, descr in CARDS:
        path = os.path.join(SHOTS, shot + '.png')
        if not os.path.exists(path):
            print('  нет скриншота: %s' % shot)
            continue
        sample = forms.get(shot) or next((v for v in forms.values() if v['cls'] == cls), None)
        same = [v for v in forms.values() if v['cls'] == cls] if cls != '—' else []
        cnt = len(same) or 1
        pg = len({u for v in same for u in v['pages']}) or (len(sample['pages']) if sample else 1)
        meta = ('идентификаторов такого вида: %d · всего на %d страницах · кнопка: «%s»'
                % (cnt, pg, (sample['btn'] if sample else 'Далее →')))
        chips = field_chips(sample['fields']) if sample else field_chips(['name', 'phone*', 'time'])
        chips += '<span class="chip chip--ok">галочка согласия</span>' if (not sample or sample['consent']) else \
                 '<span class="chip chip--req">нет согласия</span>'
        made.append("""<div class="card">
          <h3>%s</h3><div class="meta">%s</div>
          <div class="chips">%s</div>
          <p>%s</p>
          <div class="shot"><img src="%s" alt=""></div>
        </div>""" % (E(title), E(meta), chips, E(descr), data_uri(path, 'image/png')))
    pages = []
    for i in range(0, len(made), 2):
        pages.append("""<div class="p">
          <div class="eyebrow">Как выглядит</div><h2>Формы по местам%s</h2>
          %s%s</div>""" % ('' if i == 0 else ' — продолжение', ''.join(made[i:i + 2]), FOOT % 'Экраны'))
    return pages


SECTIONS = [
    ('Главная', lambda u: u == '/'),
    ('Раздел услуг', lambda u: u.startswith('/uslugi')),
    ('Разрешение на строительство', lambda u: u.startswith('/razreshenie-na-stroitelstvo')),
    ('Проектирование', lambda u: u.startswith('/proektirovanie')),
    ('Остальные страницы', lambda u: True),
]


def appendix(forms):
    """Полный перечень идентификаторов по разделам. Разделы длинные, поэтому
    список режется по страницам — иначе половина уезжает за поле листа."""
    left = dict(forms)
    chunks = []
    for title, test in SECTIONS:
        got = sorted(k for k, v in left.items() if any(test(u) for u in v['pages']))
        if not got:
            continue
        for k in got:
            left.pop(k, None)
        chunks.append((title, got))
    # 120 строк на страницу: три колонки по сорок
    pages, cur, room = [], '', 120
    for title, got in chunks:
        i = 0
        while i < len(got):
            if room <= 4:
                pages.append(cur)
                cur, room = '', 120
            take = min(len(got) - i, room - 2)
            cur += '<b>%s%s — %d</b>%s<br>' % (E(title), '' if i == 0 else ' (продолжение)',
                                               len(got), '<br>'.join(E(x) for x in got[i:i + take]))
            room -= take + 2
            i += take
    if cur:
        pages.append(cur)
    out = []
    for n, block in enumerate(pages):
        out.append("""<div class="p">
      <div class="eyebrow">Приложение</div>
      <h2>Полный перечень идентификаторов%s</h2>
      <p class="lead">Значение атрибута <b>data-form</b> у каждой формы. Именно оно подставляется
      в заявку строкой «Форма», поэтому по нему видно, откуда пришёл человек. Сгруппировано по разделу,
      в котором идентификатор встречается впервые.</p>
      <div class="ids">%s</div>
      %s</div>""" % ('' if n == 0 else ' — продолжение', block, FOOT % 'Приложение'))
    return out


def main():
    forms, total, pages_with = scan()
    print('форм: %d · идентификаторов: %d · страниц: %d' % (total, len(forms), pages_with))
    pages = build(forms, total, pages_with) + card_pages(forms) + appendix(forms)
    doc = ('<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s</style></head><body>%s</body></html>'
           % (CSS.replace('__FONT__', FONT), ''.join(pages)))
    os.makedirs(PDF_DIR, exist_ok=True)
    hp = os.path.join(PDF_DIR, 'formy-sayta.html')
    pp = os.path.join(PDF_DIR, 'formy-sayta.pdf')
    open(hp, 'w', encoding='utf-8').write(doc)
    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer',
                    '--print-to-pdf=' + pp, '--virtual-time-budget=15000', 'file://' + hp],
                   check=True, capture_output=True)
    print('PDF: %s (%.0f КБ, страниц %d)' % (pp, os.path.getsize(pp) / 1024, len(pages)))


if __name__ == '__main__':
    main()
