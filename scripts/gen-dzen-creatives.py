#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Генератор креативов для внешних площадок: обложка статьи и иллюстрации внутрь.

Описание креативов — content/<площадка>/creatives.json, тексты рядом в .md.
На выходе PNG в build/<площадка>/: обложки 1280×720, картинки 1200×675.

Запуск:  python3 scripts/gen-dzen-creatives.py [dzen|vc]
Зависимости: playwright + Chromium; шрифт Manrope из сборки Next.js
             (out/_next/static/media/*.woff2), поэтому сначала `npm run build`.
"""

import base64
import glob
import html
import json
import os
import sys

from playwright.sync_api import sync_playwright

def _chrome():
    """Путь к Chromium — общий для всех генераторов (scripts/browser.py)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from browser import chrome
    return chrome()

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLATFORM = sys.argv[1] if len(sys.argv) > 1 else 'dzen'
SRC = os.path.join(ROOT, 'content', PLATFORM, 'creatives.json')
OUT = os.path.join(ROOT, 'build', PLATFORM)
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')

COVER = (1280, 720)
# Сцены Higgsfield к согласованным статьям: <slug>-cover.jpg ложится под текст
# обложки, <slug>-photo.jpg идёт в статью отдельной картинкой без надписей.
SCENES = os.path.join(ROOT, 'content', PLATFORM, 'scenes')
INSIDE = (1200, 675)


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


FONT = font_uri()
LOGO_URI = data_uri(LOGO, 'image/png')
E = lambda s: html.escape(str(s))

BASE_CSS = """
@font-face{font-family:'Manrope';src:url('%s') format('woff2');font-weight:200 800;font-display:block}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Manrope','DejaVu Sans',sans-serif;-webkit-font-smoothing:antialiased}
.slide{position:relative;overflow:hidden}
.brand{display:flex;align-items:center;gap:12px;font-size:28px;font-weight:800;color:#ff5a1f}
.brand img{width:34px;height:34px}
""" % FONT


def page(size, body, css=''):
    return """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s
.slide{width:%dpx;height:%dpx}
%s</style></head><body>%s</body></html>""" % (BASE_CSS, size[0], size[1], css, body)


# --------------------------------------------------------------------------- обложка
def cover_html(c, scene=None):
    lines = ''.join(
        '<span class="%s">%s</span>' % ('acc' if i == c.get('accent', -1) else '', E(t))
        for i, t in enumerate(c['lines']))
    css = """
.slide{background:#131c40;padding:56px 64px;display:flex;flex-direction:column;justify-content:space-between}
.slide:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);
  background-size:40px 40px}
.slide:after{content:'';position:absolute;right:-180px;top:-200px;width:760px;height:760px;border-radius:50%;
  background:radial-gradient(circle,rgba(255,90,31,.22),transparent 66%)}
.slide > *{position:relative;z-index:2}
.badge{display:inline-block;border:2px solid #ff5a1f;color:#ff5a1f;border-radius:99px;padding:9px 22px;
  font-size:15px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;margin-bottom:26px}
h1{font-size:74px;line-height:1.04;font-weight:800;color:#fff;letter-spacing:-.02em}
h1 span{display:block}
h1 .acc{color:#ff5a1f}
.sub{margin-top:24px;font-size:26px;line-height:1.4;color:#aab3d1;font-weight:500;max-width:820px}
.foot{display:flex;justify-content:space-between;align-items:flex-end;
  border-top:1px solid rgba(255,255,255,.16);padding-top:20px;font-size:18px;color:#8f99bd}
.grid-deco{position:absolute;right:-40px;bottom:120px;width:420px;height:280px;z-index:1;
  background-image:linear-gradient(rgba(255,90,31,.42) 2px,transparent 2px),
                   linear-gradient(90deg,rgba(255,90,31,.42) 2px,transparent 2px);
  background-size:105px 70px;border-top:2px solid rgba(255,90,31,.42);border-left:2px solid rgba(255,90,31,.42)}
.grid-deco:after{content:'';position:absolute;left:105px;top:70px;width:52px;height:34px;background:rgba(255,90,31,.4)}
"""
    if scene:
        # Фирменная сетка уступает место сцене. Текст белый по тёмной вуали
        # слева: сцену рисовали с пустой левой половиной именно под него.
        css += """
.slide{background:#131c40 url('%s') right center/cover no-repeat}
.slide:before{background-image:none;
  background:linear-gradient(0deg,rgba(17,22,58,.82) 0%%,rgba(17,22,58,0) 24%%),
    linear-gradient(90deg,rgba(17,22,58,.94) 0%%,rgba(17,22,58,.86) 38%%,rgba(17,22,58,.35) 66%%,rgba(17,22,58,0) 88%%)}
.slide:after{display:none}
.grid-deco{display:none}
.sub{color:#d4d9ea;max-width:640px}
h1{max-width:760px;text-shadow:0 2px 18px rgba(0,0,0,.25)}
.foot{border-top-color:rgba(255,255,255,.22);color:#b9c1dc}
""" % scene
    body = """<div class="slide">
      <div class="grid-deco"></div>
      <div>
        <div class="brand"><img src="%s" alt=""><span>сфера</span></div>
      </div>
      <div>
        <span class="badge">%s</span>
        <h1>%s</h1>
        <p class="sub">%s</p>
      </div>
      <div class="foot"><span>Проектная компания «Сфера»</span><span>проектирование-под-ключ.рф</span></div>
    </div>""" % (LOGO_URI, E(c['badge']), lines, E(c.get('sub', '')))
    return page(COVER, body, css)


# ----------------------------------------------------------------- иллюстрации внутрь
INSIDE_CSS = """
.slide{background:#f7f6f3;padding:48px 56px;display:flex;flex-direction:column}
.slide:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(rgba(43,54,255,.045) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(43,54,255,.045) 1px,transparent 1px);
  background-size:32px 32px}
.slide > *{position:relative;z-index:2}
.eyebrow{font-size:15px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#ff5a1f;margin-bottom:10px}
h2{font-size:38px;line-height:1.14;font-weight:800;color:#11163a;margin-bottom:26px;letter-spacing:-.01em}
.rows{display:flex;flex-direction:column;gap:10px;flex:1}
.row{display:flex;gap:16px;background:#fff;border:1px solid #e6e9f2;border-radius:14px;padding:14px 18px;align-items:flex-start}
.row__n{flex:0 0 40px;height:40px;border-radius:11px;background:#ff5a1f;color:#fff;font-weight:800;font-size:19px;
  display:flex;align-items:center;justify-content:center}
.row__t{font-size:21px;font-weight:800;color:#11163a;line-height:1.2;margin-bottom:3px}
.row__d{font-size:16.5px;line-height:1.42;color:#4a5064}
.row--tight{padding:12px 16px}
.row--tight .row__n{flex:0 0 36px;height:36px;font-size:17px;border-radius:10px}
.row--tight .row__t{font-size:19px}
.row--tight .row__d{font-size:15px}
.rows--dense{gap:7px}
.row--dense{padding:9px 15px}
.row--dense .row__n{flex:0 0 32px;height:32px;font-size:16px;border-radius:9px}
/* В плашку попадает не только цифра, но и буквенный код раздела —
   фиксированный квадрат такие подписи обрезал. Даём ширину по содержимому. */
.row__n--wide{flex:0 0 auto;width:auto;min-width:40px;padding:0 11px;font-size:15px;letter-spacing:.02em;white-space:nowrap}
.row--tight .row__n--wide{flex:0 0 auto;width:auto;min-width:36px;padding:0 10px;font-size:14px;white-space:nowrap}
.row--dense .row__n--wide{flex:0 0 auto;width:auto;min-width:32px;padding:0 9px;font-size:13px;white-space:nowrap}
.row--dense .row__t{font-size:17.5px;margin-bottom:1px}
.row--dense .row__d{font-size:14.2px;line-height:1.35}
.mark{display:flex;align-items:center;justify-content:space-between;margin-top:22px;
  border-top:1px solid #e2e5ee;padding-top:16px;font-size:16px;color:#8b91a4}
.mark b{color:#ff5a1f;font-weight:800}

/* этапы */
.steps{display:grid;grid-template-columns:repeat(2,1fr);gap:12px 18px;flex:1;align-content:center}
.step{display:flex;gap:14px;align-items:center;background:#fff;border:1px solid #e6e9f2;border-radius:13px;padding:18px 20px}
.step__n{flex:0 0 38px;height:38px;border-radius:11px;background:#11163a;color:#fff;font-weight:800;font-size:17px;
  display:flex;align-items:center;justify-content:center}
.step__t{font-size:20px;font-weight:700;color:#11163a;line-height:1.25}

/* таймлайн: этапы со сроками */
.tl{display:flex;flex-direction:column;gap:0;flex:1;justify-content:center;padding-left:8px}
.tl__row{display:flex;gap:18px;align-items:flex-start;position:relative;padding:0 0 20px 34px}
.tl__row:last-child{padding-bottom:0}
.tl__row:before{content:'';position:absolute;left:11px;top:24px;bottom:0;width:2px;background:#e2e5ee}
.tl__row:last-child:before{display:none}
.tl__dot{position:absolute;left:0;top:4px;width:24px;height:24px;border-radius:50%;background:#ff5a1f;
  color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center}
.tl__t{font-size:20px;font-weight:800;color:#11163a;line-height:1.2}
.tl__d{font-size:16px;color:#4a5064;line-height:1.4;margin-top:2px}
.tl__when{margin-left:auto;flex:0 0 auto;background:#fff;border:1px solid #e6e9f2;border-radius:99px;
  padding:5px 14px;font-size:14.5px;font-weight:800;color:#ff5a1f;white-space:nowrap}

/* матрица: можно / нельзя */
.mx{display:flex;flex-direction:column;gap:8px;flex:1;justify-content:center}
.mx__row{display:flex;align-items:center;gap:16px;background:#fff;border:1px solid #e6e9f2;
  border-radius:13px;padding:13px 18px}
.mx__t{font-size:19px;font-weight:700;color:#11163a;flex:1}
.mx__v{flex:0 0 34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;
  font-size:18px;font-weight:800;color:#fff}
.mx__v--no{background:#e8480f}
.mx__v--yes{background:#177245}
.mx__note{font-size:15px;color:#6b7280;flex:0 0 auto;max-width:280px;text-align:right;line-height:1.3}

/* пропорции */
.bars{display:flex;flex-direction:column;gap:26px;flex:1;justify-content:center}
.bar__h{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:9px}
.bar__t{font-size:20px;font-weight:800;color:#11163a}
.bar__v{font-size:20px;font-weight:800;color:#ff5a1f}
.bar__track{height:26px;background:#eceef4;border-radius:99px;overflow:hidden}
.bar__fill{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ff7a44,#ff5a1f)}
.bar__fill--ink{background:linear-gradient(90deg,#39436f,#11163a)}
.bar__d{font-size:15.5px;color:#5c6374;margin-top:7px;line-height:1.35}

/* пары: где что смотреть */
.pairs{display:flex;flex-direction:column;gap:9px;flex:1;justify-content:center}
.pair{display:flex;align-items:center;gap:0;background:#fff;border:1px solid #e6e9f2;border-radius:13px;overflow:hidden}
.pair__l{flex:0 0 40%;background:#11163a;color:#fff;padding:14px 18px;font-size:18px;font-weight:800;align-self:stretch;
  display:flex;align-items:center}
.pair__arr{flex:0 0 34px;text-align:center;color:#ff5a1f;font-size:20px;font-weight:800}
.pair__r{padding:13px 18px;font-size:17px;color:#3d4356;line-height:1.35}

/* цифры */
.stats{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;flex:1;align-content:center}
.stat{background:#fff;border:1px solid #e6e9f2;border-radius:16px;padding:22px 26px}
.stat b{display:block;font-size:38px;font-weight:800;color:#ff5a1f;line-height:1.05;letter-spacing:-.02em}
.stat span{display:block;margin-top:6px;font-size:17px;color:#4a5064;line-height:1.3}
.statnote{margin-top:16px;background:#fff;border-left:3px solid #ff5a1f;border-radius:0 12px 12px 0;
  padding:14px 18px;font-size:17px;color:#3d4356;line-height:1.4}

/* сравнение */
.cols{display:grid;grid-template-columns:1fr 1fr;gap:20px;flex:1}
.col{border-radius:16px;padding:22px 24px;border:1px solid #e6e9f2;background:#fff}
.col--bad{border-color:#f0d3c8;background:#fff8f5}
.col--good{border-color:#cfd8f5;background:#f6f8ff}
.col h3{font-size:23px;font-weight:800;color:#11163a;margin-bottom:14px;display:flex;align-items:center;gap:10px}
.col h3 i{width:26px;height:26px;border-radius:8px;display:flex;align-items:center;justify-content:center;
  font-style:normal;font-size:16px;color:#fff}
.col--bad h3 i{background:#e8480f}
.col--good h3 i{background:#2b36ff}
.col li{list-style:none;font-size:17.5px;line-height:1.4;color:#3d4356;padding:8px 0 8px 22px;position:relative;
  border-bottom:1px dashed #e6e9f2}
.col li:last-child{border-bottom:0}
.col li:before{content:'';position:absolute;left:0;top:16px;width:8px;height:8px;border-radius:50%;background:#ff5a1f}
"""


def inside_html(x):
    dense = x['type'] == 'list' and len(x['items']) >= 6
    head = ('<p class="eyebrow">%s</p><h2%s>%s</h2>'
            % (E(x.get('eyebrow', '')),
               ' style="font-size:33px;margin-bottom:18px"' if dense else '',
               E(x['title'])))
    mark = ('<div class="mark"><span>Проектная компания «Сфера»</span>'
            '<b>проектирование-под-ключ.рф</b></div>')

    if x['type'] == 'list':
        n_items = len(x['items'])
        mod = ' row--dense' if n_items >= 6 else (' row--tight' if n_items > 3 else '')
        rows_mod = ' rows--dense' if n_items >= 6 else ''
        rows = ''.join(
            '<div class="row%s"><span class="row__n%s">%s</span><div><div class="row__t">%s</div>'
            '<div class="row__d">%s</div></div></div>'
            % (mod, ' row__n--wide' if len(str(n)) > 2 else '', E(n), E(t), E(d))
            for n, t, d in x['items'])
        body = ('<div class="slide">%s<div class="rows%s">%s</div>%s</div>'
                % (head, rows_mod, rows, mark))

    elif x['type'] == 'steps':
        steps = ''.join(
            '<div class="step"><span class="step__n">%d</span><span class="step__t">%s</span></div>'
            % (i, E(t)) for i, t in enumerate(x['items'], 1))
        body = '<div class="slide">%s<div class="steps">%s</div>%s</div>' % (head, steps, mark)

    elif x['type'] == 'timeline':
        rowsh = ''.join(
            '<div class="tl__row"><span class="tl__dot">%d</span><div><div class="tl__t">%s</div>'
            '<div class="tl__d">%s</div></div><span class="tl__when">%s</span></div>'
            % (i, E(t), E(d), E(w)) for i, (t, d, w) in enumerate(x['items'], 1))
        body = '<div class="slide">%s<div class="tl">%s</div>%s</div>' % (head, rowsh, mark)

    elif x['type'] == 'matrix':
        rowsh = ''.join(
            '<div class="mx__row"><span class="mx__v mx__v--%s">%s</span><span class="mx__t">%s</span>'
            '<span class="mx__note">%s</span></div>'
            % ('yes' if ok else 'no', '✓' if ok else '✕', E(t), E(n))
            for t, ok, n in x['items'])
        body = '<div class="slide">%s<div class="mx">%s</div>%s</div>' % (head, rowsh, mark)

    elif x['type'] == 'bars':
        rowsh = ''.join(
            '<div class="bar"><div class="bar__h"><span class="bar__t">%s</span>'
            '<span class="bar__v">%s</span></div><div class="bar__track">'
            '<span class="bar__fill%s" style="width:%s%%"></span></div>'
            '<div class="bar__d">%s</div></div>'
            % (E(t), E(v), '' if i == 0 else ' bar__fill--ink', w, E(d))
            for i, (t, v, w, d) in enumerate(x['items']))
        body = '<div class="slide">%s<div class="bars">%s</div>%s</div>' % (head, rowsh, mark)

    elif x['type'] == 'pairs':
        rowsh = ''.join(
            '<div class="pair"><span class="pair__l">%s</span><span class="pair__arr">→</span>'
            '<span class="pair__r">%s</span></div>' % (E(l), E(r)) for l, r in x['items'])
        body = '<div class="slide">%s<div class="pairs">%s</div>%s</div>' % (head, rowsh, mark)

    elif x['type'] == 'stats':
        cards = ''.join('<div class="stat"><b>%s</b><span>%s</span></div>' % (E(v), E(t))
                        for v, t in x['items'])
        note = ('<div class="statnote">%s</div>' % E(x['note'])) if x.get('note') else ''
        body = '<div class="slide">%s<div class="stats">%s</div>%s%s</div>' % (head, cards, note, mark)

    elif x['type'] == 'compare':
        col = lambda c, cls, ico: (
            '<div class="col col--%s"><h3><i>%s</i>%s</h3><ul>%s</ul></div>'
            % (cls, ico, E(c['t']), ''.join('<li>%s</li>' % E(i) for i in c['items'])))
        body = ('<div class="slide">%s<div class="cols">%s%s</div>%s</div>'
                % (head, col(x['left'], 'bad', '✕'), col(x['right'], 'good', '✓'), mark))
    else:
        raise ValueError('неизвестный тип креатива: ' + x['type'])

    return page(INSIDE, body, INSIDE_CSS)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    # Номера статей после имени площадки: «dzen 37 38» — пересобрать только их.
    only = [a for a in sys.argv[2:] if a.isdigit()]
    if only:
        data = [a for a in data if a['slug'].split('-')[0] in only]
    os.makedirs(OUT, exist_ok=True)
    made = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for art in data:
            slug = art['slug']
            sc = os.path.join(SCENES, '%s-cover.jpg' % slug)
            scene = data_uri(sc, 'image/jpeg') if os.path.exists(sc) else None
            jobs = [(cover_html(art['cover'], scene), COVER, '%s-cover.png' % slug)]
            for i, ins in enumerate(art['inside'], 1):
                jobs.append((inside_html(ins), INSIDE, '%s-%d.png' % (slug, i)))
            for markup, size, name in jobs:
                pg = b.new_page(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2)
                pg.set_content(markup, wait_until='networkidle')
                path = os.path.join(OUT, name)
                pg.locator('.slide').screenshot(path=path)
                pg.close()
                made.append(name)
            ph = os.path.join(SCENES, '%s-photo.jpg' % slug)
            if os.path.exists(ph):
                made.append(photo(ph, '%s-photo.jpg' % slug))
        b.close()
    print('Готово: %d файлов в %s' % (len(made), OUT))
    for n in made:
        print('  ' + n)


def photo(src, name):
    """Сцена внутрь статьи: кадрируем по центру в 16:9 той же ширины,
    что и инфографика, чтобы в ленте картинки шли одним размером."""
    from PIL import Image
    im = Image.open(src).convert('RGB')
    w, h = im.size
    tw, th = INSIDE[0] * 2, INSIDE[1] * 2
    k = max(tw / w, th / h)
    im = im.resize((round(w * k), round(h * k)), Image.LANCZOS)
    l, t = (im.width - tw) // 2, (im.height - th) // 2
    im.crop((l, t, l + tw, t + th)).save(os.path.join(OUT, name), quality=90)
    return name


if __name__ == '__main__':
    if not os.path.exists(SRC):
        sys.exit('Нет файла с описанием креативов: ' + SRC)
    main()
