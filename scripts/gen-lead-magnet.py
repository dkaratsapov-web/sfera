#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Сборка PDF-лид-магнитов из content/lead-magnets/*.md.

Исходник — content/lead-magnets/plan-rns.md (правится как обычный текст),
на выходе — PDF в фирменном стиле: тёмная обложка с чертёжной сеткой,
светлые развороты с карточками шагов и чек-листом, тёмная страница контактов.

Запуск:  python3 scripts/gen-lead-magnet.py [имя-исходника]
         без аргумента собирается plan-rns; для посевов в MAX —
         magnit-budget, magnit-magazin, magnit-ritejl, magnit-sklad-vybor,
         magnit-sklad
Зависимости: Chromium (печать в PDF); шрифт Manrope берётся из сборки Next.js
             (out/_next/static/media/*.woff2), поэтому сначала `npm run build`.
             Для интерактивных полей в рабочем листе — pypdf и reportlab;
             без них PDF соберётся, поля просто не появятся.
"""

import base64
import glob
import html
import io
import json
import os
import re
import subprocess
import sys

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
TITLE = ''
SUBJECT = ''
COLOR_INK = (0.07, 0.09, 0.23)     # тёмно-синий, как заголовки
COLOR_LIGHT = (1, 1, 1)            # итог стоит на тёмной плашке
NAME = sys.argv[1] if len(sys.argv) > 1 else 'plan-rns'
SRC = os.path.join(ROOT, 'content', 'lead-magnets', NAME + '.md')
OUT_DIR = os.path.join(ROOT, 'build')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')


def data_uri(path, mime):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def font_uri():
    """Manrope с кириллицей из сборки Next.js — фирменная типографика в PDF."""
    try:
        from fontTools.ttLib import TTFont
    except ImportError:
        return ''
    best, best_cyr = None, 0
    for f in glob.glob(os.path.join(ROOT, 'out', '_next', 'static', 'media', '*.woff2')):
        try:
            cmap = TTFont(f).getBestCmap()
        except Exception:
            continue
        cyr = sum(1 for c in cmap if 0x400 <= c <= 0x4FF)
        if cyr > best_cyr:
            best, best_cyr = f, cyr
    return data_uri(best, 'font/woff2') if best and best_cyr >= 60 else ''


def parse(md):
    meta = {}
    if md.startswith('---'):
        head, md = md.split('---', 2)[1], md.split('---', 2)[2]
        for line in head.strip().split('\n'):
            if ': ' in line:
                k, v = line.split(': ', 1)
                meta[k.strip()] = v.strip()
    sections = []
    for chunk in re.split(r'^## ', md, flags=re.M)[1:]:
        first, body = chunk.split('\n', 1)
        kind, _, title = first.partition('.')
        sections.append({'kind': kind.strip(), 'title': title.strip(), 'body': body.strip()})
    return meta, sections


def inline(t):
    return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', html.escape(t))


def text_of(body):
    return ' '.join(l.strip() for l in body.split('\n') if l.strip())


def money(text):
    """Порядок суммы из строки вида «36–57 млн ₽», «до 2,5 млн ₽», «от 17 тыс. ₽».

    Нужен только для длины полосы, поэтому у вилки берём середину, а «по
    расчёту» и прочие слова без чисел честно дают ноль — полосы не будет.
    """
    t = text.replace('\u00a0', ' ').replace(',', '.')
    nums = [float(x) for x in re.findall(r'\d+(?:\.\d+)?', t)]
    if not nums:
        return 0.0
    mult = 1e6 if 'млн' in t else 1e3 if 'тыс' in t else 1.0
    nums = nums[:2] if len(nums) > 1 and ('–' in t or '-' in t) else nums[:1]
    return sum(nums) / len(nums) * mult


def build(meta, sections):
    steps = [s for s in sections if s['kind'] == 'step']
    note = next((s for s in sections if s['kind'] == 'note'), None)
    check = next((s for s in sections if s['kind'] == 'checklist'), None)
    checknote = next((s for s in sections if s['kind'] == 'checknote'), None)

    fu = font_uri()
    face = ("@font-face{font-family:'Manrope';src:url('%s') format('woff2');"
            "font-weight:200 800;font-display:block}" % fu) if fu else ''
    family = "'Manrope','DejaVu Sans',sans-serif" if fu else "'DejaVu Sans',sans-serif"
    logo = data_uri(LOGO, 'image/png')

    def card(i, s):
        return ("""<div class="card">
             <span class="card__num">%d</span>
             <div class="card__text"><h3>%s</h3><p>%s</p></div>
           </div>""" % (i, html.escape(s['title']), inline(text_of(s['body']))))

    # Шаги режем на страницы по объёму текста: у одних магнитов десять коротких
    # пунктов, у других девять развёрнутых — на один лист они не помещаются.
    LIMIT = int(meta.get('steps_limit', 1700))
    chunks, cur, room = [], [], LIMIT
    for i, st in enumerate(steps, 1):
        size = len(st['title']) + len(text_of(st['body']))
        if cur and size > room:
            chunks.append(cur)
            cur, room = [], LIMIT
        cur.append((i, st))
        room -= size
    if cur:
        chunks.append(cur)
    steps_pages = [''.join(card(i, st) for i, st in ch) for ch in chunks]

    def runfoot(section):
        return ('<div class="runfoot"><span>%s</span><span>%s</span></div>'
                % (html.escape(meta.get('running_title', '')), html.escape(section)))

    # Страница расчёта — необязательная. Сумм мы не печатаем: цены зависят
    # от объекта и региона, и выдуманная цифра в лид-магните дороже, чем её
    # отсутствие. Даём структуру: статья, от чего зависит, пустое поле.
    calc = next((s for s in sections if s['kind'] == 'calc'), None)
    calcnote = next((s for s in sections if s['kind'] == 'calcnote'), None)
    calc_html = ''
    struct_html = ''
    if calc:
        parsed = []
        for line in re.findall(r'^- (.+)$', calc['body'], flags=re.M):
            parts = [x.strip() for x in line.split('|')]
            name, dep = parts[0], parts[1] if len(parts) > 1 else ''
            val = parts[2] if len(parts) > 2 else ''
            parsed.append((name, dep, val, name.startswith('=')))

        weights = [0 if t else money(v) for (n, d, v, t) in parsed]
        # Доля считается от итоговой строки: «55 %» у коробки — это понятная
        # величина, тогда как доля от самой дорогой статьи ничего не говорит.
        base = next((money(v) for (n, d, v, t) in parsed if t), 0) or sum(weights)

        rows = []
        for (name, dep, val, total), w in zip(parsed, weights):
            bar = ''
            if base and w and not total:
                share = 100.0 * w / base
                if share >= 1:
                    bar = '<b class="calc__share">%.0f&#8201;%%</b>' % share
            rows.append('<tr%s><td class="calc__name">%s</td><td class="calc__dep">%s</td>'
                        '<td class="calc__val">%s%s</td>'
                        '<td class="calc__fill"><span class="calc__box" data-fill="%d"></span></td></tr>'
                        % (' class="calc__total"' if total else '',
                           inline(name.lstrip('= ').strip()), inline(dep), inline(val), bar,
                           len(rows)))
        # Структура бюджета: пять крупнейших статей плюс «прочее».
        struct_html = ''
        if base:
            items = sorted(((n.lstrip('= ').strip(), w) for (n, d, v, t), w
                            in zip(parsed, weights) if not t and w),
                           key=lambda x: -x[1])
            shades = ['#ff5a1f', '#ff8a5c', '#ffb092', '#ffd0bc', '#ffe6dc']
            top5 = items[:5]
            rest = sum(w for _, w in items[5:])
            seg, leg = [], []
            for i, (n, w) in enumerate(top5):
                share = 100.0 * w / base
                seg.append('<i style="width:%.1f%%;background:%s"></i>' % (share, shades[i]))
                leg.append('<span><u style="background:%s"></u>%s&nbsp;<b>%.0f&#8201;%%</b></span>'
                           % (shades[i], html.escape(n), share))
            if rest:
                share = 100.0 * rest / base
                seg.append('<i style="width:%.1f%%;background:#c9cfe0"></i>' % share)
                leg.append('<span><u style="background:#c9cfe0"></u>Остальные статьи&nbsp;'
                           '<b>%.0f&#8201;%%</b></span>' % share)
            struct_html = ('<div class="struct"><div class="struct__bar">%s</div>'
                           '<div class="struct__legend">%s</div></div>'
                           % (''.join(seg), ''.join(leg)))

        calc_html = ('<table class="calc%s"><thead><tr><th>Статья</th>'
                     '<th>От чего зависит</th><th>Ориентир по рынку</th>'
                     '<th>Ваша цифра</th></tr></thead>'
                     '<tbody>%s</tbody></table>'
                     % (' calc--tight' if len(rows) > 12 else '', ''.join(rows)))
    calcnote_html = ('<div class="callout">%s</div>' % inline(text_of(calcnote['body']))) if calcnote else ''
    calc_page = ''
    if calc:
        calc_page = ('<div class="page"><p class="eyebrow">%s</p><h2 class="h-page">%s</h2>'
                     '%s%s%s%s</div>'
                     % (html.escape(meta.get('calc_eyebrow', 'Примерный расчёт')),
                        html.escape(meta.get('calc_title', '')),
                        struct_html, calc_html, calcnote_html, runfoot('Расчёт')))

    note_html = '<div class="callout">%s</div>' % inline(text_of(note['body'])) if note else ''
    items = re.findall(r'^- (.+)$', check['body'], flags=re.M) if check else []
    check_html = ''.join('<li><span class="box"></span><span>%s</span></li>' % inline(x) for x in items)
    checknote_html = '<div class="callout">%s</div>' % inline(text_of(checknote['body'])) if checknote else ''

    brand = ('<div class="brand"><img src="%s" alt="" style="width:26px;height:26px">'
             '<span>сфера</span></div>' % logo)

    def steps_page(cards_html, last, n, count):
        tail = (note_html if last else '') + runfoot('Порядок и состав')
        title = html.escape(meta.get('steps_title', '')) + ('' if n == 0 else ' — продолжение')
        tight = (' cards--tight cards--dense' if count > 8
                 else ' cards--tight' if count > 6 else '')
        return ('<div class="page"><p class="eyebrow">%s</p><h2 class="h-page">%s</h2>'
                '<div class="cards%s">%s</div>%s</div>'
                % (html.escape(meta.get('steps_eyebrow', '')), title, tight, cards_html, tail))

    steps_section = ''.join(steps_page(c, i == len(steps_pages) - 1, i, len(chunks[i]))
                            for i, c in enumerate(steps_pages))

    m = lambda k: html.escape(meta.get(k, ''))

    return """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
%(face)s
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:A4;margin:0}
html,body{margin:0;padding:0}
body{font-family:%(family)s;color:#1c1e26;font-size:10.2pt;line-height:1.55;-webkit-font-smoothing:antialiased}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;padding:20mm 18mm 26mm}
.page:last-child{page-break-after:auto}
h1,h2,h3{margin:0;font-weight:800;line-height:1.14;color:#11163a}
p{margin:0}
b{font-weight:800}

/* ——— тёмные страницы ——— */
.dark{background:#131c40;color:#fff;padding-bottom:20mm}
.dark:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);
  background-size:26px 26px}
