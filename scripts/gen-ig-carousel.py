#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Слайды карусели для Инстаграма: фирменная вёрстка плюс сцены из Higgsfield.

Почему не генерацией целиком. Текст на картинке модель рисует абракадаброй:
буквы похожи на буквы, а слов нет. Для компании, которая занимается
документами, это хуже отсутствия картинки. Поэтому сцена — изображение
без единой надписи (рисуется отдельно, Higgsfield CLI и кладётся в
content/instagram/bg), а весь текст ставит вёрстка: он настоящий.

Берёт публикацию content/instagram/<слаг>.md, разбирает строки
«**Слайд N.**» и рисует 1080×1350 — формат 4:5, самый крупный в ленте.

Слайды чередуются по типу, и это не украшение: девять одинаковых кадров
подряд листают, не читая. Обложка и финал — на фотографии, остальные —
светлая типографика с чертёжной сеткой, а кадр с кейсом снова на фото.

    python3 scripts/gen-ig-carousel.py 11-prihodite-s-zadachey
    python3 scripts/gen-ig-carousel.py            # все публикации с фоном

Кладёт в build/instagram/<слаг>/01.jpg … и собирает contact sheet
preview.jpg, чтобы всю карусель было видно одним взглядом.
"""
import os, io, re, sys, glob, base64, json

from playwright.sync_api import sync_playwright

import sys


def _chrome():
    """Путь к Chromium — общий для всех генераторов (scripts/browser.py)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from browser import chrome
    return chrome()

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'instagram')
BG = os.path.join(SRC, 'bg')
OUT = os.path.join(ROOT, 'build', 'instagram')
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')
CHROME = _chrome()
SIZE = (1080, 1350)          # 4:5 — по умолчанию
SQUARE = (1080, 1080)


def data_uri(path, mime):
    if not path or not os.path.exists(path):
        return ''
    return 'data:%s;base64,%s' % (mime, base64.b64encode(io.open(path, 'rb').read()).decode())


def font_uri():
    best, best_cyr = None, 0
    for f in glob.glob(os.path.join(ROOT, 'out', '_next', 'static', 'media', '*.woff2')):
        try:
            from fontTools.ttLib import TTFont
            cmap = TTFont(f).getBestCmap()
        except Exception:
            continue
        cyr = sum(1 for c in cmap if 0x400 <= c <= 0x4FF)
        if cyr > best_cyr:
            best, best_cyr = f, cyr
    return data_uri(best, 'font/woff2') if best and best_cyr >= 60 else ''


def esc(s):
    return (str(s).replace('&', '&amp;').replace('<', '&lt;')
            .replace('>', '&gt;').replace('"', '&quot;'))


def parse(path):
    """Фронтматтер и слайды публикации."""
    txt = io.open(path, encoding='utf-8').read()
    meta = {}
    m = re.match(r'^---\n(.*?)\n---\n(.*)$', txt, re.S)
    body = txt
    if m:
        body = m.group(2)
        for line in m.group(1).split('\n'):
            i = line.find(':')
            if i > 0:
                meta[line[:i].strip()] = line[i + 1:].strip().strip('"\'')
    body = re.split(r'\n\*\*Подпись\.\*\*', body)[0]
    slides = []
    for chunk in re.split(r'\n(?=\*\*Слайд )', body):
        mm = re.match(r'\*\*Слайд\s+(\d+)[^*]*\*\*\s*(.*)$', chunk.strip(), re.S)
        if not mm:
            continue
        raw = mm.group(2)
        viz = ''
        mv = re.search(r'^виз:\s*(.+)$', raw, re.M)
        if mv:
            viz = mv.group(1).strip()
            raw = raw[:mv.start()] + raw[mv.end():]
        slides.append({'n': int(mm.group(1)), 'text': ' '.join(raw.split()), 'viz': viz})
    return meta, slides


LIMIT = 58          # дальше заголовок перестаёт читаться с одного взгляда


