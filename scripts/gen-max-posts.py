#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Креативы и пачка постов для каналов MAX и Telegram.

Посты лежат в content/max/posts/*.md: фронтматтер (время выхода, формат,
заголовок, сцена) и текст поста. Скрипт рисует к каждому картинку и
собирает пачку, которую хостинг сам заливает в очередь публикаций.

На выходе:
  public/bot/import/media/<дата>.jpg   картинки
  public/bot/import/plan-<месяц>.json  пачка для автоимпорта

Картинка подчинена формату поста: разбор и инструкция — светлые, цифра,
ошибка и кейс — тёмные. Лента не должна выглядеть однообразной лентой
одинаковых плашек, иначе её перестают замечать.

Запуск:  python3 scripts/gen-max-posts.py
Зависимости: playwright + Chromium, шрифт Manrope из сборки (npm run build).
"""

import base64
import glob
import html
import io
import json
import os
import re
import sys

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
SRC = os.path.join(ROOT, 'content', 'max', 'posts')
OUT = os.path.join(ROOT, 'public', 'bot', 'import')
MEDIA = os.path.join(OUT, 'media')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')
SIZE = (1200, 750)

E = lambda s: html.escape(str(s))


def data_uri(path, mime):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def font_uri():
    """Шрифт берём из сборки Next: один и тот же на сайте и на картинках."""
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

# Сцена задаёт не только цвет, но и подпись-ярлык: по ленте должно быть
# видно, что это за пост, ещё до чтения первой строки.
SCENES = {
    'number': dict(theme='dark',  label='цифра',        accent='#ff5a1f'),
    'stop':   dict(theme='dark',  label='так не надо',  accent='#ff4d4d'),
    'case':   dict(theme='dark',  label='объект',       accent='#11c2a7'),
    'doc':    dict(theme='light', label='разбор',       accent='#2b36ff'),
    'clock':  dict(theme='light', label='сроки',        accent='#2b36ff'),
    'list':   dict(theme='light', label='по пунктам',   accent='#ff5a1f'),
    'calc':   dict(theme='light', label='расчёт',       accent='#ff5a1f'),
    'ask':    dict(theme='light', label='вопрос',       accent='#11c2a7'),
    'note':   dict(theme='light', label='из практики',  accent='#5c6374'),
}

CSS = """
@font-face{font-family:'Manrope';src:url('%s') format('woff2');font-weight:200 800;font-display:block}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Manrope','DejaVu Sans',sans-serif;-webkit-font-smoothing:antialiased}
.slide{position:relative;overflow:hidden;width:%dpx;height:%dpx;padding:56px 62px;
  display:flex;flex-direction:column;justify-content:space-between}
.slide:before{content:'';position:absolute;inset:0;background-size:44px 44px}
.slide > *{position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:12px;font-size:26px;font-weight:800}
.brand img{width:32px;height:32px}
.badge{display:inline-block;border-radius:99px;padding:9px 22px;font-size:15px;font-weight:800;
  letter-spacing:.14em;text-transform:uppercase;margin-bottom:24px}
h1{font-size:66px;line-height:1.06;font-weight:800;letter-spacing:-.02em}
.foot{display:flex;justify-content:space-between;align-items:flex-end;padding-top:18px;font-size:17px}
.deco{position:absolute;z-index:1}
/* тёмная */
.t-dark .slide{background:#131c40}
.t-dark .slide:before{background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),
  linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px)}
