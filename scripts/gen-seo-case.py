# -*- coding: utf-8 -*-
"""
SEO-кейс в PDF: что сделано, какие цифры, где точки роста.

Данные — в content/seo-case.json, чтобы цифры правились отдельно от вёрстки.
Стиль общий с лид-магнитами: тёмная обложка, оранжевый акцент, Manrope.

Запуск: python3 scripts/gen-seo-case.py
"""

import base64
import glob
import html
import io
import json
import os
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
SRC = os.path.join(ROOT, 'content', 'seo-case.json')
OUT_DIR = os.path.join(ROOT, 'build')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')


def data_uri(path, mime):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def font_uri():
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


E = html.escape

CSS = """
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:A4;margin:0}
html,body{margin:0;padding:0}
body{font-family:__FAMILY__;color:#1c1e26;font-size:10.2pt;line-height:1.55}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;
  padding:19mm 18mm 24mm}
.page:last-child{page-break-after:auto}
h1,h2,h3{margin:0;font-weight:800;line-height:1.14;color:#11163a}
p{margin:0}
b{font-weight:800}

.dark{background:#131c40;color:#fff;padding-bottom:19mm}
.dark:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);
  background-size:26px 26px}
.dark:after{content:'';position:absolute;right:-60mm;top:-40mm;width:150mm;height:150mm;
  border-radius:50%;background:radial-gradient(circle,rgba(255,90,31,.16),transparent 68%)}
.dark > *{position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:11px;font-size:21pt;font-weight:800;color:#ff5a1f}
.badge{display:inline-block;margin-top:24mm;border:1.6px solid #ff5a1f;color:#ff5a1f;border-radius:99px;
  padding:8px 18px;font-size:8.6pt;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.cover h1{margin-top:11mm;font-size:32pt;color:#fff;letter-spacing:-.015em}
.cover h1 .acc{color:#ff5a1f;display:block}
.cover__lead{margin-top:8mm;font-size:11.4pt;line-height:1.6;color:#c3cadf;max-width:120mm}
.cover__src{margin-top:5mm;font-size:9pt;color:#8b93b5;max-width:120mm}
.hero{position:absolute;left:18mm;right:18mm;bottom:34mm;display:flex;gap:9px;z-index:3}
.hero > div{flex:1;background:#1b2450;border:1px solid #2c3768;border-radius:13px;padding:14px 15px}
.hero__n{font-size:20pt;font-weight:800;color:#ff5a1f;line-height:1}
.hero__l{margin-top:5px;font-size:8.2pt;color:#c3cadf;line-height:1.35}
.cover__foot{position:absolute;left:18mm;right:18mm;bottom:15mm;display:flex;justify-content:space-between;
  font-size:8.4pt;color:#8b93b5;z-index:3}

.eyebrow{font-size:8.4pt;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:#ff5a1f;
  margin-bottom:5px}
.h-page{font-size:20pt;margin-bottom:7mm;letter-spacing:-.01em}
.card{display:flex;gap:12px;background:#f6f7fb;border:1px solid #e9ebf2;border-radius:11px;
  padding:10px 14px;margin-bottom:7px}
.card__num{flex:0 0 21px;height:21px;border-radius:6px;background:#ff5a1f;color:#fff;font-weight:800;
  font-size:9.6pt;display:flex;align-items:center;justify-content:center;margin-top:2px}
.card h3{font-size:10.6pt;margin-bottom:2px}
.card p{font-size:8.8pt;line-height:1.42;color:#3d4356}

table{width:100%;border-collapse:collapse;margin-bottom:6mm}
th{text-align:left;font-size:7.6pt;font-weight:800;letter-spacing:.12em;text-transform:uppercase;
  color:#6b7288;padding:0 9px 7px;border-bottom:1.6px solid #ff5a1f}
td{padding:9px;border-bottom:1px dashed #e2e5ee;font-variant-numeric:tabular-nums}
tbody tr:last-child td{border-bottom:0}
.m__n{font-size:10pt;font-weight:800;color:#11163a}
.m__was{font-size:10pt;color:#9aa0b0;width:26mm}
.m__now{font-size:13pt;font-weight:800;color:#12844a;width:30mm}
.m__x{font-size:10.5pt;font-weight:800;color:#ff5a1f;width:28mm}
.q__q{font-size:9.4pt;font-weight:700;color:#11163a}
.q__s{font-size:9.2pt;color:#3d4356;width:22mm}
.q__p{font-size:10.4pt;font-weight:800;width:22mm}
.q__p.top{color:#12844a}
.q__p.near{color:#c26a1b}
.q__tag{font-size:7.4pt;font-weight:800;letter-spacing:.04em;text-transform:uppercase;width:24mm;white-space:nowrap;
  color:#6b7288}
.callout{background:#f6f7fb;border-left:3px solid #ff5a1f;border-radius:0 10px 10px 0;padding:11px 15px;
  font-size:9pt;line-height:1.5;color:#3d4356;margin-bottom:6mm}
.callout b{color:#11163a}
.runfoot{position:absolute;left:18mm;right:18mm;bottom:13mm;display:flex;justify-content:space-between;
  font-size:8pt;color:#9aa0b0;border-top:1px solid #e9ebf2;padding-top:7px}

.final h1{font-size:27pt;color:#fff;letter-spacing:-.015em}
.final h1 span{display:block;color:#ff5a1f}
.final__lead{margin-top:7mm;font-size:11pt;color:#c3cadf;max-width:118mm;line-height:1.6}
.next{margin-top:8mm;padding:0;list-style:none}
.next li{display:flex;gap:11px;align-items:flex-start;margin-bottom:9px;font-size:10pt;color:#e4e8f5}
.next li i{flex:0 0 7px;height:7px;border-radius:50%;background:#ff5a1f;margin-top:6px;font-style:normal}
.contact{margin-top:11mm;border-top:1px solid #2c3768;padding-top:7mm}
.contact__row{display:flex;gap:11px;font-size:10pt;color:#e4e8f5;margin-bottom:6px}
.contact__row b{color:#8b93b5;width:17mm;font-weight:700}
"""