.dark:after{content:'';position:absolute;right:-60mm;top:-40mm;width:150mm;height:150mm;border-radius:50%%;
  background:radial-gradient(circle,rgba(255,90,31,.16),transparent 68%%)}
.dark > *{position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:11px;font-size:21pt;font-weight:800;color:#ff5a1f;letter-spacing:.01em}

.badge{display:inline-block;margin-top:26mm;border:1.6px solid #ff5a1f;color:#ff5a1f;border-radius:99px;
  padding:8px 18px;font-size:8.6pt;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.cover h1{margin-top:12mm;font-size:33pt;color:#fff;letter-spacing:-.015em}
.cover h1 .acc{color:#ff5a1f;display:block}
.cover__lead{margin-top:9mm;font-size:11.4pt;line-height:1.6;color:#c3cadf;max-width:118mm}

/* декор обложки */
.mock{position:absolute;left:18mm;bottom:34mm;width:74mm;background:#1b2450;border:1px solid #2c3768;
  border-radius:14px;padding:14px 16px;z-index:3}
.mock__t{display:flex;align-items:center;gap:9px;font-size:7.6pt;font-weight:800;letter-spacing:.14em;
  text-transform:uppercase;color:#c3cadf;margin-bottom:11px}
.mock__t i{display:block;width:20px;height:4px;border-radius:99px;background:#ff5a1f}
.mock__row{display:flex;align-items:center;gap:9px;margin-bottom:8px}
.mock__box{width:12px;height:12px;border-radius:3px;border:1.6px solid #ff5a1f;flex:0 0 12px}
.mock__box--on{background:#ff5a1f;position:relative}
.mock__box--on:after{content:'';position:absolute;left:3.4px;top:1.2px;width:3.4px;height:6.4px;
  border:solid #fff;border-width:0 1.7px 1.7px 0;transform:rotate(42deg)}
.mock__line{height:5px;border-radius:99px;background:#39436f}
.grid-deco{position:absolute;right:-16mm;bottom:46mm;width:96mm;height:72mm;z-index:2;
  background-image:linear-gradient(rgba(255,90,31,.5) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(255,90,31,.5) 1px,transparent 1px);
  background-size:24mm 12mm;border-top:1px solid rgba(255,90,31,.5);border-left:1px solid rgba(255,90,31,.5)}
.grid-deco:after{content:'';position:absolute;left:24mm;top:12mm;width:12mm;height:6mm;background:rgba(255,90,31,.4)}
.cover__foot{position:absolute;left:18mm;right:18mm;bottom:16mm;display:flex;justify-content:space-between;
  border-top:1px solid rgba(255,255,255,.14);padding-top:12px;font-size:8.8pt;color:#9aa3c4;z-index:3}

/* ——— светлые страницы ——— */
.eyebrow{font-size:8.6pt;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#ff5a1f;margin-bottom:7px}
.h-page{font-size:20pt;margin-bottom:6mm}
.card{display:flex;gap:12px;background:#f6f7fb;border:1px solid #e9ebf2;border-radius:11px;
  padding:8.5px 14px;margin-bottom:4px;page-break-inside:avoid}
.card__num{flex:0 0 21px;height:21px;border-radius:6px;background:#ff5a1f;color:#fff;font-weight:800;
  font-size:9.6pt;display:flex;align-items:center;justify-content:center;margin-top:2px}
.card h3{font-size:10.6pt;margin-bottom:2px}
.card p{font-size:8.8pt;line-height:1.42;color:#3d4356}
.cards--tight .card{padding:6px 12px;margin-bottom:2.5px;gap:10px;border-radius:9px}
.cards--tight .card__num{flex:0 0 19px;height:19px;font-size:8.8pt;border-radius:5px;margin-top:1px}
.cards--tight .card h3{font-size:9.7pt;margin-bottom:1px}
.cards--tight .card p{font-size:8.1pt;line-height:1.34}
.cards--tight + .callout{padding:9px 14px;font-size:8.6pt}
/* Десять карточек на листе: дальше ужимать некуда, но разносить их
   по двум страницам хуже — порядок читается целиком, одним взглядом. */
.cards--dense .card{padding:4.5px 11px;margin-bottom:2px;gap:9px;border-radius:8px}
.cards--dense .card__num{flex:0 0 18px;height:18px;font-size:8.4pt;border-radius:5px;margin-top:1px}
.cards--dense .card h3{font-size:9.3pt;margin-bottom:0}
.cards--dense .card p{font-size:7.7pt;line-height:1.3}
.cards--dense + .callout{padding:8px 13px;font-size:8.2pt;line-height:1.42}
.calc--tight + .callout{padding:8px 13px;font-size:8.3pt;line-height:1.44;margin-top:5px}
.callout{background:#f6f7fb;border-left:3px solid #ff5a1f;border-radius:0 10px 10px 0;padding:11px 15px;
  font-size:8.9pt;line-height:1.5;color:#3d4356;margin-top:8px}
.callout b{color:#11163a}

.calc{width:100%%;border-collapse:collapse;margin-bottom:3mm}
.calc th{text-align:left;font-size:7.6pt;font-weight:800;letter-spacing:.12em;text-transform:uppercase;
  color:#6b7288;padding:0 8px 7px;border-bottom:1.6px solid #ff5a1f}
.calc th:nth-child(3){width:38mm}
.calc th:last-child{text-align:right;width:21mm}
.calc td{padding:6px 8px;border-bottom:1px dashed #e2e5ee;vertical-align:top}
.calc__name{font-size:9.1pt;font-weight:800;color:#11163a;width:40mm}
.calc__dep{font-size:8pt;line-height:1.38;color:#3d4356}
.calc__val{font-size:8.8pt;font-weight:800;color:#ff5a1f;width:38mm;line-height:1.35}
/* Вес статьи в бюджете: полоса длиной от самой дорогой строки. Так видно
   без процентов, что коробка — половина сметы, а площадка — десятая часть. */
.calc__share{display:inline-block;margin-left:6px;padding:1px 5px;border-radius:4px;
  background:#fff0e9;font-size:7pt;font-weight:800;color:#d8471a;white-space:nowrap;vertical-align:1.5px}
/* Структура бюджета одной полосой: доли статей видно до того, как
   начнёшь читать таблицу. Одна шкала от насыщенного к светлому — это
   части одного целого, а не разные сущности. */
.struct{margin:0 0 4mm}
.struct__bar{display:flex;height:11px;border-radius:6px;overflow:hidden;background:#eceff6}
.struct__bar i{display:block;height:100%%}
.struct__legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px}
.struct__legend span{display:flex;align-items:center;gap:5px;font-size:7.6pt;color:#3d4356}
.struct__legend u{width:8px;height:8px;border-radius:2.5px;text-decoration:none}
.struct__legend b{color:#11163a;font-weight:800}
.calc__fill{width:21mm;background:#fff8f4}
.calc__box{display:block;height:15px;border:1px solid #ffc7ad;border-radius:5px;background:#fff}
.calc tbody tr:nth-child(even) td{background:#fafbfd}
.calc tbody tr:nth-child(even) .calc__fill{background:#fff5ef}
.calc tbody tr:last-child td{border-bottom:0}
.calc__total td{background:#11163a;border-top:0;border-bottom:0;padding-top:9px;padding-bottom:9px}
.calc tbody tr.calc__total:nth-child(even) td{background:#11163a}
.calc__total .calc__name{color:#fff}
.calc__total .calc__dep{color:#aeb4c8}
.calc__total .calc__val{font-size:10.4pt;color:#ff7a44}
.calc__total td:first-child{border-radius:9px 0 0 9px}
.calc__total td:last-child{border-radius:0 9px 9px 0}
.calc tbody tr.calc__total .calc__fill{background:transparent}
.calc__total .calc__box{border-color:#5b628a;background:#1b2250}
/* Длинный лист: строк больше дюжины — ужимаем, чтобы заметка под таблицей
   не наехала на колонтитул. */
.calc--tight td{padding:3px 8px}
.calc--tight .calc__name{font-size:8.6pt}
.calc--tight .calc__dep{font-size:7.5pt;line-height:1.32}
.calc--tight .calc__val{font-size:8.4pt}
.calc--tight .calc__box{height:12px}
.calc--tight .calc__bar{margin-top:2.5px}
.calc--tight .calc__weight{height:2.2px}
.calc--tight .calc__total td{padding-top:7px}
.check{list-style:none;margin:0;padding:0}
.check li{display:flex;align-items:flex-start;gap:12px;padding:9px 0;border-bottom:1px dashed #e2e5ee;
  font-size:10pt;page-break-inside:avoid}
.check li:last-child{border-bottom:0}
.box{flex:0 0 15px;width:15px;height:15px;border:1.8px solid #ff5a1f;border-radius:4px;margin-top:1px}

.runfoot{position:absolute;left:18mm;right:18mm;bottom:14mm;display:flex;justify-content:space-between;
  border-top:1px solid #e9ebf2;padding-top:10px;font-size:8.4pt;color:#9aa1b4}

/* ——— финальная страница ——— */
.final h1{margin-top:22mm;font-size:26pt;color:#fff;max-width:130mm}
.final h1 span{display:block}
.final__lead{margin-top:8mm;font-size:11pt;line-height:1.62;color:#c3cadf;max-width:118mm}
.contact{margin-top:11mm;background:#1b2450;border:1px solid #2c3768;border-radius:16px;padding:20px 24px;max-width:150mm}
.contact__row{display:flex;gap:10px;font-size:10.4pt;margin-bottom:7px;color:#e8ebf6}
.contact__row b{color:#ff5a1f;font-weight:800;min-width:52px}
.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
.btn{background:#ff5a1f;color:#fff;border-radius:99px;padding:11px 22px;font-size:10pt;font-weight:800;text-decoration:none}
.btn--ghost{background:transparent;border:1.4px solid #ff5a1f;color:#ff5a1f;padding:10px 18px;font-size:9.4pt}
.final__foot{position:absolute;left:18mm;right:18mm;bottom:16mm;border-top:1px solid rgba(255,255,255,.14);
  padding-top:12px;font-size:8.4pt;color:#8d96b8;z-index:3}
</style></head><body>

<div class="page dark cover">
  %(brand)s
  <span class="badge">%(badge)s</span>
  <h1>%(t1)s<span class="acc">%(t2)s</span><span class="acc">%(t3)s</span></h1>
  <p class="cover__lead">%(lead)s</p>
  <div class="grid-deco"></div>
  <div class="mock">
    <div class="mock__t"><i></i>%(cover_chip)s</div>
    <div class="mock__row"><span class="mock__box mock__box--on"></span><span class="mock__line" style="width:78%%"></span></div>
    <div class="mock__row"><span class="mock__box mock__box--on"></span><span class="mock__line" style="width:66%%"></span></div>
    <div class="mock__row"><span class="mock__box mock__box--on"></span><span class="mock__line" style="width:72%%"></span></div>
    <div class="mock__row"><span class="mock__box"></span><span class="mock__line" style="width:58%%"></span></div>
    <div class="mock__row"><span class="mock__box"></span><span class="mock__line" style="width:70%%"></span></div>
  </div>
  <div class="cover__foot"><span>Проектная компания «Сфера» · 1500+ проектов с 2014</span><span>%(site)s</span></div>
</div>

%(steps_pages)s

%(calc_page)s

<div class="page">
  <p class="eyebrow">%(check_eyebrow)s</p>
  <h2 class="h-page">%(check_title)s</h2>
  <ul class="check">%(check)s</ul>
  %(checknote)s
  %(foot_check)s
</div>

<div class="page dark final">
  %(brand)s
  <h1>%(f1)s<span>%(f2)s</span></h1>
  <p class="final__lead">%(flead)s</p>
  <div class="contact">
    <div class="contact__row"><b>Тел:</b><span>%(phone)s</span></div>
    <div class="contact__row"><b>Сайт:</b><span>%(site)s</span></div>
    <div class="contact__row"><b>Почта:</b><span>%(email)s</span></div>
    <div class="btns">
      <a class="btn" href="https://%(site)s/">Бесплатно проверить ваш участок →</a>
      <a class="btn btn--ghost" href="https://t.me/Sferaproekt">Написать в Telegram</a>
    </div>
  </div>
  <div class="final__foot">%(disc)s</div>
</div>
</body></html>""" % {
        'face': face, 'family': family, 'brand': brand,
        'badge': m('badge'), 't1': m('title_1'), 't2': m('title_2'), 't3': m('title_3'),
        'lead': m('lead'), 'site': m('site'), 'phone': m('phone'), 'email': m('email'),
        'cover_chip': m('cover_chip') or 'План РНС',
        'steps_pages': steps_section, 'calc_page': calc_page,
        'note': note_html, 'foot_steps': runfoot('Порядок'),
        'check_eyebrow': m('check_eyebrow'), 'check_title': m('check_title'),
        'check': check_html, 'checknote': checknote_html, 'foot_check': runfoot('Чек-лист'),
        'f1': m('final_title_1'), 'f2': m('final_title_2'), 'flead': m('final_lead'),
        'disc': m('disclaimer'),
    }


# ── Интерактивные поля ────────────────────────────────────────────────────
# Рабочий лист должен быть рабочим: цифры вписываются прямо в PDF, а итог
# пересчитывается сам. Печать и ручка при этом никуда не деваются — поля
# нарисованы поверх тех же рамок, что видны на бумаге.

FIELD_JS = """
var ids = %s;
var sum = 0;
for (var i = 0; i < ids.length; i++) {
  var f = this.getField(ids[i]);
  if (!f) continue;
  var v = String(f.value).replace(/[^0-9.,-]/g, '').replace(',', '.');
  var n = parseFloat(v);
  if (!isNaN(n)) sum += n;
}
event.value = sum ? sum : '';
"""


def field_boxes(html_path):
    """Координаты полей ввода в точках PDF: страница, x, y, ширина, высота.

    Считает их сам браузер — верстка там же, где и рисуется лист, поэтому
    поля ложатся ровно в рамки, а не рядом с ними.
    """
    probe = ("var out=[];document.querySelectorAll('[data-fill]').forEach(function(el){"
             "var pg=el.closest('.page');var ps=[].slice.call(document.querySelectorAll('.page'));"
             "var r=el.getBoundingClientRect(),p=pg.getBoundingClientRect();"
             "out.push({page:ps.indexOf(pg),i:+el.dataset.fill,"
             "x:r.left-p.left,y:r.top-p.top,w:r.width,h:r.height,pw:p.width,ph:p.height});});"
             "document.title='FIELDS'+JSON.stringify(out);")
    patched = html_path + '.probe.html'
    src = open(html_path, encoding='utf-8').read()
    open(patched, 'w', encoding='utf-8').write(
        src.replace('</body>', '<script>' + probe + '</script></body>'))
    res = subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox', '--dump-dom',
                          '--virtual-time-budget=5000', 'file://' + patched],
                         capture_output=True, text=True)
    os.remove(patched)
    m = re.search(r'FIELDS(\[.*?\])</title>', res.stdout, flags=re.S)
    return json.loads(m.group(1)) if m else []


def add_fields(pdf_path, boxes):
    """Накладывает на готовый PDF поля ввода и автосумму в строке итога.

    Поля рисует reportlab отдельным листом, а переносим мы их аннотациями:
    слияние содержимого страниц интерактивность не переносит.
    """
    try:
        from pypdf import PdfReader, PdfWriter
        from pypdf.generic import (NameObject, DictionaryObject, TextStringObject,
                                   ArrayObject, BooleanObject)
        from reportlab.pdfgen import canvas
        from reportlab.lib.pagesizes import A4
    except ImportError:
        print('Поля не добавлены: нет pypdf или reportlab (pip install pypdf reportlab)')
        return

    by_page = {}
    for b in boxes:
        by_page.setdefault(b['page'], []).append(b)

    reader = PdfReader(pdf_path)
    writer = PdfWriter(clone_from=reader)
    pw, ph = A4
    all_fields = ArrayObject()
    rows, total_name = [], None
    acro_src = None

    for n, items in sorted(by_page.items()):
        if n >= len(writer.pages):
            continue
        items = sorted(items, key=lambda x: x['i'])
        last_i = items[-1]['i']
        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=A4)
        for b in items:
            k = pw / b['pw']                       # пиксели страницы → точки PDF
            name = 'row_%d' % b['i']
            is_total = b['i'] == last_i
            c.acroForm.textfield(
                name=name, value='',
                x=b['x'] * k + 1, y=ph - (b['y'] + b['h']) * k + 1,
                width=b['w'] * k - 2, height=b['h'] * k - 2,
                borderWidth=0, borderColor=None, fillColor=None,
                textColor=_rl_color(COLOR_LIGHT if is_total else COLOR_INK),
                fontSize=7.5, fontName='Helvetica-Bold',
                tooltip='Ваша цифра', forceBorder=False)
            (rows.append(name) if not is_total else None)
            if is_total:
                total_name = name
        c.showPage()
        c.save()
        buf.seek(0)
        ov = PdfReader(buf)
        acro_src = acro_src or ov.trailer['/Root'].get('/AcroForm')
        page = writer.pages[n]
        page_ref = page.indirect_reference
        annots = page.get(NameObject('/Annots'))
        if annots is None:
            annots = ArrayObject()
            page[NameObject('/Annots')] = annots
        for a in ov.pages[0].get('/Annots', []):
            obj = a.get_object()
            ref = writer._add_object(obj)
            obj[NameObject('/P')] = page_ref
            annots.append(ref)
            all_fields.append(ref)

    if not len(all_fields):
        return

    acro = DictionaryObject()
    acro[NameObject('/Fields')] = all_fields
    acro[NameObject('/NeedAppearances')] = BooleanObject(True)
    if acro_src is not None:
        src = acro_src.get_object()
        for key in ('/DR', '/DA'):
            if key in src:
                acro[NameObject(key)] = src.raw_get(key)

    # Автосумма: Acrobat считает итог сам, остальные просмотрщики просто
    # дают заполнить поле руками — поэтому оно остаётся редактируемым.
    if total_name:
        js = FIELD_JS % json.dumps(rows)
        for ref in all_fields:
            obj = ref.get_object()
            if obj.get('/T') == total_name:
                obj[NameObject('/AA')] = DictionaryObject({
                    NameObject('/C'): DictionaryObject({
                        NameObject('/S'): NameObject('/JavaScript'),
                        NameObject('/JS'): TextStringObject(js),
                    })
                })
                acro[NameObject('/CO')] = ArrayObject([ref])

    writer._root_object[NameObject('/AcroForm')] = writer._add_object(acro)
    writer.add_metadata({'/Title': TITLE, '/Author': 'Проектная компания «Сфера»',
                         '/Subject': SUBJECT, '/Creator': 'проектирование-под-ключ.рф'})
    with open(pdf_path, 'wb') as fh:
        writer.write(fh)
    print('Поля ввода: %d%s' % (len(all_fields), ', автосумма в итоге' if total_name else ''))


def _rl_color(rgb):
    from reportlab.lib.colors import Color
    return Color(*rgb)


def main():
    if not os.path.exists(SRC):
        sys.exit('Нет исходника: ' + SRC)
    meta, sections = parse(open(SRC, encoding='utf-8').read())
    os.makedirs(OUT_DIR, exist_ok=True)
    html_path = os.path.join(OUT_DIR, NAME + '.html')
    pdf_path = os.path.join(OUT_DIR, NAME + '.pdf')
    with open(html_path, 'w', encoding='utf-8') as fh:
        fh.write(build(meta, sections))
    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox',
                    '--no-pdf-header-footer', '--print-to-pdf=' + pdf_path,
                    '--virtual-time-budget=8000', 'file://' + html_path],
                   check=True, capture_output=True)
    global TITLE, SUBJECT
    TITLE = ' '.join(x for x in (meta.get('title_1'), meta.get('title_2'),
                                 meta.get('title_3')) if x)
    SUBJECT = meta.get('lead', '')
    boxes = field_boxes(html_path)
    if boxes:
        add_fields(pdf_path, boxes)
    print('PDF: %s (%.0f КБ)' % (pdf_path, os.path.getsize(pdf_path) / 1024))


if __name__ == '__main__':
    main()