.t-dark h1{color:#fff}
.t-dark .brand{color:#ff5a1f}
.t-dark .foot{color:#8f99bd;border-top:1px solid rgba(255,255,255,.16)}
.t-dark .deco{right:-170px;top:-190px;width:700px;height:700px;border-radius:50%%;
  background:radial-gradient(circle,rgba(255,90,31,.2),transparent 66%%)}
/* светлая */
.t-light .slide{background:#f7f6f3}
.t-light .slide:before{background-image:linear-gradient(rgba(43,54,255,.05) 1px,transparent 1px),
  linear-gradient(90deg,rgba(43,54,255,.05) 1px,transparent 1px)}
.t-light h1{color:#11163a}
.t-light .brand{color:#ff5a1f}
.t-light .foot{color:#8b91a4;border-top:1px solid #e2e5ee}
.t-light .deco{right:-60px;bottom:-80px;width:420px;height:300px;
  background-image:linear-gradient(rgba(255,90,31,.34) 2px,transparent 2px),
  linear-gradient(90deg,rgba(255,90,31,.34) 2px,transparent 2px);background-size:105px 75px;
  border-top:2px solid rgba(255,90,31,.34);border-left:2px solid rgba(255,90,31,.34)}
""" % (FONT, SIZE[0], SIZE[1])


def card_html(title, scene):
    s = SCENES.get(scene, SCENES['doc'])
    dark = s['theme'] == 'dark'
    # Длинный заголовок кегль уменьшает: обрезанное слово выглядит браком.
    size = 66 if len(title) <= 34 else (54 if len(title) <= 52 else 44)
    badge = ('background:rgba(255,255,255,.08);color:%s;border:2px solid %s'
             if dark else 'background:#fff;color:%s;border:2px solid %s') % (s['accent'], s['accent'])
    return """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s
h1{font-size:%dpx}
.badge{%s}
</style></head><body class="t-%s"><div class="slide">
  <div class="deco"></div>
  <div class="brand"><img src="%s" alt=""><span>сфера</span></div>
  <div><span class="badge">%s</span><h1>%s</h1></div>
  <div class="foot"><span>Проектирование и разрешения на строительство</span>
    <span>проектирование-под-ключ.рф</span></div>
</div></body></html>""" % (CSS, size, badge, s['theme'], LOGO_URI, E(s['label']), E(title))


def read_posts():
    out = []
    for f in sorted(glob.glob(os.path.join(SRC, '*.md'))):
        raw = io.open(f, encoding='utf-8').read()
        m = re.match(r'^---\n(.*?)\n---\n(.*)$', raw, re.S)
        if not m:
            print('  пропускаю без фронтматтера:', os.path.basename(f))
            continue
        head, body = m.group(1), m.group(2).strip()
        def fld(k, dflt=''):
            mm = re.search(r'^%s:\s*"?(.*?)"?\s*$' % k, head, re.M)
            return mm.group(1) if mm else dflt
        out.append(dict(file=os.path.basename(f), at=fld('at'), fmt=fld('format'),
                        title=fld('title'), scene=fld('scene', 'doc'),
                        rubric=fld('rubric'), visual=fld('visual'),
                        # Карточку рисует gen-max-cards.py и кладёт рядом
                        # с пачкой; здесь мы её только подхватываем.
                        image=fld('image'),
                        # Подпись компании добавляет очередь. Пост, который
                        # сам заканчивается обращением от имени компании,
                        # получил бы её дважды — для таких ставится
                        # nosign: true во фронтматтере.
                        nosign=fld('nosign').lower() in ('true', 'да', 'yes', '1'),
                        text=body))
    return out


def uid_of(p):
    """Номер поста для очереди: дата плюс отпечаток содержимого.

    Очередь пропускает уже принятые номера, иначе пачка задваивалась бы
    при каждом открытии раздела. Но из-за этого правка в репозитории до
    канала не доезжала: номер тот же — пост не обновится. Отпечаток
    решает обе задачи: пока ничего не менялось, номер прежний; правка
    даёт новый номер, старый черновик снимается автоуборкой, а на его
    место приезжает исправленный.

    В отпечаток входит и картинка. Сначала считался только текст, и
    нарисованные карточки не доехали бы вовсе: тексты не менялись,
    номера остались прежними, и автоимпорт посчитал бы посты уже
    ввезёнными.
    """
    import hashlib
    key = p['text'] + '|' + (p.get('image') or '')
    h = hashlib.md5(key.encode('utf-8')).hexdigest()[:6]
    return 'kan-' + p['file'].replace('.md', '') + '-' + h


def main():
    posts = read_posts()
    if not posts:
        print('нет постов в', SRC)
        return 1
    os.makedirs(MEDIA, exist_ok=True)

    # Типовая карточка остаётся ровно у одного направления — подсветки
    # статей. Остальным нужен свой визуал: фото объекта, скан документа,
    # схема под конкретный пост. Рисовать им одинаковые плашки значит
    # сделать ленту, которую перестают замечать.
    # Заголовок карточки: поле title, а если его нет — первая строка поста.
    # Она и так написана как заголовок: именно её человек видит в превью.
    for p in posts:
        if not p.get('title'):
            first = p['text'].strip().split('\n')[0]
            p['title'] = re.sub(r'[*#]', '', first).strip()
    drawn = [p for p in posts if p.get('rubric') == 'article']
    if drawn:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path=CHROME)
            pg = br.new_page(viewport={'width': SIZE[0], 'height': SIZE[1]},
                             device_scale_factor=1)
            for p in drawn:
                name = p['file'].replace('.md', '.jpg')
                pg.set_content(card_html(p['title'], p['scene']), wait_until='load')
                pg.wait_for_timeout(120)
                pg.screenshot(path=os.path.join(MEDIA, name), type='jpeg', quality=88)
                p['image'] = name
            br.close()
    # Если картинка уже нарисована (поле image в посте) и файл на месте,
    # оставляем её: типовая плашка рисуется только тем, у кого своей нет.
    for p in posts:
        if p.get('image') and not os.path.exists(os.path.join(MEDIA, p['image'])):
            print('  нет файла картинки: %s — %s' % (p['file'], p['image']))
            p['image'] = ''
        p.setdefault('image', '')

    # Месяц берём из первой даты: пачка — это календарный месяц, и имя
    # файла должно говорить, какой именно, иначе импорт не отличить.
    month = posts[0]['file'][:7]
    pack = {
        'month': month,
        'note': 'Пачка постов для каналов. Импортируется в очередь черновиками.',
        'posts': [dict(uid=uid_of(p), at=p['at'], text=p['text'],
                       image=p['image'], title=p['title'], format=p['fmt'],
                       rubric=p.get('rubric', ''), visual=p.get('visual', ''),
                       nosign=p.get('nosign', False)) for p in posts],
    }
    path = os.path.join(OUT, 'plan-%s.json' % month)
    io.open(path, 'w', encoding='utf-8').write(
        json.dumps(pack, ensure_ascii=False, indent=1))
    # Подпись компании добавляется при публикации, и её длину надо держать
    # в уме: пост с картинкой свыше 1000 знаков Telegram рвёт надвое.
    SIGN = 135
    for p in posts:
        add = 0 if p.get('nosign') else SIGN
        total = len(p['text']) + add
        if total > 1000:
            print('  ДЛИННО: %s — %d знаков%s, выйдет %d и порвётся надвое'
                  % (p['file'], len(p['text']),
                     '' if p.get('nosign') else ' + подпись', total))
        elif total > 950:
            print('  впритык: %s — %d из 1000' % (p['file'], total))

    print('постов: %d, из них с типовой карточкой: %d' % (len(posts), len(drawn)))
    print('остальным нужен свой визуал — заметка в поле visual у каждого поста')
    print('пачка:', path)
    return 0


if __name__ == '__main__':
    sys.exit(main())