def split_head(text):
    """Заголовок слайда и пояснение под ним. Читатель видит кадр две
    секунды: без разделения он не видит ничего, а длинный заголовок
    капслоком — это стена, которую пролистывают."""
    # Разделитель обязателен, иначе заголовок обрывается на первом
    # пробеле. Вопросительный знак остаётся в заголовке: «Нет чёткого ТЗ»
    # без него звучит утверждением, которого мы не делали.
    m = re.match(r'^(.{10,%d}?[.!?:])\s+(.*)$' % LIMIT, text)
    if m:
        return m.group(1).rstrip(' .,:—'), m.group(2)
    if len(text) <= LIMIT:
        return text.rstrip(' .'), ''
    # Режем по ближайшему разделителю, а если его нет — по слову.
    cut = text[:LIMIT]
    for sep in ('— ', ', ', ': '):
        i = cut.rfind(sep)
        if i > 24:
            return cut[:i].rstrip(' .,:—'), text[i + len(sep):].strip()
    cut = cut.rsplit(' ', 1)[0]
    return cut.rstrip(' .,:—'), text[len(cut):].strip()


CSS = """
@font-face{font-family:'Manrope';src:url('%(font)s') format('woff2');font-weight:200 800;font-display:block}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Manrope','DejaVu Sans',sans-serif;-webkit-font-smoothing:antialiased}
.c{position:relative;width:%(w)dpx;height:%(h)dpx;overflow:hidden;background:#f4f5f8}
/* Чертёжная сетка — та же, что на обложках статей сайта: лента компании
   должна узнаваться раньше, чем прочитан логотип. */
.grid{position:absolute;inset:0;background-image:
  linear-gradient(rgba(21,23,31,.055) 1px,transparent 1px),
  linear-gradient(90deg,rgba(21,23,31,.055) 1px,transparent 1px);
  background-size:54px 54px}
.photo{position:absolute;inset:0;background:url('%(bg)s') %(pos)s no-repeat}
.veil{position:absolute;inset:0;background:linear-gradient(180deg,
  rgba(255,255,255,.985) 0%%,rgba(255,255,255,.97) 31%%,rgba(255,255,255,.86) 38%%,
  rgba(255,255,255,.4) 47%%,rgba(255,255,255,0) 57%%)}
/* Финал: тёмное только под текстом сверху и под кнопкой снизу, середина
   открыта. Сплошная вуаль на тёмной сцене давала чёрное пятно, в котором
   не разобрать, что на фото (заказчик, 20.11.2026). */
.veilDown{position:absolute;inset:0;background:linear-gradient(180deg,
  rgba(10,12,24,.93) 0%%,rgba(10,12,24,.86) 30%%,rgba(10,12,24,.4) 46%%,rgba(10,12,24,.08) 60%%,
  rgba(10,12,24,.12) 72%%,rgba(10,12,24,.7) 88%%,rgba(10,12,24,.9) 100%%)}
.arc{position:absolute;border-radius:50%%;border:20px solid #ff5a1f}
.arc--a{width:420px;height:420px;right:-190px;top:-180px}
.arc--b{width:250px;height:250px;right:-95px;top:-95px;border-width:17px}
.in{position:relative;z-index:3;height:100%%;padding:%(pad)s;display:flex;
  flex-direction:column}
.brand{display:flex;align-items:center;gap:16px}
.brand img{width:66px;height:66px}
.brand b{display:block;font-size:34px;font-weight:800;letter-spacing:.06em;color:#15171f;line-height:1}
.brand span{display:block;font-size:12px;font-weight:700;letter-spacing:.15em;color:#4a5165;
  text-transform:uppercase;margin-top:6px;line-height:1.4}
.c.dark .brand b{color:#ffffff}
.c.dark .brand span{color:rgba(255,255,255,.75)}
.bottom{margin-top:auto;display:flex;flex-direction:column;gap:22px;align-items:flex-start}
.foot{display:flex;align-items:center;gap:16px;font-size:22px;font-weight:700;color:#6b7280}
.foot b{font-weight:800;color:#15171f;letter-spacing:.06em}
.foot i{font-style:normal;opacity:.45}

h1{font-size:%(h1)dpx;line-height:1.04;font-weight:800;letter-spacing:-.03em;color:#15171f;
  text-transform:uppercase;margin-top:42px;max-width:820px}
/* Ширина заголовка кончается до фирменных дуг справа сверху: длинная
   первая строка уходила под дугу, и последнее слово читалось поверх
   оранжевого кольца (карусель про адрес, 20.11.2026). */
h1 em{font-style:normal;color:#fff;background:#ff5a1f;padding:0 16px 8px;
  box-shadow:0 12px 36px rgba(255,90,31,.3);display:inline-block;margin:6px 0}
.dark h1{color:#fff}
.sub{margin-top:24px;font-size:33px;line-height:1.34;font-weight:600;color:#3b4252;max-width:860px}
.dark .sub{color:rgba(255,255,255,.88)}
.rule{width:96px;height:7px;background:#ff5a1f;border-radius:4px;margin-top:38px}
.pts{list-style:none;margin-top:28px;display:grid;gap:13px;justify-items:start}
.pts li{display:flex;align-items:center;gap:18px;background:#fff;border-radius:22px;
  padding:16px 32px 16px 16px;box-shadow:0 14px 38px rgba(13,16,32,.1);max-width:100%%}
.pts li i{flex:0 0 56px;width:56px;height:56px;border-radius:16px;background:rgba(255,90,31,.12);
  display:grid;place-items:center}
.pts li svg{width:30px;height:30px;fill:none;stroke:#ff5a1f;stroke-width:2.4;
  stroke-linecap:round;stroke-linejoin:round}
.pts li.no i{background:rgba(21,23,31,.08)}
.pts li.no svg{stroke:#15171f}
.pts li span{font-size:30px;font-weight:700;color:#15171f;line-height:1.2}
.mets{margin-top:34px;display:grid;gap:16px}
.met{background:#fff;border-radius:24px;padding:26px 34px;display:flex;align-items:baseline;
  gap:22px;box-shadow:0 16px 42px rgba(13,16,32,.1)}
.met b{font-size:76px;font-weight:800;color:#ff5a1f;letter-spacing:-.03em;line-height:1}
.met span{font-size:28px;font-weight:700;color:#3b4252;line-height:1.2}
.big{position:absolute;right:-30px;bottom:-120px;z-index:1;font-size:460px;font-weight:800;
  line-height:.8;color:rgba(21,23,31,.045);letter-spacing:-.06em}
.ticks{position:absolute;left:74px;bottom:168px;z-index:2;display:flex;gap:10px}
.ticks i{width:46px;height:6px;border-radius:3px;background:rgba(21,23,31,.12)}
.ticks i.on{background:#ff5a1f}
.photo-kadr .foot{background:rgba(255,255,255,.96);color:#15171f;padding:12px 24px;
  border-radius:999px;width:max-content;box-shadow:0 12px 30px rgba(13,16,32,.18)}
.photo-kadr .foot b{color:#15171f}
.dark .foot{background:rgba(255,255,255,.14);color:rgba(255,255,255,.8);padding:12px 24px;
  border-radius:999px;width:max-content;box-shadow:none}
.dark .foot b{color:#fff}
.dark .foot{color:rgba(255,255,255,.75)}
.swipe{display:inline-flex;align-items:center;gap:14px;font-size:24px;
  font-weight:800;color:#fff;background:#ff5a1f;padding:15px 28px;border-radius:999px;
  text-transform:uppercase;letter-spacing:.06em;width:max-content;
  box-shadow:0 16px 40px rgba(255,90,31,.4)}
.cta{display:inline-flex;align-items:center;gap:14px;background:#ff5a1f;
  color:#fff;font-size:30px;font-weight:800;padding:20px 34px;border-radius:18px;
  box-shadow:0 18px 44px rgba(255,90,31,.38);width:max-content;max-width:100%%}
"""


