#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Посевы в мессенджере MAX: креативы под посты и PDF для защиты перед заказчиком.

Данные — content/max/seeding.json: список каналов с оценкой закупа,
лид-магниты, тексты постов и описания креативов. На выходе:
  build/max/*.png        — креативы 1080×1080 под каждый пост
  build/posevy-max.pdf   — документ для согласования

Запуск:  python3 scripts/gen-max-seeding.py
Зависимости: playwright + Chromium; шрифт Manrope из сборки Next.js
             (out/_next/static/media/*.woff2), поэтому сначала `npm run build`.
"""

import base64
import glob
import html
import json
import os
import subprocess

from playwright.sync_api import sync_playwright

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
SRC = os.path.join(ROOT, 'content', 'max', 'seeding.json')
OUT = os.path.join(ROOT, 'build', 'max')
PDF_DIR = os.path.join(ROOT, 'build')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')
SIZE = (1080, 1080)
E = lambda s: html.escape(str(s))


def data_uri(path, mime):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def font_uri():
    """Manrope из сборки: берём тот файл, где больше всего кириллицы."""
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

BASE = """
@font-face{font-family:'Manrope';src:url('%s') format('woff2');font-weight:200 800;font-display:block}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Manrope','DejaVu Sans',sans-serif;-webkit-font-smoothing:antialiased}
""" % FONT


# --------------------------------------------------------------------- креативы
def creative_html(c):
    """Квадрат 1080×1080: тёмный или светлый, крупный заголовок, плашка магнита."""
    dark = c.get('theme', 'dark') == 'dark'
    lines = ''.join('<span class="%s">%s</span>' % ('acc' if i == c.get('accent', -1) else '', E(t))
                    for i, t in enumerate(c['lines']))
    bg, fg, sub, rule = ('#131c40', '#fff', '#aab3d1', 'rgba(255,255,255,.16)') if dark \
        else ('#f7f6f3', '#11163a', '#4a5064', 'rgba(17,22,58,.12)')
    grid = 'rgba(255,255,255,.05)' if dark else 'rgba(43,54,255,.05)'
    css = """
.s{position:relative;overflow:hidden;width:1080px;height:1080px;background:%s;padding:72px;
   display:flex;flex-direction:column;justify-content:space-between}
.s:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(%s 1px,transparent 1px),linear-gradient(90deg,%s 1px,transparent 1px);
  background-size:48px 48px}
.s:after{content:'';position:absolute;right:-200px;top:-220px;width:840px;height:840px;border-radius:50%%;
  background:radial-gradient(circle,rgba(255,90,31,.20),transparent 66%%)}
.s > *{position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:14px;font-size:32px;font-weight:800;color:#ff5a1f}
.brand img{width:40px;height:40px}
.eyebrow{font-size:19px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#ff5a1f;margin-bottom:22px}
h1{font-size:88px;line-height:1.02;font-weight:800;color:%s;letter-spacing:-.025em}
h1 span{display:block}
h1 .acc{color:#ff5a1f}
.sub{margin-top:30px;font-size:31px;line-height:1.34;color:%s;font-weight:500;max-width:880px}
.foot{display:flex;justify-content:space-between;align-items:center;border-top:1px solid %s;padding-top:26px}
.badge{display:inline-block;background:#ff5a1f;color:#fff;border-radius:99px;padding:15px 30px;
  font-size:22px;font-weight:800}
.dom{font-size:21px;color:%s;font-weight:600}
.deco{position:absolute;right:-130px;top:150px;width:420px;height:280px;z-index:1;
  background-image:linear-gradient(rgba(255,90,31,.26) 2px,transparent 2px),
                   linear-gradient(90deg,rgba(255,90,31,.26) 2px,transparent 2px);
  background-size:105px 70px;border-top:2px solid rgba(255,90,31,.26)}
""" % (bg, grid, grid, fg, sub, rule, sub)
    body = """<div class="s"><div class="deco"></div>
      <div class="brand"><img src="%s" alt=""><span>сфера</span></div>
      <div>
        <div class="eyebrow">%s</div>
        <h1>%s</h1>
        <p class="sub">%s</p>
      </div>
      <div class="foot"><span class="badge">%s</span><span class="dom">проектирование-под-ключ.рф</span></div>
    </div>""" % (LOGO_URI, E(c['eyebrow']), lines, E(c['sub']), E(c['badge']))
    return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s%s</style></head><body>%s</body></html>' % (BASE, css, body)


def mockup_html(p, creative_uri):
    """Пост в экране мессенджера: статус-бар, шапка канала, сообщение с картинкой,
    просмотры и время, строка подписки внизу. Акцент #6e5bff — фирменный цвет MAX,
    он же используется в кнопках мессенджеров на сайте."""
    paras = [x for x in p['text'].split('\n') if x.strip()]
    body_txt = ''.join('<p>%s</p>' % E(x) for x in paras)
    css = """
.stage{width:920px;padding:30px 30px 26px;background:#eceef5;display:flex;flex-direction:column;align-items:center;gap:16px}
.phone{width:860px;border-radius:44px;background:#0d0f1a;padding:12px;box-shadow:0 26px 60px -28px rgba(13,15,26,.6)}
.screen{border-radius:34px;overflow:hidden;background:#f2f3f7}
.status{background:#6e5bff;color:#fff;display:flex;justify-content:space-between;align-items:center;
  padding:12px 26px 6px;font-size:15px;font-weight:700}
.status .dots{display:flex;gap:5px;align-items:center}
.status .dots i{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.85);font-style:normal}
.status .bat{width:26px;height:13px;border:2px solid rgba(255,255,255,.85);border-radius:4px;position:relative}
.status .bat:after{content:'';position:absolute;right:-5px;top:3px;width:3px;height:5px;background:rgba(255,255,255,.85);border-radius:0 2px 2px 0}
.status .bat:before{content:'';position:absolute;left:2px;top:2px;bottom:2px;width:13px;background:#fff;border-radius:2px}
.head{background:#6e5bff;color:#fff;display:flex;align-items:center;gap:14px;padding:10px 22px 16px}
.head .back{font-size:26px;line-height:1;opacity:.9}
.head .ava{width:46px;height:46px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;flex:0 0 46px}
.head .ava img{width:28px;height:28px}
.head .who b{display:block;font-size:19px;font-weight:800;line-height:1.2}
.head .who span{font-size:13.5px;opacity:.78}
.head .more{margin-left:auto;font-size:24px;letter-spacing:2px;opacity:.9}
.feed{padding:20px 18px 14px;background:#f2f3f7;display:flex;flex-direction:column;gap:12px}
.bub{background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 2px 6px -3px rgba(13,15,26,.22);max-width:100%}
.bub img{width:100%;display:block}
.bub .t{padding:15px 18px 10px}
.bub .t h3{font-size:20px;font-weight:800;color:#11163a;line-height:1.26;margin-bottom:9px}
.bub .t p{font-size:16.5px;line-height:1.48;color:#1d2233;margin-bottom:10px}
.bub .cta{margin:2px 18px 14px;background:#6e5bff;color:#fff;border-radius:13px;padding:14px;text-align:center;
  font-size:17px;font-weight:800;display:block}
.bub .meta{display:flex;align-items:center;gap:7px;padding:0 18px 13px;font-size:13px;color:#8b91a6}
.bub .meta .eye{font-style:normal}
.react{display:flex;gap:8px;padding:0 18px 14px}
.react span{background:#f0eefe;color:#6e5bff;border-radius:99px;padding:6px 13px;font-size:14px;font-weight:700}
.bar{background:#fff;border-top:1px solid #e3e5ee;padding:14px 20px;display:flex;justify-content:center}
.bar b{color:#6e5bff;font-size:17px;font-weight:800}
.cap{width:860px;font-size:14px;color:#5c6374;line-height:1.5}
.cap b{color:#11163a}
"""
    body = """<div class="stage">
      <div class="phone"><div class="screen">
        <div class="status"><span>9:41</span>
          <span class="dots"><i></i><i></i><i></i><span class="bat"></span></span></div>
        <div class="head">
          <span class="back">‹</span>
          <span class="ava"><img src="%s" alt=""></span>
          <span class="who"><b>Канал-донор</b><span>4 500 подписчиков</span></span>
          <span class="more">···</span>
        </div>
        <div class="feed">
          <div class="bub">
            <img src="%s" alt="">
            <div class="t"><h3>%s</h3>%s</div>
            <span class="cta">Подписаться и забрать файл</span>
            <div class="meta"><span class="eye">◉</span><span>1 248</span><span>·</span><span>10:30</span></div>
            <div class="react"><span>🔥 12</span><span>👍 31</span></div>
          </div>
        </div>
        <div class="bar"><b>Подписаться на канал</b></div>
      </div></div>
      <p class="cap"><b>Что в макете заглушка.</b> Название канала, число подписчиков, счётчики и реакции — условные:
      подставятся при размещении. Кнопка и ссылка у каждого канала свои, с меткой. Оформление экрана собрано
      по конвенциям мессенджера и фирменному цвету MAX — перед показом заказчику стоит сверить с приложением,
      правки в шапке занимают минуты.</p>
    </div>""" % (LOGO_URI, creative_uri, E(p['hook']), body_txt)
    return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s%s</style></head><body>%s</body></html>' % (BASE, css, body)


def render_mockups(data, names):
    """Макеты поста в ленте — отдельной папкой, их показывают заказчику вместе с креативами."""
    out = os.path.join(OUT, 'mockups')
    os.makedirs(out, exist_ok=True)
    made = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME)
        pg = br.new_page(viewport={'width': 920, 'height': 1900}, device_scale_factor=1)
        for i, p in enumerate(data['posts']):
            uri = data_uri(os.path.join(OUT, names[i]), 'image/png')
            pg.set_content(mockup_html(p, uri), wait_until='load')
            pg.wait_for_timeout(140)
            name = names[i].replace('.png', '-lenta.png')
            pg.locator('.stage').screenshot(path=os.path.join(out, name))
            made.append(name)
            print('  макет %s' % name)
        br.close()
    return made


def slug(i, p):
    return '%02d-%s' % (i + 1, {'Бизнес': 'business', 'Инвестиции': 'invest',
                                'Экономика и ВЭД': 'ved', 'Логистика': 'logistics'}[p['audience']])


def render_creatives(data):
    os.makedirs(OUT, exist_ok=True)
    names = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME)
        pg = br.new_page(viewport={'width': SIZE[0], 'height': SIZE[1]}, device_scale_factor=1)
        for i, p in enumerate(data['posts']):
            name = slug(i, p) + '.png'
            pg.set_content(creative_html(p['creative']), wait_until='load')
            pg.wait_for_timeout(160)
            pg.screenshot(path=os.path.join(OUT, name))
            names.append(name)
            print('  креатив %s' % name)
        br.close()
    return names


# -------------------------------------------------------------------------- PDF
PDF_CSS = """
@page{size:A4;margin:0}
body{background:#fff;color:#11163a;font-size:11.4px;line-height:1.5}
.p{width:210mm;height:297mm;padding:17mm 16mm 14mm;position:relative;overflow:hidden;page-break-after:always;display:flex;flex-direction:column}
.p:last-child{page-break-after:auto}
.p--dark{background:#131c40;color:#fff}
.p--dark:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);
  background-size:28px 28px}
.p--dark > *{position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:9px;font-size:19px;font-weight:800;color:#ff5a1f}
.brand img{width:24px;height:24px}
h1{font-size:38px;line-height:1.06;font-weight:800;letter-spacing:-.02em;margin:26px 0 14px}
h1 .acc{color:#ff5a1f}
h2{font-size:22px;font-weight:800;letter-spacing:-.01em;margin-bottom:5px}
.lead{font-size:13px;color:#4a5064;line-height:1.55;max-width:150mm}
.p--dark .lead{color:#aab3d1}
.eyebrow{font-size:9.5px;font-weight:800;letter-spacing:.17em;text-transform:uppercase;color:#ff5a1f}
.hr{height:1px;background:#e6e9f2;margin:12px 0}
.foot{margin-top:auto;padding-top:9px;border-top:1px solid #e6e9f2;display:flex;justify-content:space-between;font-size:9.5px;color:#8b91a6}
.p--dark .foot{border-color:rgba(255,255,255,.16);color:#8f99bd}
table{width:100%;border-collapse:collapse;margin-top:11px;font-size:10.2px}
th{text-align:left;font-weight:800;color:#8b91a6;font-size:9px;text-transform:uppercase;letter-spacing:.08em;padding:0 7px 6px}
td{padding:8px 7px;border-top:1px solid #eceef5;vertical-align:top}
td.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.tag{display:inline-block;border-radius:99px;padding:3px 9px;font-size:8.8px;font-weight:800;white-space:nowrap}
.tag--yes{background:rgba(63,159,106,.16);color:#2d7a4f}
.tag--no{background:rgba(255,90,31,.16);color:#c9400c}
.tag--wait{background:rgba(43,54,255,.12);color:#2b36ff}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:12px}
.card{border:1px solid #e6e9f2;border-radius:12px;padding:13px 14px;background:#fbfbfd}
.card h3{font-size:13.5px;font-weight:800;margin-bottom:6px;line-height:1.22}
.card ul{margin:0;padding-left:15px}
.card li{font-size:10.4px;line-height:1.45;color:#4a5064;margin-bottom:3px}
.k{display:inline-block;background:#131c40;color:#fff;border-radius:6px;padding:2px 7px;font-size:9px;font-weight:800;letter-spacing:.04em}
.post{display:grid;grid-template-columns:46mm 1fr;gap:7mm;align-items:start;margin-top:9px;
  border:1px solid #e6e9f2;border-radius:13px;padding:10px;background:#fbfbfd}
.post img{width:100%;border-radius:9px;display:block}
.post h3{font-size:13.4px;font-weight:800;margin-bottom:5px;line-height:1.2}
.post p{font-size:10.1px;line-height:1.48;color:#333a52;white-space:pre-line}
.note{border-left:3px solid #ff5a1f;padding:7px 0 7px 11px;font-size:10.6px;line-height:1.5;color:#4a5064;margin-top:10px}
.steps{display:flex;flex-direction:column;gap:7px;margin-top:12px}
.step{display:flex;gap:11px;align-items:flex-start;border:1px solid #e6e9f2;border-radius:11px;padding:10px 13px}
.step__n{flex:0 0 26px;height:26px;border-radius:8px;background:#ff5a1f;color:#fff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center}
.step b{display:block;font-size:12.2px;margin-bottom:2px}
.step span{font-size:10.4px;color:#4a5064;line-height:1.45}
.big{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin-top:13px}
.big div{border:1px solid #e6e9f2;border-radius:12px;padding:11px 12px}
.big b{display:block;font-size:21px;font-weight:800;letter-spacing:-.02em}
.big span{font-size:9.6px;color:#8b91a6;line-height:1.35;display:block;margin-top:2px}
"""

FOOT = '<div class="foot"><span>Проектная компания «Сфера» · посевы в MAX</span><span>%s</span></div>'


def money(v):
    return '{:,}'.format(int(v)).replace(',', ' ')


def dec(v, n=2):
    """Дробные — с запятой: документ идёт заказчику, а не в консоль."""
    return ('%.*f' % (n, v)).replace('.', ',')


def build_pdf(data, names):
    ch = data['channels']
    take = [c for c in ch if c['verdict'] == 'берём']
    drop = [c for c in ch if c['verdict'] == 'не берём']
    wait = [c for c in ch if c['verdict'] == 'вторая волна']
    s_price = sum(c['price'] for c in take)
    s_reach = sum(c['reach'] for c in take)
    all_price = sum(c['price'] for c in ch)
    all_reach = sum(c['reach'] for c in ch)
    pages = []

    # 1. титул
    pages.append("""<div class="p p--dark">
      <div class="brand"><img src="%s" alt=""><span>сфера</span></div>
      <div style="margin-top:auto">
        <div class="eyebrow">Стратегия посевов · мессенджер MAX</div>
        <h1>Посевы с лид-магнитом:<br><span class="acc">подписка в обмен на файл</span></h1>
        <p class="lead">Разбор закупа по восьми каналам, четыре лид-магнита под разные аудитории,
        двенадцать текстов постов с креативами и механика выдачи файла после подписки.</p>
      </div>
      <div class="foot"><span>Документ для согласования</span><span>проектирование-под-ключ.рф</span></div>
    </div>""" % LOGO_URI)

    # 2. механика
    steps = [
        ('Пост в канале-доноре', 'Короткий текст с болью аудитории и обещанием файла. Ссылка ведёт не на сайт, а в нашего бота в MAX — с меткой канала.'),
        ('Бот встречает и ставит условие', 'На старте бот показывает, что внутри файла, и просит подписаться на канал «Сфера». Кнопка «Проверить подписку».'),
        ('Проверка подписки', 'Бот сверяет подписку через API мессенджера. Не подписан — мягко повторяет условие, без спама.'),
        ('Выдача файла', 'Подписан — бот сразу отдаёт PDF. Какой именно, решает метка из ссылки: у каждой аудитории свой магнит.'),
        ('Метка остаётся в статистике', 'По метке видно, сколько подписчиков дал каждый канал и сколько из них дошли до файла. Это и есть замер закупа.'),
        ('Дальше — бесплатный анализ участка', 'Внутри файла и в канале — предложение проверить участок по кадастровому номеру бесплатно. Это естественный следующий шаг после магнита и первая точка, где появляется контакт.'),
    ]
    pages.append("""<div class="p">
      <div class="eyebrow">Механика</div>
      <h2>Как это работает</h2>
      <p class="lead">Схема «подписка в обмен на файл» — единственная, которая даёт измеримый результат
      от посева. Переход на сайт из мессенджера почти не отслеживается и не оставляет контакта,
      подписка остаётся.</p>
      <div class="steps">%s</div>
      <div class="note"><b>Что нужно доработать до запуска.</b> Бот-гейт уже написан и выдаёт один общий PDF
      («Пошаговый план получения РНС»). Под эту кампанию нужно научить его различать метку из ссылки
      и отдавать разные файлы — работа на несколько часов. Без меток посев нельзя будет измерить
      по каналам, и это главный риск кампании.</div>
      <div class="note"><b>План Б, если проверка подписки не заработает.</b> Bot API у MAX моложе
      телеграмного, и права бота на проверку подписки могут повести себя иначе. Запасной вариант:
      файл лежит в закреплённом посте канала, а в каждый канал-донор идёт своя пригласительная ссылка.
      Тогда файл забирают и без подписки — и метрикой становится не подписка, а переход по ссылке.
      Это надо решить до запуска: две схемы меряются разными цифрами, и смешивать их нельзя.</div>
      <div class="note"><b>Ссылка в посте — на канал в MAX, а не в Telegram.</b> У компании два канала
      с похожими именами, и ник вида «@…» ведёт в Telegram. В посте внутри MAX он не откроется.
      В макетах и текстах ссылка подставляется на этапе размещения — по одной уникальной на канал-донор.</div>
      %s</div>""" % (''.join('<div class="step"><div class="step__n">%d</div><div><b>%s</b><span>%s</span></div></div>'
                             % (i + 1, E(t), E(d)) for i, (t, d) in enumerate(steps)), FOOT % 'Механика'))

    # 3. разбор закупа
    rows = ''
    for c in ch:
        cpr = c['price'] / c['reach'] if c['reach'] else 0
        tag = {'берём': 'yes', 'не берём': 'no', 'вторая волна': 'wait'}[c['verdict']]
        rows += ('<tr><td><b>%s</b><br><span style="color:#8b91a6;font-size:9.4px">%s</span></td>'
                 '<td class="num">%s</td><td class="num">%s%%</td><td class="num">%s</td>'
                 '<td class="num">%s ₽</td><td class="num"><b>%s ₽</b></td>'
                 '<td><span class="tag tag--%s">%s</span></td></tr>'
                 % (E(c['name']), E(c['theme']), money(c['subs']), str(c['err']).replace('.', ','),
                    money(c['reach']), money(c['price']), dec(cpr), tag, E(c['verdict'])))
    pages.append("""<div class="p">
      <div class="eyebrow">Закуп</div>
      <h2>Разбор списка каналов</h2>
      <p class="lead">Главная цифра — не цена размещения, а цена заинтересованного показа:
      сколько стоит один человек, который пост реально увидел. Разброс по списку — от 1,42 ₽ до 79,91 ₽,
      то есть в пятьдесят с лишним раз.</p>
      <table><tr><th>Канал</th><th class="num">Подписчики</th><th class="num">ERR</th>
      <th class="num">Заинтересованных</th><th class="num">Цена</th><th class="num">₽ / отклик</th><th>Решение</th></tr>%s</table>
      <div class="note"><b>«Новости: Импорт, Логистика, Честный ЗНАК» брать нельзя.</b> ERR 2,0%%: из 3 500 подписчиков
      пост увидят 70 человек. Отклик стоит 79,91 ₽ — в 25 раз дороже среднего по списку. Это либо накрученный канал,
      либо выгоревшая аудитория. За эти же деньги первая волна получает ещё одну живую площадку.</div>
      <div class="note"><b>Расхождение в таблице закупа.</b> Сумма по строкам — 43 354 ₽, с НДС это 52 025 ₽.
      В присланном файле в графе «с НДС» стоит 52 892 ₽, разница 867 ₽. Похоже на округление НДС по строкам
      или на неучтённый сбор — стоит уточнить у площадки до оплаты. В расчётах ниже НДС считаем как 20%% от суммы.</div>
      <div class="big">
        <div><b>%s ₽</b><span>весь список, без НДС</span></div>
        <div><b>%s ₽</b><span>рекомендуемая первая волна</span></div>
        <div><b>%s</b><span>заинтересованных в первой волне</span></div>
        <div><b>%s ₽</b><span>отклик в первой волне против %s ₽ по всему списку</span></div>
      </div>
      %s</div>""" % (rows, money(all_price), money(s_price), money(s_reach),
                     dec(s_price / s_reach), dec(all_price / all_reach), FOOT % 'Закуп'))

    # 4. волны
    def lst(items):
        return ''.join('<div class="step"><div class="step__n">·</div><div><b>%s — %s ₽</b><span>%s</span></div></div>'
                       % (E(c['name']), money(c['price']), E(c['note'])) for c in items)
    pages.append("""<div class="p">
      <div class="eyebrow">План закупа</div>
      <h2>Две волны вместо одной</h2>
      <p class="lead">Смысл разделения в том, что стоимость подписчика заранее неизвестна: ни у нас, ни у площадок
      нет данных по нашей тематике в MAX. Первая волна — это замер на четырёх лучших каналах.
      Вторая волна покупается по её результатам, а не по прайсу.</p>
      <div class="hr"></div>
      <h2 style="font-size:15px;margin-top:6px">Первая волна — %s ₽ без НДС</h2>
      <p class="lead">Четыре канала с лучшим откликом, у каждого свой лид-магнит. Одна неделя.</p>
      %s
      <div class="hr"></div>
      <h2 style="font-size:15px">Вторая волна — по результату</h2>
      <p class="lead">Берётся, если подписчик из первой волны обошёлся в приемлемые деньги.
      Здесь же добавляем замену логистическому каналу.</p>
      %s
      <div class="hr"></div>
      <h2 style="font-size:15px">Не берём</h2>
      %s
      <div class="note"><b>Логистика остаётся без площадки.</b> Единственный логистический канал в списке не проходит
      по качеству. Тексты и креативы под эту аудиторию мы всё равно подготовили — они ждут нормальный канал
      по складам, недвижимости или логистике с живым ERR. Пока складская гипотеза откатывается
      на «ВЭД России»: там импортёры, и склад им нужен не меньше.</div>
      %s</div>""" % (money(s_price), lst(take), lst(wait), lst(drop), FOOT % 'План закупа'))

    # 5. лид-магниты
    cards = ''.join("""<div class="card"><span class="k">%s</span>
      <h3 style="margin-top:7px">%s</h3><ul>%s</ul></div>"""
                    % (E(m['audience']), E(m['title']), ''.join('<li>%s</li>' % E(x) for x in m['inside']))
                    for m in data['magnets'])
    pages.append("""<div class="p">
      <div class="eyebrow">Лид-магниты</div>
      <h2>Четыре файла под четыре аудитории</h2>
      <p class="lead">Один общий магнит на всех работает хуже: предпринимателю нужен бюджет объекта,
      инвестору — план и экономика, импортёру — склад. Поэтому у каждой аудитории свой файл,
      и метка в ссылке решает, какой из них отдаст бот.</p>
      <div class="cards">%s</div>
      <div class="note"><b>Название магнита не должно обещать больше файла.</b> «Калькулятор» и «финмодель»
      читаются как таблица, в которой можно менять числа. Если внутри PDF, человек забирает файл
      и отписывается в тот же день. Поэтому в названиях — «разбор», «чек-лист», «сравнение»:
      ровно то, что лежит внутри. Если решим делать настоящую таблицу, это отдельная работа и другой срок.</div>
      <div class="note"><b>Что нужно от заказчика, чтобы магниты работали.</b> Мы не ставим в файлы цифры,
      которых нет в документах: цены, сроки по конкретным объектам, доходность. Без них магнит получается
      «про структуру» — полезный, но менее цепляющий. Чтобы файлы били точно, нужны вилки стоимости
      по типам объектов и два-три реальных кейса с цифрами: площадь, срок, что пошло не так.
      Это же закроет требование Вебмастера по ценам на сайте.</div>
      %s</div>""" % (cards, FOOT % 'Лид-магниты'))
    return pages


def post_pages(data, names):
    """Аудитория — одна страница: три варианта поста с креативами.
    Раньше страница резалась по два поста, и третий уезжал на почти пустой лист."""
    order, groups = [], {}
    for i, p in enumerate(data['posts']):
        groups.setdefault(p['audience'], []).append((i, p))
        if p['audience'] not in order:
            order.append(p['audience'])
    magnets = {m['key']: m for m in data['magnets']}
    pages = []
    for aud in order:
        items = groups[aud]
        used = []
        for _, p_ in items:
            if p_['magnet'] not in used:
                used.append(p_['magnet'])
        m = magnets[used[0]]
        titles = ', '.join('<b>%s</b>' % E(magnets[k]['title']) for k in used)
        body = ''.join("""<div class="post">
            <img src="%s" alt="">
            <div><h3>%s</h3><p>%s</p></div>
          </div>""" % (data_uri(os.path.join(OUT, names[i]), 'image/png'), E(p['hook']), E(p['text']))
            for i, p in items)
        head = ('<div class="eyebrow">Аудитория · %s</div><h2>Три варианта поста</h2>'
                '<p class="lead">Лид-магниты: %s. '
                'Тексты короткие намеренно: в ленте мессенджера читают первые две строки, '
                'остальное должно только подтвердить, что файл стоит подписки. '
                'На канал берём один вариант, остальные остаются на ротацию во второй волне.</p>'
                % (E(aud), titles))
        pages.append('<div class="p">%s%s%s</div>' % (head, body, FOOT % E(aud)))
    return pages


def scenario_page(data):
    """Во что обойдётся подписчик при разной конверсии. Считаем от первой волны:
    сценарии от всего списка вводят в заблуждение, потому что часть каналов мы не берём."""
    take = [c for c in data['channels'] if c['verdict'] == 'берём']
    price, reach = sum(c['price'] for c in take), sum(c['reach'] for c in take)
    vat = price * 1.2
    all_price = sum(c['price'] for c in data['channels']) * 1.2
    all_reach = sum(c['reach'] for c in data['channels'])
    cells = ''
    for conv, label in ((0.005, 'осторожный'), (0.01, 'рабочий'), (0.02, 'хороший')):
        subs = round(reach * conv)
        cells += ('<div><b>%s ₽</b><span>%s: %s%% охвата → %d подписчиков.<br>Без НДС — %s ₽</span></div>'
                  % (money(round(vat / subs)), label, dec(conv * 100, 1), subs, money(round(price / subs))))
    worst_all = round(all_price / max(1, round(all_reach * 0.005)))
    return """<div class="p">
      <div class="eyebrow">Ожидания</div>
      <h2>Во что обойдётся подписчик</h2>
      <p class="lead">Точной конверсии из просмотра в подписку в MAX по нашей тематике не знает никто —
      площадка молодая, публичных бенчмарков нет. Поэтому считаем вилку: три сценария от охвата первой волны
      (%s заинтересованных показов, %s ₽ с НДС).</p>
      <div class="big" style="grid-template-columns:repeat(3,1fr)">%s</div>
      <div class="note"><b>Почему считаем от первой волны, а не от всего списка.</b> Если взять весь прайс
      целиком — %s ₽ с НДС и %s показов, — при осторожном сценарии подписчик выходит в %s ₽.
      Разница не в конверсии, а в том, что половину бюджета съедают каналы, которые пост почти не увидят.
      Отказ от них — это и есть главный рычаг в стоимости подписчика.</div>
      <div class="note"><b>Как читать эти цифры на защите.</b> Осторожный сценарий — не провал, а нормальный
      старт для площадки без истории. Решение о второй волне принимается по факту: уложились в рабочий
      сценарий — докупаем, вышли за осторожный — меняем не каналы, а магнит и первый экран поста.</div>
      %s</div>""" % (money(reach), money(round(vat)), cells,
                     money(round(all_price)), money(all_reach), money(worst_all), FOOT % 'Ожидания')


def tail_pages(data):
    metrics = [
        ('Подписчиков с канала', 'Считается по метке в ссылке. Основная цифра закупа: она показывает, какой канал реально работает.'),
        ('Цена подписчика', 'Стоимость размещения делённая на число подписчиков с этой метки. Ориентир для второй волны.'),
        ('Дошли до файла', 'Доля тех, кто после подписки нажал «Проверить» и забрал PDF. Если она низкая — проблема в боте или в обещании поста.'),
        ('Отписки за 7 дней', 'Сколько ушло сразу после получения файла. Высокая отписка означает, что магнит не совпал с содержанием канала.'),
        ('Запросы на анализ участка', 'Первое действие, где появляется контакт. Считается отдельно от заявок: человек ещё не покупает проект, но уже показывает объект.'),
        ('Заявки с канала', 'Считается в горизонте месяцев: у объекта длинный цикл. Мерить посев только заявками первой недели бессмысленно.'),
    ]
    plan = [
        ('До запуска', 'Доработать бота под метки и четыре файла. Собрать сами PDF-магниты. Получить от заказчика вилки цен и кейсы с цифрами.'),
        ('Согласование', 'Утвердить тексты и креативы с заказчиком, выбрать по одному варианту на канал — остальные остаются на ротацию.'),
        ('Первая волна', 'Четыре канала за одну неделю, у каждого своя метка. Разнести посты по дням, а не ставить в один день: так видно вклад каждого.'),
        ('Замер', 'Через неделю после последнего поста свести цену подписчика по каналам и долю дошедших до файла.'),
        ('Вторая волна', 'Докупить каналы с приемлемой ценой подписчика, поменять тексты на вторые варианты, добавить замену логистическому каналу.'),
    ]
    return ["""<div class="p">
      <div class="eyebrow">Замер</div>
      <h2>Что считаем и чего ждём</h2>
      <p class="lead">Посев в мессенджере нельзя мерить переходами на сайт: из ленты в браузер уходят единицы,
      а метка теряется. Мерим подписку — она остаётся и привязана к каналу.</p>
      <div class="steps">%s</div>
      <div class="note"><b>Про ожидания.</b> Объект капитального строительства — покупка с циклом в месяцы.
      Подписчик, пришедший с посева, чаще всего оставляет заявку не сразу, а когда у него появляется участок
      или задача. Поэтому посев оценивается по цене подписчика и его удержанию, а заявки считаются накопительно.
      Ждать заявок в неделю размещения — верный способ закрыть работающий канал.</div>
      %s</div>""" % (''.join('<div class="step"><div class="step__n">%d</div><div><b>%s</b><span>%s</span></div></div>'
                             % (i + 1, E(t), E(d)) for i, (t, d) in enumerate(metrics)), FOOT % 'Замер'),
            """<div class="p p--dark">
      <div class="brand"><img src="%s" alt=""><span>сфера</span></div>
      <div style="margin-top:26px">
        <div class="eyebrow">Порядок запуска</div>
        <h1 style="font-size:30px">Пять шагов<br><span class="acc">до первой волны</span></h1>
      </div>
      <div class="steps" style="margin-top:16px">%s</div>
      <div class="foot"><span>Проектная компания «Сфера»</span><span>проектирование-под-ключ.рф</span></div>
    </div>""" % (LOGO_URI,
                 ''.join('<div class="step" style="border-color:rgba(255,255,255,.18)"><div class="step__n">%d</div>'
                         '<div><b style="color:#fff">%s</b><span style="color:#aab3d1">%s</span></div></div>'
                         % (i + 1, E(t), E(d)) for i, (t, d) in enumerate(plan)))]


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    print('Креативы:')
    names = render_creatives(data)
    print('Макеты постов в ленте:')
    render_mockups(data, names)
    pages = build_pdf(data, names) + post_pages(data, names) + [scenario_page(data)] + tail_pages(data)
    doc = ('<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s%s</style></head><body>%s</body></html>'
           % (BASE, PDF_CSS, ''.join(pages)))
    os.makedirs(PDF_DIR, exist_ok=True)
    html_path = os.path.join(PDF_DIR, 'posevy-max.html')
    pdf_path = os.path.join(PDF_DIR, 'posevy-max.pdf')
    open(html_path, 'w', encoding='utf-8').write(doc)
    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer',
                    '--print-to-pdf=' + pdf_path, '--virtual-time-budget=15000', 'file://' + html_path],
                   check=True, capture_output=True)
    print('PDF: %s (%.0f КБ, страниц %d)' % (pdf_path, os.path.getsize(pdf_path) / 1024, len(pages)))
    build_brief()


# --------------------------------------------------------------- краткая версия
BRIEF_CSS = PDF_CSS + """
.au{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:11px}
.au .box{border:1px solid #e6e9f2;border-radius:12px;padding:12px 13px;background:#fbfbfd}
.au .box h3{font-size:12.5px;font-weight:800;margin-bottom:6px}
.au .box p,.au .box li{font-size:10.3px;line-height:1.45;color:#4a5064}
.au .box ul{margin:0;padding-left:15px}
.au .box li{margin-bottom:2px}
.txts{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:9px}
.txts div{border:1px solid #e6e9f2;border-radius:11px;padding:10px 11px;background:#fff}
.txts b{display:block;font-size:11.4px;line-height:1.25;margin-bottom:5px}
.txts span{font-size:9.9px;line-height:1.45;color:#4a5064}
.cres{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:9px}
.cres img{width:100%;border-radius:10px;border:1px solid #e6e9f2;display:block}
.chan{font-size:10.3px;color:#4a5064;line-height:1.5;margin-top:5px}
.chan b{color:#11163a}
"""


def brief_pages(data, names):
    """Короткая версия: одна страница на аудиторию — каналы, магнит, тексты, креативы."""
    magnets = {m['key']: m for m in data['magnets']}
    order, groups = [], {}
    for i, p in enumerate(data['posts']):
        groups.setdefault(p['audience'], []).append((i, p))
        if p['audience'] not in order:
            order.append(p['audience'])
    pages = ["""<div class="p p--dark">
      <div class="brand"><img src="%s" alt=""><span>сфера</span></div>
      <div style="margin-top:auto">
        <div class="eyebrow">Коротко · посевы в MAX</div>
        <h1>Четыре аудитории,<br><span class="acc">четыре входа</span></h1>
        <p class="lead">По странице на аудиторию: какие каналы, какой лид-магнит, три варианта текста
        и три креатива. Подробный разбор закупа и механики — в полной версии документа.</p>
      </div>
      <div class="foot"><span>Краткая версия</span><span>проектирование-под-ключ.рф</span></div>
    </div>""" % LOGO_URI]

    for aud in order:
        items = groups[aud]
        used = []
        for _, p_ in items:
            if p_['magnet'] not in used:
                used.append(p_['magnet'])
        m = magnets[used[0]]
        extra = ''.join('<p style="margin-top:7px"><b>%s</b></p>' % E(magnets[k]['title'])
                        for k in used[1:])
        chans = [c for c in data['channels'] if c['theme'] == aud]
        chan_html = '<br>'.join(
            '<b>%s</b> — %s подписчиков, отклик %s ₽, <i>%s</i>'
            % (E(c['name']), money(c['subs']), dec(c['price'] / c['reach']) if c['reach'] else '—', E(c['verdict']))
            for c in chans) or '<b>Площадка не выбрана.</b> Тексты и креативы готовы, ждут канал с живым откликом.'
        inside = ''.join('<li>%s</li>' % E(x) for x in m['inside'])
        txts = ''.join('<div><b>%s</b><span>%s</span></div>'
                       % (E(p['hook']), E(p['text'].split('\n')[0]))
                       for _, p in items)
        cres = ''.join('<img src="%s" alt="">' % data_uri(os.path.join(OUT, names[i]), 'image/png')
                       for i, _ in items)
        done = [magnets[k]['file'] for k in used if magnets[k].get('file')]
        todo = len(used) - len(done)
        status = ('Файлы: ' + ', '.join(done)) if done else ''
        if todo:
            status += (' · ещё %d в работе' % todo) if status else 'Файлы в работе: %d' % todo
        pages.append("""<div class="p">
          <div class="eyebrow">Аудитория</div><h2>%s</h2>
          <div class="au">
            <div class="box"><h3>Каналы</h3><div class="chan">%s</div></div>
            <div class="box"><h3>Лид-магниты</h3><p style="margin-bottom:5px"><b>%s</b></p><ul>%s</ul>%s
              <p style="margin-top:6px;color:#8b91a6">%s</p></div>
          </div>
          <h3 style="font-size:12.5px;font-weight:800;margin:13px 0 0">Три варианта текста</h3>
          <div class="txts">%s</div>
          <h3 style="font-size:12.5px;font-weight:800;margin:13px 0 0">Креативы к ним</h3>
          <div class="cres">%s</div>
          %s</div>""" % (E(aud), chan_html, E(m['title']), inside, extra,
                         E(status), txts, cres, FOOT % E(aud)))
    return pages


def build_brief():
    data = json.load(open(SRC, encoding='utf-8'))
    names = sorted(os.listdir(OUT))
    names = [n for n in names if n.endswith('.png')]
    names = [slug(i, p) + '.png' for i, p in enumerate(data['posts'])]
    doc = ('<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s%s</style></head><body>%s</body></html>'
           % (BASE, BRIEF_CSS, ''.join(brief_pages(data, names))))
    hp = os.path.join(PDF_DIR, 'posevy-max-kratko.html')
    pp = os.path.join(PDF_DIR, 'posevy-max-kratko.pdf')
    open(hp, 'w', encoding='utf-8').write(doc)
    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer',
                    '--print-to-pdf=' + pp, '--virtual-time-budget=15000', 'file://' + hp],
                   check=True, capture_output=True)
    print('Краткая версия: %s (%.0f КБ)' % (pp, os.path.getsize(pp) / 1024))


if __name__ == '__main__':
    main()
