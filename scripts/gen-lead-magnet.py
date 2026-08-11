#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Сборка PDF-лид-магнита «Пошаговый план получения РНС».

Исходник — content/lead-magnets/plan-rns.md (правится как обычный текст),
на выходе — PDF в фирменном стиле сайта со встроенным шрифтом Manrope.

Запуск:  python3 scripts/gen-lead-magnet.py
Зависимости: Chromium (печать в PDF), шрифт берётся из сборки Next.js
             (out/_next/static/media/*.woff2), поэтому сначала `npm run build`.
"""

import base64
import glob
import html
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'lead-magnets', 'plan-rns.md')
OUT_DIR = os.path.join(ROOT, 'build')
CHROME = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'

ORANGE = '#ff5a1f'
ORANGE_D = '#e8480f'
INK = '#11163a'


def font_data_uri():
    """Manrope с кириллицей из сборки Next.js — чтобы PDF был в фирменной типографике."""
    best, best_cyr = None, 0
    try:
        from fontTools.ttLib import TTFont
    except ImportError:
        return ''
    for f in glob.glob(os.path.join(ROOT, 'out', '_next', 'static', 'media', '*.woff2')):
        try:
            cmap = TTFont(f).getBestCmap()
        except Exception:
            continue
        cyr = sum(1 for c in cmap if 0x400 <= c <= 0x4FF)
        if cyr > best_cyr:
            best, best_cyr = f, cyr
    if not best or best_cyr < 60:
        return ''
    with open(best, 'rb') as fh:
        return 'data:font/woff2;base64,' + base64.b64encode(fh.read()).decode()


def parse(md):
    """Разбирает исходник на мета-блок и секции: intro / step / checklist / outro."""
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
    t = html.escape(t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    return t


def blocks(body, bullet_class=''):
    """Абзацы и списки внутри секции."""
    out, items = [], []
    for line in body.split('\n'):
        line = line.strip()
        if line.startswith('- '):
            items.append(inline(line[2:]))
            continue
        if items:
            out.append('<ul class="%s">%s</ul>' % (bullet_class, ''.join('<li>%s</li>' % i for i in items)))
            items = []
        if line:
            out.append('<p>%s</p>' % inline(line))
    if items:
        out.append('<ul class="%s">%s</ul>' % (bullet_class, ''.join('<li>%s</li>' % i for i in items)))
    return ''.join(out)


def build_html(meta, sections, font_uri):
    steps = [s for s in sections if s['kind'] == 'step']
    intro = next((s for s in sections if s['kind'] == 'intro'), None)
    check = next((s for s in sections if s['kind'] == 'checklist'), None)
    outro = next((s for s in sections if s['kind'] == 'outro'), None)

    font_face = ("@font-face{font-family:'Manrope';src:url('%s') format('woff2');"
                 "font-weight:200 800;font-display:block}" % font_uri) if font_uri else ''
    family = "'Manrope', 'DejaVu Sans', sans-serif" if font_uri else "'DejaVu Sans', sans-serif"

    steps_html = ''
    for i, s in enumerate(steps, 1):
        steps_html += ("""<section class="step">
          <div class="step__head"><span class="step__num">%d</span><h2>%s</h2></div>
          <div class="step__body">%s</div>
        </section>""" % (i, html.escape(s['title']), blocks(s['body'])))

    check_html = ''
    if check:
        lead, _, rest = check['body'].partition('\n- ')
        items = ['- ' + rest] if rest else []
        body_items = re.findall(r'^- (.+)$', check['body'], flags=re.M)
        check_html = """<section class="check">
          <h2 class="check__title">Чек-лист готовности к подаче</h2>
          <p class="check__lead">%s</p>
          <ul class="check__list">%s</ul>
        </section>""" % (inline(lead.strip()),
                         ''.join('<li><span class="box"></span>%s</li>' % inline(x) for x in body_items))

    outro_html = ''
    if outro:
        outro_html = '<section class="outro">%s</section>' % blocks(outro['body'])

    return """<!doctype html><html lang="ru"><head><meta charset="utf-8">
<style>
%s
*{box-sizing:border-box}
@page{size:A4;margin:16mm 14mm 18mm}
body{margin:0;font-family:%s;color:#1c1e26;font-size:10.6pt;line-height:1.62;-webkit-font-smoothing:antialiased}
h1,h2,h3{margin:0;font-weight:800;color:%s;line-height:1.15}
p{margin:0 0 9px}
ul{margin:0 0 10px;padding:0;list-style:none}
li{position:relative;padding-left:17px;margin-bottom:6px}
li:before{content:'';position:absolute;left:0;top:8px;width:6px;height:6px;border-radius:50%%;background:%s}
b{font-weight:800;color:%s}

/* обложка */
.cover{height:262mm;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always}
.cover__top{border-top:7px solid %s;padding-top:26px}
.brand{display:flex;align-items:center;gap:11px;font-weight:800;font-size:19pt;color:%s;letter-spacing:.02em}
.brand__dot{width:30px;height:30px;border-radius:50%%;background:linear-gradient(135deg,%s,%s)}
.cover h1{margin-top:74px;font-size:31pt;letter-spacing:-.01em}
.cover__sub{margin-top:16px;font-size:14pt;color:#5c6374;font-weight:600;max-width:150mm}
.cover__badges{margin-top:34px;display:flex;gap:9px;flex-wrap:wrap}
.badge{border:1.6px solid %s;color:%s;border-radius:99px;padding:7px 16px;font-size:9.6pt;font-weight:800}
.cover__meta{color:#8b91a1;font-size:9.4pt;margin-top:22px}
.toc{margin-top:30px;border-top:1px solid #e3e6ef;padding-top:20px}
.toc__cols{column-count:2;column-gap:34px}
.toc__title{font-size:9.4pt;letter-spacing:.14em;text-transform:uppercase;color:%s;font-weight:800;margin:0 0 12px}
.toc__list{margin:0;padding-left:20px;font-size:10pt;color:#3a4053}
.toc__list li{margin-bottom:7px;padding-left:0;break-inside:avoid}
.toc__list li:before{display:none}
.toc__check{list-style:none;margin-left:-20px;font-weight:800;color:%s}
.cover__foot{border-top:1px solid #e3e6ef;padding-top:16px;display:flex;justify-content:space-between;font-size:9.6pt;color:#5c6374}
.cover__foot b{display:block;color:%s;font-size:10.4pt;margin-bottom:3px}

/* содержательная часть */
.intro{background:#f7f6f3;border-left:4px solid %s;padding:16px 20px;border-radius:0 12px 12px 0;margin-bottom:24px}
.intro p:last-child{margin-bottom:0}
.sec-title{font-size:12pt;letter-spacing:.14em;text-transform:uppercase;color:%s;margin-bottom:16px;font-weight:800}
.step{page-break-inside:avoid;margin-bottom:19px}
.step__head{display:flex;align-items:center;gap:12px;margin-bottom:8px}
.step__num{flex:0 0 27px;height:27px;border-radius:9px;background:%s;color:#fff;font-weight:800;font-size:11.4pt;
  display:flex;align-items:center;justify-content:center}
.step h2{font-size:13pt}
.step__body{padding-left:39px}

/* чек-лист */
.check{page-break-before:always}
.check__title{font-size:20pt;margin-bottom:10px}
.check__lead{color:#5c6374;margin-bottom:18px}
.check__list li{padding-left:26px;margin-bottom:9px;page-break-inside:avoid}
.check__list li:before{display:none}
.box{position:absolute;left:0;top:2px;width:15px;height:15px;border:2px solid %s;border-radius:4px}

.outro{margin-top:22px;background:%s;color:#fff;border-radius:14px;padding:20px 24px}
.outro p{margin-bottom:8px}
.outro b{color:#fff}
.outro p:last-child{margin-bottom:0;color:#c6cbe4}
.contacts{margin-top:16px;display:flex;gap:26px;flex-wrap:wrap;font-size:10pt}
.contacts a{color:%s;font-weight:800;text-decoration:none}
</style></head><body>

<div class="cover">
  <div>
    <div class="cover__top"><div class="brand"><span class="brand__dot"></span>сфера</div></div>
    <h1>%s</h1>
    <p class="cover__sub">%s</p>
    <div class="cover__badges"><span class="badge">%d шагов</span><span class="badge">Чек-лист из %d пунктов</span><span class="badge">Коммерческие объекты</span></div>
    <p class="cover__meta">%s</p>
    <div class="toc"><p class="toc__title">Что внутри</p><div class="toc__cols"><ol class="toc__list">%s</ol></div></div>
  </div>
  <div class="cover__foot">
    <div><b>Инженерно-проектное бюро «Сфера»</b>Проектирование коммерческой недвижимости и получение РНС под ключ</div>
    <div><b>+7 (910) 531-95-08</b>проектирование-под-ключ.рф</div>
  </div>
</div>

<div class="intro">%s</div>
<div class="sec-title">Порядок получения РНС</div>
%s
%s
%s
<div class="contacts">
  <span>+7 (910) 531-95-08</span><span>sfera.eng@yandex.ru</span>
  <a href="https://проектирование-под-ключ.рф/">проектирование-под-ключ.рф</a>
</div>
</body></html>""" % (
        font_face, family, INK, ORANGE, INK, ORANGE, INK, ORANGE, ORANGE_D, ORANGE, ORANGE_D, INK, ORANGE, ORANGE,
        ORANGE, ORANGE, ORANGE, ORANGE, INK, ORANGE,
        html.escape(meta.get('title', '')), html.escape(meta.get('subtitle', '')),
        len(steps), len(re.findall(r'^- ', check['body'], flags=re.M)) if check else 0,
        html.escape(meta.get('edition', '')),
        ''.join('<li>%s</li>' % html.escape(x['title']) for x in steps) +
        '<li class="toc__check">Чек-лист готовности к подаче</li>',
        blocks(intro['body']) if intro else '', steps_html, check_html, outro_html)


def main():
    if not os.path.exists(SRC):
        sys.exit('Нет исходника: ' + SRC)
    meta, sections = parse(open(SRC, encoding='utf-8').read())
    page = build_html(meta, sections, font_data_uri())

    os.makedirs(OUT_DIR, exist_ok=True)
    html_path = os.path.join(OUT_DIR, 'plan-rns.html')
    pdf_path = os.path.join(OUT_DIR, 'plan-rns.pdf')
    with open(html_path, 'w', encoding='utf-8') as fh:
        fh.write(page)

    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox',
                    '--no-pdf-header-footer', '--print-to-pdf=' + pdf_path,
                    '--virtual-time-budget=8000', 'file://' + html_path],
                   check=True, capture_output=True)
    print('PDF: %s (%.0f КБ)' % (pdf_path, os.path.getsize(pdf_path) / 1024))


if __name__ == '__main__':
    main()