ICON = ('<svg viewBox="0 0 24 24"><path d="M5 12.5 10 17l9-10"/></svg>')
# Пункт, который начинается с «✕», — это то, чего нет или нельзя. Галочка
# рядом с «в реестре — нет» читалась бы как «всё в порядке», ровно наоборот.
CROSS = ('<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>')


def viz_block(viz):
    """Нижняя половина кадра. Пустое поле в ленте читается как
    недоделанный слайд, поэтому у каждого кадра есть своё содержание:
    пункты, цифры или фотография."""
    if not viz:
        return '', 'plain'
    parts = [x.strip() for x in viz.split('|')]
    kind = parts[0].lower()
    rest = parts[1:]
    if kind.startswith('фото'):
        return '', 'photo:' + (kind.split(None, 1)[1] if ' ' in kind else '')
    if kind.startswith('пункты'):
        li = ''.join(
            '<li class="no"><i>%s</i><span>%s</span></li>' % (CROSS, esc(t[1:].strip()))
            if t.startswith('✕') else
            '<li><i>%s</i><span>%s</span></li>' % (ICON, esc(t)) for t in rest[:4])
        return '<ul class="pts">%s</ul>' % li, 'plain'
    if kind.startswith('цифры'):
        cells = ''
        for t in rest[:3]:
            big, _, small = t.partition('/')
            cells += ('<div class="met"><b>%s</b><span>%s</span></div>'
                      % (esc(big.strip()), esc(small.strip())))
        return '<div class="mets">%s</div>' % cells, 'plain'
    return '', 'plain'