def build(d):
    fu = font_uri()
    face = ("@font-face{font-family:'Manrope';src:url('%s') format('woff2');"
            "font-weight:200 800;font-display:block}" % fu) if fu else ''
    family = ("'Manrope','DejaVu Sans',sans-serif" if fu else "'DejaVu Sans',sans-serif")
    css = CSS.replace('__FAMILY__', family)
    logo = data_uri(LOGO, 'image/png')
    brand = ('<div class="brand"><img src="%s" alt="" style="width:26px;height:26px">'
             '<span>сфера</span></div>' % logo)

    def foot(section):
        return ('<div class="runfoot"><span>SEO-кейс · проектная компания «Сфера»</span>'
                '<span>%s</span></div>' % E(section))

    # обложка: три главные цифры выносим на первый экран
    hero = ''.join('<div><div class="hero__n">%s</div><div class="hero__l">%s</div></div>'
                   % (E(m['x']), E(m['n'])) for m in d['metrics'][:3])

    cover = """<div class="page dark cover">
      %s
      <div class="badge">%s</div>
      <h1>%s<br>%s<span class="acc">%s</span></h1>
      <p class="cover__lead">%s</p>
      <p class="cover__src">%s</p>
      <div class="hero">%s</div>
      <div class="cover__foot"><span>Проектная компания «Сфера» · 1500+ проектов с 2014</span>
        <span>%s</span></div>
    </div>""" % (brand, E(d['period']), E(d['title_1']), E(d['title_2']), E(d['title_3']),
                 E(d['lead']), E(d['source']), hero, E(d['site']))

    done = ''.join(
        '<div class="card"><span class="card__num">%d</span>'
        '<div><h3>%s</h3><p>%s</p></div></div>' % (i, E(x['t']), E(x['d']))
        for i, x in enumerate(d['done'], 1))
    p_done = ('<div class="page"><p class="eyebrow">Что сделано за месяц</p>'
              '<h2 class="h-page">Пять направлений работы</h2>%s%s</div>'
              % (done, foot('Работы')))

    mrows = ''.join(
        '<tr><td class="m__n">%s</td><td class="m__was">%s</td>'
        '<td class="m__now">%s</td><td class="m__x">%s</td></tr>'
        % (E(m['n']), E(m['was']), E(m['now']), E(m['x'])) for m in d['metrics'])
    qrows = ''.join(
        '<tr><td class="q__q">%s</td><td class="q__s">%s</td>'
        '<td class="q__p %s">%s</td><td class="q__tag">%s</td></tr>'
        % (E(q['q']), E(q['s']), 'top' if q['top'] else 'near', E(q['p']),
           'топ-10' if q['top'] else 'на границе')
        for q in d['queries'])
    p_res = """<div class="page"><p class="eyebrow">Результат</p>
      <h2 class="h-page">Органика: месяц к месяцу</h2>
      <table><thead><tr><th>Показатель</th><th>Было</th><th>Стало</th><th>Рост</th></tr></thead>
      <tbody>%s</tbody></table>
      <div class="callout">%s</div>
      <p class="eyebrow" style="margin-top:2mm">Позиции</p>
      <h2 class="h-page" style="font-size:15pt;margin-bottom:5mm">Запросы, по которым сайт виден</h2>
      <table><thead><tr><th>Запрос</th><th>Показы</th><th>Позиция</th><th></th></tr></thead>
      <tbody>%s</tbody></table>%s</div>""" % (mrows, E(d['metrics_note']), qrows, foot('Цифры'))

    concl = ''.join(
        '<div class="card"><span class="card__num">%d</span>'
        '<div><h3>%s</h3><p>%s</p></div></div>' % (i, E(x['t']), E(x['d']))
        for i, x in enumerate(d['conclusions'], 1))
    p_concl = ('<div class="page"><p class="eyebrow">Выводы</p>'
               '<h2 class="h-page">Что показывают цифры</h2>%s%s</div>'
               % (concl, foot('Выводы')))

    nxt = ''.join('<li><i></i><span>%s</span></li>' % E(x) for x in d['next'])
    p_final = """<div class="page dark final">
      %s
      <h1 style="margin-top:20mm">Что дальше<span>по плану работ</span></h1>
      <ul class="next">%s</ul>
      <div class="contact">
        <div class="contact__row"><b>Тел:</b><span>%s</span></div>
        <div class="contact__row"><b>Сайт:</b><span>%s</span></div>
        <div class="contact__row"><b>Почта:</b><span>%s</span></div>
      </div>
    </div>""" % (brand, nxt, E(d['phone']), E(d['site']), E(d['email']))

    return ('<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>'
            + face + css + '</style></head><body>'
            + cover + p_done + p_res + p_concl + p_final + '</body></html>')


def main():
    d = json.load(io.open(SRC, encoding='utf-8'))
    if not os.path.isdir(OUT_DIR):
        os.makedirs(OUT_DIR)
    hp = os.path.join(OUT_DIR, 'seo-case.html')
    pp = os.path.join(OUT_DIR, 'seo-case.pdf')
    io.open(hp, 'w', encoding='utf-8').write(build(d))
    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer',
                    '--print-to-pdf=' + pp, '--virtual-time-budget=15000', 'file://' + hp],
                   capture_output=True)
    print('PDF: %s (%.0f КБ)' % (pp, os.path.getsize(pp) / 1024))


if __name__ == '__main__':
    main()
