#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Креативы карточек «типы объектов» на главной.

Карточки типов — фотографии. Там, где своей фотографии нет, рисуем изометрию
в том же стиле, что обложки статей: светлый фон с чертёжной сеткой, серо-белые
объёмы, оранжевый акцент. Стоки в проекте не используем.

Сцены цеха и завода оставлены в коде: пригодятся, если понадобится креатив для
нового направления, у которого своей фотографии нет.

Запуск:  python3 scripts/gen-type-covers.py
"""

import io
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cairosvg
from PIL import Image

# Геометрия и палитра — общие с генератором обложек статей
from importlib.machinery import SourceFileLoader
_covers = SourceFileLoader(
    'covers', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen-article-covers.py')
).load_module()

proj, box, plate, line, circle, path, poly, pts = (
    _covers.proj, _covers.box, _covers.plate, _covers.line,
    _covers.circle, _covers.path, _covers.poly, _covers.pts)
ORANGE, ORANGE_D, ORANGE_L = _covers.ORANGE, _covers.ORANGE_D, _covers.ORANGE_L
MUTED, LINE, STROKE, TOP, BG = _covers.MUTED, _covers.LINE, _covers.STROKE, _covers.TOP, _covers.BG
shadow, iso_dash_rect = _covers.shadow, _covers.iso_dash_rect

W, H = 1280, 720
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   'public', 'assets', 'types')


def bg():
    """Фон карточки: чуть темнее, чем у обложек статей — карточка мельче."""
    out = ['<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
    out.append('<circle cx="1060" cy="90" r="380" fill="%s" opacity="0.08"/>' % ORANGE)
    out.append('<circle cx="120" cy="690" r="300" fill="%s" opacity="0.05"/>' % ORANGE_L)
    step = 30
    for i in range(0, W + step, step):
        out.append(line((i, 0), (i, H), LINE, 1, opacity=0.7, cap='butt'))
    for i in range(0, H + step, step):
        out.append(line((0, i), (W, i), LINE, 1, opacity=0.7, cap='butt'))
    for i in range(0, W + step * 5, step * 5):
        out.append(line((i, 0), (i, H), '#d5dae6', 1.2, opacity=0.75, cap='butt'))
    for i in range(0, H + step * 5, step * 5):
        out.append(line((0, i), (W, i), '#d5dae6', 1.2, opacity=0.75, cap='butt'))
    return ''.join(out)


def svg(body):
    defs = ('<defs><filter id="soft" x="-25%" y="-60%" width="150%" height="220%">'
            '<feGaussianBlur stdDeviation="24"/></filter></defs>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" '
            'viewBox="0 0 %d %d">%s</svg>' % (W, H, W, H, defs + bg() + body))


def save(name, body):
    png = cairosvg.svg2png(bytestring=svg(body).encode('utf-8'), output_width=W, output_height=H)
    img = Image.open(io.BytesIO(png)).convert('RGB')
    p = os.path.join(OUT, name + '.webp')
    img.save(p, 'WEBP', quality=86, method=6)
    print('%-22s %6.1f KB' % (name + '.webp', os.path.getsize(p) / 1024))


def cover_ceh():
    """Цех в разрезе. Кровля закрывает только дальнюю половину пролёта:
    иначе она перекрывает оборудование, ради которого сцена и рисуется.
    Порядок отрисовки — от дальнего к ближнему, как того требует изометрия."""
    ox, oy, s = 640, 430, 1.52
    o = []
    o.append(shadow(640, 690, 400, 46, 0.11))

    X0, X1, Y0, Y1, HGT = -150, 150, -100, 100, 88

    o.append(plate(X0, Y0, 0, X1 - X0, Y1 - Y0, '#e8ebf3', STROKE, 1.4, ox, oy, s))
    for yy in (-30, 46):
        o.append(line(proj(X0, yy, 0.4, ox, oy, s), proj(X1, yy, 0.4, ox, oy, s),
                      ORANGE, 2.4, dash='12 9', opacity=0.5))

    def wall(x0, y0, x1, y1, fill):
        a = proj(x0, y0, 0, ox, oy, s); b = proj(x1, y1, 0, ox, oy, s)
        c = proj(x1, y1, HGT, ox, oy, s); d = proj(x0, y0, HGT, ox, oy, s)
        return poly([a, b, c, d], fill, STROKE, 1.2)
    o.append(wall(X0, Y0, X1, Y0, '#eaedf4'))
    o.append(wall(X0, Y0, X0, Y1, '#dfe3ed'))

    # рабочие места у дальней стены
    for xx in (-118, -46, 26, 98):
        o.append(box(xx, -88, 0, 30, 18, 15, False, ox, oy, s))

    # колонны
    for xx in (X0, -75, 0, 75, X1):
        for yy in (Y0, Y1):
            o.append(line(proj(xx, yy, 0, ox, oy, s), proj(xx, yy, HGT, ox, oy, s), '#b9c0d2', 4.5))

    # кровля только над дальней половиной — передняя остаётся открытой
    YR = -4
    for i in range(4):
        x0 = X0 + i * 75
        o.append(box(x0, Y0, HGT, 52, YR - Y0, 20, False, ox, oy, s,
                     top='#f4f6fb', left='#e4e8f0', right='#d2d7e4'))
        a = proj(x0 + 52, Y0, HGT, ox, oy, s)
        b = proj(x0 + 52, YR, HGT, ox, oy, s)
        c = proj(x0 + 52, YR, HGT + 20, ox, oy, s)
        d = proj(x0 + 52, Y0, HGT + 20, ox, oy, s)
        o.append(poly([a, b, c, d], '#cfe0ff', STROKE, 1.1, opacity=0.8))
    # ферма по открытому краю кровли
    o.append(line(proj(X0, YR, HGT, ox, oy, s), proj(X1, YR, HGT, ox, oy, s), '#aab2c6', 4))

    # мостовой кран в открытой части
    bx = 34
    o.append(line(proj(bx, -60, HGT - 10, ox, oy, s), proj(bx, 60, HGT - 10, ox, oy, s), ORANGE, 8))
    o.append(line(proj(bx + 14, -60, HGT - 10, ox, oy, s), proj(bx + 14, 60, HGT - 10, ox, oy, s), ORANGE_D, 3, opacity=0.65))
    hk = proj(bx + 7, 18, HGT - 10, ox, oy, s)
    o.append(line((hk[0], hk[1]), (hk[0], hk[1] + 46), MUTED, 2.6))
    o.append('<rect x="%.1f" y="%.1f" width="32" height="19" rx="4" fill="%s"/>' % (hk[0] - 16, hk[1] + 44, ORANGE_D))

    # линия оборудования в открытой части — рисуется последней, она ближе всех
    for i, xx in enumerate((-126, -66, -6, 54)):
        o.append(box(xx, 26, 0, 46, 46, 32, i == 1, ox, oy, s))

    # ворота в торце
    o.append(box(X1 - 4, 30, 0, 4, 60, 52, True, ox, oy, s))

    # размерная линия высоты
    a = proj(X1, Y0, 0, ox, oy, s)
    b = proj(X1, Y0, HGT + 20, ox, oy, s)
    o.append(line((a[0] + 44, a[1]), (b[0] + 44, b[1]), ORANGE_D, 3))
    for pnt in (a, b):
        o.append(line((pnt[0] + 32, pnt[1]), (pnt[0] + 56, pnt[1]), ORANGE_D, 3))
    return ''.join(o)


def cover_zavod():
    """Завод: площадка с несколькими корпусами, трубой, дорогой и очередями."""
    ox, oy, s = 640, 300, 1.34
    o = []
    o.append(shadow(640, 648, 420, 48, 0.11))
    o.append(plate(-260, -200, 0, 520, 400, '#eceef4', STROKE, 1.4, ox, oy, s))
    o.append(iso_dash_rect(-260, -200, 0.6, 520, 400, ORANGE, 2.6, '13 10', ox, oy, s))

    # дорога через площадку
    o.append(plate(-260, -30, 0.6, 520, 54, '#dfe3ed', None, 0, ox, oy, s))
    for i in range(-240, 241, 60):
        p1 = proj(i, -3, 1.2, ox, oy, s)
        p2 = proj(i + 30, -3, 1.2, ox, oy, s)
        o.append(line(p1, p2, '#ffffff', 3.4))

    # главный производственный корпус
    o.append(box(-210, -170, 0, 190, 128, 84, False, ox, oy, s))
    o.append(box(-210, -170, 84, 190, 128, 10, False, ox, oy, s,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # второй корпус
    o.append(box(10, -170, 0, 150, 128, 68, False, ox, oy, s))
    o.append(box(10, -170, 68, 150, 128, 9, True, ox, oy, s))
    # склад
    o.append(box(-190, 60, 0, 160, 110, 52, False, ox, oy, s))
    # административно-бытовой корпус
    o.append(box(40, 60, 0, 90, 110, 74, False, ox, oy, s))
    for i in range(3):
        o.append(box(40, 60 + i * 34, 74, 90, 4, 4, True, ox, oy, s))

    # труба
    t = proj(196, -150, 0, ox, oy, s)
    o.append('<g transform="translate(%.1f %.1f)">' % (t[0], t[1]))
    o.append('<path d="M -13 4 L -9 -150 L 9 -150 L 13 4 Z" fill="#e7eaf1" stroke="%s" stroke-width="1.2"/>' % STROKE)
    o.append('<rect x="-11" y="-120" width="22" height="13" fill="%s"/>' % ORANGE)
    o.append('<rect x="-11" y="-86" width="22" height="13" fill="%s" opacity="0.6"/>' % ORANGE)
    o.append('</g>')

    # фуры на дороге
    for (fx, orange) in ((-140, False), (60, True)):
        o.append(box(fx, -22, 1.6, 54, 22, 20, orange, ox, oy, s))
        o.append(box(fx + 54, -22, 1.6, 20, 22, 24, False, ox, oy, s))

    # очереди строительства: пунктирные пятна под будущие корпуса
    o.append(iso_dash_rect(180, 60, 1.2, 74, 110, '#3f9f6a', 2.6, '11 8', ox, oy, s))

    return ''.join(o)


# Сейчас у всех карточек есть фотографии, поэтому по умолчанию скрипт
# ничего не перерисовывает. Сцены остаются на случай нового направления,
# для которого фотографии не будет: добавьте её сюда и запустите.
SCENES = {}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in SCENES.items():
        save(name, fn())