def html(font, logo, bg, kind, num, total, head, sub, size, block='', pos='center', cta=''):
    dark = 'dark' if kind == 'photo-dark' in kind else ''
    is_photo = kind.startswith('photo')
    cls = 'dark' if kind == 'photo-dark' else ('photo-kadr' if kind == 'photo' else '')
    layers = ''
    if is_photo:
        layers = '<div class="photo"></div>' + (
            '<div class="veilDown"></div>' if kind == 'photo-dark' else '<div class="veil"></div>')
    else:
        # Полоски показывают, сколько слайдов пройдено: карусель
        # дочитывают заметно чаще, когда видно, что она конечна.
        ticks = ''.join('<i class="%s"></i>' % ('on' if i < num else '')
                        for i in range(min(total, 10)))
        layers = ('<div class="grid"></div><div class="big">%d</div>'
                  '<div class="ticks">%s</div>' % (num, ticks))
    act = ''
    if num == 1:
        act = '<div class="swipe">Листайте →</div>'
    elif num == total:
        # Текст кнопки — поле cta публикации: призыв под тему карусели.
        act = '<div class="cta">%s</div>' % esc(cta or 'Расскажите, что хотите построить')
    tail = ('<div class="bottom">%s<div class="foot">'
            '<span>проектирование-под-ключ.рф</span><i>·</i><b>%02d / %02d</b>'
            '</div></div>' % (act, num, total))
    return """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s</style></head>
<body><div class="c %s">%s
  <div class="arc arc--a"></div><div class="arc arc--b"></div>
  <div class="in">
    <div class="brand"><img src="%s" alt="">
      <div><b>СФЕРА</b><span>Проектирование<br>и РНС под ключ</span></div></div>
    <h1>%s</h1>
    %s
    %s
    %s
  </div>
</div></body></html>""" % (
        CSS % {'font': font, 'w': SIZE[0], 'h': SIZE[1], 'bg': bg, 'h1': size, 'pos': pos,
               'pad': '52px 56px 46px' if SIZE == SQUARE else '72px 74px 66px'},
        cls, layers, logo, head,
        ('<div class="sub">%s</div>' % esc(sub)) if sub else '',
        block or '<div class="rule"></div>', tail)


def accent(head):
    """Последние два-три слова — акцентом: иначе заголовок в ленте
    читается одним серым блоком."""
    words = head.split()
    if len(words) < 4:
        return esc(head)
    k = 2 if len(words) > 6 else 1
    return esc(' '.join(words[:-k])) + ' <em>' + esc(' '.join(words[-k:])) + '</em>'


