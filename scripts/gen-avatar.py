#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Аватарка и обложка канала для внешних площадок (Дзен, VC) из фирменного лого.

Дзен показывает аватар кругом и мелко — в ленте это 40–96 px. Поэтому знак
берётся крупно, всё важное держится внутри безопасного круга, а мелкий текст
добавляется только в вариантах, где он не разваливается.

Обложка канала рисуется в браузере — ради фирменного шрифта Manrope из сборки
Next.js, поэтому перед запуском нужен `npm run build`.

Запуск:  python3 scripts/gen-avatar.py
Результат: build/avatar/*.png (аватарки), build/avatar/cover-dzen.png (обложка
1920×480) и build/avatar/_preview.png — лист с кружками 320 / 96 / 40 px,
чтобы выбрать вариант «как в ленте».
"""

import os
from PIL import Image, ImageDraw, ImageFilter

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
SRC = os.path.join(ROOT, 'public/assets/logo.png')
OUT = os.path.join(ROOT, 'build', 'avatar')
SIZE = 1024

INK = (10, 11, 18)
INK2 = (23, 28, 63)
INDIGO = (43, 54, 255)
ORANGE = (255, 90, 31)
ORANGE_D = (232, 72, 15)
WHITE = (255, 255, 255)

MARK_BOX = (0, 0, 360, 360)      # знак в исходном логотипе
TEXT_BOX = (496, 0, 1640, 360)   # слово «сфера»


def cut(box):
    """Кусок логотипа как маска: 0 — фон, 255 — краска (со сглаживанием)."""
    im = Image.open(SRC).convert('RGB').crop(box)
    w, h = im.size
    px = im.load()
    mask = Image.new('L', (w, h), 0)
    mp = mask.load()
    # нормируем по расстоянию от белого до фирменного оранжевого исходника
    base = (239, 98, 26)
    dmax = sum((255 - c) ** 2 for c in base) ** 0.5
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            d = ((255 - r) ** 2 + (255 - g) ** 2 + (255 - b) ** 2) ** 0.5
            mp[x, y] = min(255, int(255 * d / dmax))
    return mask.crop(mask.getbbox())


def tinted(mask, color, width):
    m = mask.resize((width, int(width * mask.size[1] / mask.size[0])), Image.LANCZOS)
    layer = Image.new('RGBA', m.size, color + (0,))
    layer.putalpha(m)
    return layer


def gradient(size, c1, c2, n=192):
    """Диагональный градиент без швов: считаем мелкую сетку и растягиваем."""
    small = Image.new('RGB', (n, n))
    px = small.load()
    for y in range(n):
        for x in range(n):
            t = (x + y) / (2 * (n - 1))
            px[x, y] = tuple(int(c1[k] + (c2[k] - c1[k]) * t) for k in range(3))
    return small.resize((size, size), Image.BICUBIC)


def grid(img, step=64, color=(255, 255, 255), alpha=14):
    """Чертёжная сетка — тот же приём, что на первом экране сайта."""
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for x in range(0, img.size[0] + 1, step):
        d.line([(x, 0), (x, img.size[1])], fill=color + (alpha,))
    for y in range(0, img.size[1] + 1, step):
        d.line([(0, y), (img.size[0], y)], fill=color + (alpha,))
    return Image.alpha_composite(img.convert('RGBA'), layer)


def glow(layer, pos, color, blur=48, strength=140):
    """Мягкое свечение под знаком. Блюрится на полном холсте, иначе видно квадрат."""
    a = Image.new('L', (SIZE, SIZE), 0)
    a.paste(layer.getchannel('A'), pos)
    a = a.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: int(v * strength / 255))
    g = Image.new('RGBA', (SIZE, SIZE), color + (0,))
    g.putalpha(a)
    return g


def place(bg, layer, cy, cx=None):
    x = (bg.size[0] - layer.size[0]) // 2 if cx is None else cx - layer.size[0] // 2
    bg.alpha_composite(layer, (x, cy - layer.size[1] // 2))


def ring(img, color, width=10, inset=6, alpha=255):
    d = ImageDraw.Draw(img)
    d.ellipse([inset, inset, img.size[0] - inset, img.size[1] - inset],
              outline=color + (alpha,), width=width)
    return img


def build():
    mark = cut(MARK_BOX)
    word = cut(TEXT_BOX)
    made = {}

    # 1. Тёмная со знаком и подписью — основной вариант
    bg = grid(gradient(SIZE, INK, INK2))
    m = tinted(mark, ORANGE, 430)
    bg.alpha_composite(glow(m, ((SIZE - m.size[0]) // 2, 430 - m.size[1] // 2), ORANGE))
    place(bg, m, 430)
    place(bg, tinted(word, WHITE, 360), 730)
    made['dzen-dark'] = bg

    # 2. Оранжевая, только знак — максимально читаемо в мелком круге
    bg = gradient(SIZE, (255, 122, 24), ORANGE_D)
    bg = grid(bg.convert('RGBA'), step=64, alpha=18)
    m = tinted(mark, WHITE, 560)
    place(bg, m, SIZE // 2)
    made['dzen-orange'] = bg

    # 3. Светлая: белый фон, оранжевое кольцо, знак и подпись
    bg = Image.new('RGBA', (SIZE, SIZE), WHITE + (255,))
    bg = grid(bg, step=64, color=(43, 54, 255), alpha=10)
    ring(bg, ORANGE, width=14, inset=18)
    m = tinted(mark, ORANGE, 400)
    place(bg, m, 420)
    place(bg, tinted(word, INK, 330), 720)
    made['dzen-light'] = bg

    # 4. Тёмная, только знак — для мессенджеров и мелких аватаров
    bg = grid(gradient(SIZE, INK, (18, 22, 52)))
    m = tinted(mark, ORANGE, 600)
    bg.alpha_composite(glow(m, ((SIZE - m.size[0]) // 2, (SIZE - m.size[1]) // 2), ORANGE,
                            blur=64, strength=115))
    place(bg, m, SIZE // 2)
    made['dzen-mark'] = bg

    # 5. Синяя со знаком: второй фирменный цвет, если оранжевый приелся
    bg = gradient(SIZE, INDIGO, (17, 22, 58))
    bg = grid(bg.convert('RGBA'), step=64, alpha=16)
    m = tinted(mark, WHITE, 430)
    place(bg, m, 430)
    place(bg, tinted(word, WHITE, 360), 730)
    made['dzen-indigo'] = bg

    os.makedirs(OUT, exist_ok=True)
    for name, img in made.items():
        img.convert('RGB').save(os.path.join(OUT, name + '.png'), optimize=True)
        print('%-14s %s' % (name, os.path.join('build/avatar', name + '.png')))
    return made


def circle(img, size):
    im = img.convert('RGBA').resize((size, size), Image.LANCZOS)
    mask = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size * 4 - 1, size * 4 - 1], fill=255)
    im.putalpha(mask.resize((size, size), Image.LANCZOS))
    return im


def preview(made):
    """Лист с кружками: 320 px — как в шапке канала, 96 и 40 — как в ленте."""
    sizes = (320, 96, 40)
    pad, gap = 40, 34
    row_h = max(sizes) + gap
    w = pad * 2 + sum(sizes) + gap * (len(sizes) - 1) + 260
    h = pad * 2 + row_h * len(made)
    sheet = Image.new('RGB', (w, h), (244, 245, 249))
    d = ImageDraw.Draw(sheet)
    y = pad
    for name, img in made.items():
        x = pad
        for s in sizes:
            sheet.paste(circle(img, s), (x, y + (max(sizes) - s) // 2), circle(img, s))
            x += s + gap
        d.text((x + 10, y + max(sizes) // 2 - 6), name, fill=(21, 23, 31))
        y += row_h
    p = os.path.join(OUT, '_preview.png')
    sheet.save(p)
    print('\nПревью: build/avatar/_preview.png')


# ── обложка канала ──────────────────────────────────────────────────────────

COVER = (1920, 480)


def fonts_css():
    """Manrope из сборки Next.js. Какой файл с кириллицей — решает браузер:
    объявляем каждый woff2 отдельным семейством и перечисляем их по порядку."""
    import base64
    import glob
    faces, names = '', []
    for i, f in enumerate(sorted(glob.glob(os.path.join(ROOT, 'out/_next/static/media/*.woff2')))):
        with open(f, 'rb') as fh:
            uri = 'data:font/woff2;base64,' + base64.b64encode(fh.read()).decode()
        faces += "@font-face{font-family:'f%d';src:url('%s') format('woff2');font-weight:200 800;font-display:block}" % (i, uri)
        names.append("'f%d'" % i)
    return faces, ','.join(names) + (',' if names else '') + "'DejaVu Sans',sans-serif"


def cover():
    """Обложка канала: важное держим по центру — на телефоне края обрезаются."""
    import base64
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print('обложка пропущена: нет playwright')
        return None
    chrome = _chrome()
    if not os.path.exists(chrome):
        print('обложка пропущена: нет Chromium')
        return None

    with open(os.path.join(ROOT, 'public/assets/logo-mark.png'), 'rb') as fh:
        mark = 'data:image/png;base64,' + base64.b64encode(fh.read()).decode()
    faces, family = fonts_css()

    html = """<!doctype html><meta charset="utf-8"><style>
    %s
    *{margin:0;padding:0;box-sizing:border-box}
    body{width:%dpx;height:%dpx;font-family:%s;overflow:hidden}
    .c{position:relative;width:100%%;height:100%%;display:flex;flex-direction:column;
       align-items:center;justify-content:center;gap:18px;color:#fff;
       background:linear-gradient(135deg,#0a0b12 0%%,#171c3f 100%%)}
    .c::before{content:'';position:absolute;inset:0;
       background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),
                        linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);
       background-size:64px 64px}
    .c::after{content:'';position:absolute;left:50%%;top:38%%;width:760px;height:760px;
       transform:translate(-50%%,-50%%);border-radius:50%%;
       background:radial-gradient(circle,rgba(255,90,31,.30) 0%%,rgba(255,90,31,0) 62%%)}
    .row{position:relative;display:flex;align-items:center;gap:26px}
    .row img{width:104px;height:104px}
    .row b{font-size:104px;font-weight:800;letter-spacing:-.03em;line-height:1}
    .kicker{position:relative;font-size:22px;font-weight:800;letter-spacing:.34em;
       text-transform:uppercase;color:#ff5a1f}
    .sub{position:relative;font-size:30px;font-weight:500;color:#c9cee6}
    .meta{position:relative;font-size:20px;color:#8f99bd;letter-spacing:.01em}
    </style><div class="c">
      <div class="row"><img src="%s"><b>сфера</b></div>
      <div class="kicker">проектная компания</div>
      <div class="sub">Проектирование коммерческой недвижимости и получение РНС</div>
      <div class="meta">Москва · Московская и Тверская области · с 2014 года · 1500+ проектов</div>
    </div>""" % (faces, COVER[0], COVER[1], family, mark)

    path = os.path.join(OUT, 'cover-dzen.png')
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': COVER[0], 'height': COVER[1]}, device_scale_factor=1)
        pg.set_content(html)
        pg.wait_for_timeout(400)
        pg.screenshot(path=path)
        b.close()
    print('%-14s %s' % ('cover-dzen', 'build/avatar/cover-dzen.png'))
    return path


if __name__ == '__main__':
    preview(build())
    cover()