def build(slug):
    path = os.path.join(SRC, slug + '.md')
    if not os.path.exists(path):
        print('нет публикации %s' % path)
        return 0
    meta, slides = parse(path)
    if not slides:
        print('%s — слайдов не нашлось' % slug)
        return 0
    bgname = meta.get('bg') or ''
    bgs = [b for b in (bgname.split(',') if bgname else []) if b.strip()]
    if not bgs:
        bgs = [os.path.basename(f)[:-4] for f in sorted(glob.glob(os.path.join(BG, '*.jpg')))][:2]
    if not bgs:
        print('%s — нет фонов в content/instagram/bg' % slug)
        return 0

    font, logo = font_uri(), data_uri(LOGO, 'image/png')
    out = os.path.join(OUT, slug + ('-kvadrat' if SIZE == SQUARE else ''))
    os.makedirs(out, exist_ok=True)
    total = len(slides)
    made = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        page = b.new_page(viewport={'width': SIZE[0], 'height': SIZE[1]}, device_scale_factor=1)
        for i, sl in enumerate(slides):
            n = i + 1
            head, sub = split_head(sl['text'])
            block, vkind = viz_block(sl.get('viz', ''))
            zoom = ''
            if vkind.startswith('photo'):
                want = vkind.split(':', 1)[1].strip()
                # «фото имя 128%» — увеличить сцену от верхнего края: объект
                # уходит ниже и не попадает под подпись и черту слайда.
                zoom = ''
                if ' ' in want:
                    want, zoom = want.split(None, 1)
                bgf = want if want and os.path.exists(os.path.join(BG, want + '.jpg')) else bgs[0]
                kind = 'photo-dark' if n == total else 'photo'
            else:
                kind, bgf = 'plain', bgs[0]
            size = 92 if len(head) <= 26 else (78 if len(head) <= 42 else 64)
            if SIZE == SQUARE:
                size = int(size * 0.82)
            # Рисованный план ставим низом кадра: под текстом тогда
            # остаётся пустой стол, а не выцветшие подписи чертежа.
            pos = 'center 82%/cover' if bgf == 'chertezh' else 'center center/cover'
            if vkind.startswith('photo') and zoom.endswith('%'):
                pos = 'center top/auto ' + zoom
            page.set_content(html(font, logo, data_uri(os.path.join(BG, bgf + '.jpg'), 'image/jpeg'),
                                  kind, n, total, accent(head), sub, size, block, pos, meta.get('cta', '')))
            page.wait_for_timeout(260)
            f = os.path.join(out, '%02d.jpg' % n)
            page.screenshot(path=f, type='jpeg', quality=92)
            made.append(f)
            if block and sub:
                low = sub.lower()
                dup = [w for w in re.findall(r'[а-яёa-z]{5,}', block.lower())
                       if w in low]
                if len(set(dup)) >= 2:
                    print('  ВНИМАНИЕ: слайд %d повторяет в подписи то, что стоит '
                          'пунктами (%s) — перепишите подзаголовок'
                          % (n, ', '.join(sorted(set(dup))[:4])))
            print('  %02d.jpg — %s' % (n, head[:52]))
        b.close()

    # Контрольный лист: всю карусель видно одним взглядом, и сразу
    # заметно, если два соседних кадра получились одинаковыми.
    try:
        from PIL import Image
        cols = 3
        rows = (len(made) + cols - 1) // cols
        tw, th = 360, 450
        sheet = Image.new('RGB', (cols * tw, rows * th), '#e9ebf0')
        for i, f in enumerate(made):
            im = Image.open(f).resize((tw - 8, th - 8))
            sheet.paste(im, ((i % cols) * tw + 4, (i // cols) * th + 4))
        sheet.save(os.path.join(out, 'preview.jpg'), quality=88)
    except Exception as e:
        print('  контрольный лист не собрался: %s' % e)
    return len(made)


def main():
    global SIZE
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--kvadrat' in sys.argv:
        SIZE = SQUARE
    slugs = args or [os.path.basename(f)[:-3]
                     for f in sorted(glob.glob(os.path.join(SRC, '*.md')))]
    total = 0
    for s in slugs:
        print(s)
        total += build(s)
    print('слайдов: %d' % total)


if __name__ == '__main__':
    main()
