#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Генератор фирменных обложек для статей.

Рисует изометрические SVG-сцены в стиле сайта (светлый фон с чертёжной
сеткой, серо-белые объёмы, оранжевый акцент) и конвертирует их в WebP
1376x768 — тот же формат, что у ранее нарисованных обложек.

Запуск:  python3 scripts/gen-article-covers.py
Зависимости: pip install pillow cairosvg
"""

import io
import math
import os

import cairosvg
from PIL import Image

W, H = 1376, 768
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   'public', 'assets', 'articles')

# --- палитра сайта -----------------------------------------------------------
ORANGE = '#ff5a1f'
ORANGE_D = '#e8480f'
ORANGE_L = '#ff8f5e'
INK = '#15171f'
MUTED = '#5c6374'
LINE = '#e3e6ef'
BG = '#f7f6f3'

# грани объёмов
TOP = '#ffffff'
LEFT = '#e7eaf1'
RIGHT = '#d3d8e4'
TOP_O = '#ff7a44'
LEFT_O = ORANGE
RIGHT_O = ORANGE_D
STROKE = '#c3c9d8'

COS30 = math.cos(math.radians(30))
SIN30 = 0.5


def proj(x, y, z, ox=0.0, oy=0.0, s=1.0):
    """Изометрическая проекция: x — вправо-вниз, y — влево-вниз, z — вверх."""
    return (ox + (x - y) * COS30 * s, oy + (x + y) * SIN30 * s - z * s)


def pts(seq):
    return ' '.join('%.2f,%.2f' % p for p in seq)


def poly(seq, fill, stroke=None, sw=1.0, opacity=None, extra=''):
    s = '<polygon points="%s" fill="%s"' % (pts(seq), fill)
    if stroke:
        s += ' stroke="%s" stroke-width="%.2f" stroke-linejoin="round"' % (stroke, sw)
    if opacity is not None:
        s += ' opacity="%.2f"' % opacity
    if extra:
        s += ' ' + extra
    return s + ' />'


def box(x, y, z, w, d, h, o=False, ox=0.0, oy=0.0, s=1.0, stroke=STROKE, sw=1.1,
        top=None, left=None, right=None):
    """Изометрический параллелепипед. o=True — оранжевый."""
    t = top or (TOP_O if o else TOP)
    l = left or (LEFT_O if o else LEFT)
    r = right or (RIGHT_O if o else RIGHT)
    P = lambda a, b, c: proj(a, b, c, ox, oy, s)
    top_f = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)]
    left_f = [P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)]
    right_f = [P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)]
    return (poly(left_f, l, stroke, sw) + poly(right_f, r, stroke, sw)
            + poly(top_f, t, stroke, sw))


def plate(x, y, z, w, d, fill='#eceef4', stroke=STROKE, sw=1.1, ox=0.0, oy=0.0,
          s=1.0, opacity=None):
    """Плоская площадка (горизонтальный четырёхугольник)."""
    P = lambda a, b: proj(a, b, z, ox, oy, s)
    return poly([P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)], fill,
                stroke, sw, opacity)


def line(p1, p2, color=MUTED, sw=1.2, dash=None, cap='round', opacity=None):
    s = ('<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="%s" '
         'stroke-width="%.2f" stroke-linecap="%s"' % (p1[0], p1[1], p2[0], p2[1],
                                                      color, sw, cap))
    if dash:
        s += ' stroke-dasharray="%s"' % dash
    if opacity is not None:
        s += ' opacity="%.2f"' % opacity
    return s + ' />'


def circle(cx, cy, r, fill='none', stroke=None, sw=1.2, dash=None, opacity=None):
    s = '<circle cx="%.2f" cy="%.2f" r="%.2f" fill="%s"' % (cx, cy, r, fill)
    if stroke:
        s += ' stroke="%s" stroke-width="%.2f"' % (stroke, sw)
    if dash:
        s += ' stroke-dasharray="%s"' % dash
    if opacity is not None:
        s += ' opacity="%.2f"' % opacity
    return s + ' />'


def path(d, fill='none', stroke=None, sw=1.2, dash=None, cap='round', opacity=None):
    s = '<path d="%s" fill="%s"' % (d, fill)
    if stroke:
        s += (' stroke="%s" stroke-width="%.2f" stroke-linecap="%s" '
              'stroke-linejoin="round"' % (stroke, sw, cap))
    if dash:
        s += ' stroke-dasharray="%s"' % dash
    if opacity is not None:
        s += ' opacity="%.2f"' % opacity
    return s + ' />'


def iso_dash_rect(x, y, z, w, d, color=ORANGE, sw=2.4, dash='10 8', ox=0, oy=0, s=1.0):
    """Пунктирный контур горизонтального прямоугольника."""
    P = lambda a, b: proj(a, b, z, ox, oy, s)
    p = [P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)]
    return poly(p, 'none', color, sw, extra='stroke-dasharray="%s"' % dash)


def bg():
    """Фон: бумага, чертёжная сетка, мягкие цветовые пятна."""
    out = ['<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
    out.append('<circle cx="1150" cy="120" r="440" fill="%s" opacity="0.07"/>' % ORANGE)
    out.append('<circle cx="150" cy="740" r="360" fill="%s" opacity="0.05"/>' % ORANGE_L)
    step = 32
    for i in range(0, W + step, step):
        out.append(line((i, 0), (i, H), LINE, 1, opacity=0.75, cap='butt'))
    for i in range(0, H + step, step):
        out.append(line((0, i), (W, i), LINE, 1, opacity=0.75, cap='butt'))
    for i in range(0, W + step * 5, step * 5):
        out.append(line((i, 0), (i, H), '#d5dae6', 1.2, opacity=0.8, cap='butt'))
    for i in range(0, H + step * 5, step * 5):
        out.append(line((0, i), (W, i), '#d5dae6', 1.2, opacity=0.8, cap='butt'))
    return ''.join(out)


def shadow(cx, cy, rx, ry, opacity=0.10):
    """Мягкая тень-подложка под сценой (размытый эллипс)."""
    return ('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="#38405c" '
            'opacity="%.2f" filter="url(#soft)"/>' % (cx, cy, rx, ry, opacity))


def check_badge(cx, cy, r=54, color=ORANGE):
    """Круглая печать с галочкой."""
    out = [circle(cx, cy + 4, r, '#38405c', opacity=0.10)]
    out.append(circle(cx, cy, r, '#ffffff', color, r * 0.13))
    out.append(circle(cx, cy, r * 0.74, 'none', color, 1.6, dash='4 5', opacity=0.65))
    k = r * 0.42
    out.append(path('M %.1f %.1f L %.1f %.1f L %.1f %.1f' % (
        cx - k, cy + k * 0.05, cx - k * 0.25, cy + k * 0.62, cx + k * 0.95, cy - k * 0.62),
        'none', color, r * 0.15))
    return ''.join(out)


def svg(body):
    defs = ('<defs><filter id="soft" x="-25%" y="-60%" width="150%" height="220%">'
            '<feGaussianBlur stdDeviation="26"/></filter></defs>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" '
            'viewBox="0 0 %d %d">%s</svg>' % (W, H, W, H, defs + bg() + body))


def save(name, body):
    png = cairosvg.svg2png(bytestring=svg(body).encode('utf-8'),
                           output_width=W, output_height=H)
    img = Image.open(io.BytesIO(png)).convert('RGB')
    p = os.path.join(OUT, name + '.webp')
    img.save(p, 'WEBP', quality=88, method=6)
    print('%-46s %6.1f KB' % (name + '.webp', os.path.getsize(p) / 1024))


# =============================================================================
#  Сцены
# =============================================================================

def cover_gpzu():
    """ГПЗУ: планшет участка с пятном застройки, отступами и размерами."""
    ox, oy, s = 850, 380, 1.16
    o = []
    o.append(shadow(850, 690, 380, 54, 0.11))
    # плита участка
    o.append(plate(-170, -170, 0, 340, 340, '#f2f3f7', STROKE, 1.5, ox, oy, s))
    for i in range(-170, 171, 34):
        o.append(line(proj(i, -170, 0, ox, oy, s), proj(i, 170, 0, ox, oy, s),
                      '#d4d9e6', 1, opacity=0.9))
        o.append(line(proj(-170, i, 0, ox, oy, s), proj(170, i, 0, ox, oy, s),
                      '#d4d9e6', 1, opacity=0.9))
    # границы участка
    o.append(iso_dash_rect(-170, -170, 0.4, 340, 340, ORANGE, 3.4, '15 11', ox, oy, s))
    # линия допустимых отступов
    o.append(iso_dash_rect(-118, -118, 0.6, 236, 236, ORANGE_L, 2.2, '8 8', ox, oy, s))
    # пятно застройки
    o.append(plate(-104, -104, 0.8, 208, 208, ORANGE, None, 0, ox, oy, s, 0.15))
    # размерные линии отступов (до здания, чтобы лежали на плите)
    for (a, b, c, d) in [(-170, -140, -118, -140), (-140, -170, -140, -118)]:
        p1, p2 = proj(a, b, 1, ox, oy, s), proj(c, d, 1, ox, oy, s)
        o.append(line(p1, p2, ORANGE_D, 3))
        o.append(circle(p1[0], p1[1], 5, ORANGE_D))
        o.append(circle(p2[0], p2[1], 5, ORANGE_D))
    # здание внутри пятна застройки — меньше пятна, видны отступы
    o.append(box(-92, -60, 1, 152, 148, 84, False, ox, oy, s))
    o.append(box(-92, -60, 85, 152, 148, 10, False, ox, oy, s,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-92, -60, 95, 34, 148, 12, True, ox, oy, s))
    for i in range(3):
        o.append(box(-76 + i * 46, 86, 28, 30, 2, 42, True, ox, oy, s))
    # угловые маркеры участка
    for (a, b) in [(-170, -170), (170, -170), (170, 170), (-170, 170)]:
        p = proj(a, b, 0.4, ox, oy, s)
        o.append(circle(p[0], p[1], 9, '#ffffff', ORANGE, 3.6))
    # лист градплана слева
    o.append('<g transform="translate(96 246) rotate(-8)">')
    o.append('<rect x="-5" y="9" width="214" height="278" rx="9" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="214" height="278" rx="9" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="22" y="26" width="96" height="12" rx="6" fill="%s"/>' % ORANGE)
    for i, wd in enumerate([170, 142, 160, 126]):
        o.append('<rect x="22" y="%d" width="%d" height="8" rx="4" fill="%s" opacity="0.55"/>'
                 % (60 + i * 22, wd, LINE))
    o.append('<rect x="22" y="164" width="170" height="90" rx="6" fill="none" stroke="%s" stroke-width="2" stroke-dasharray="8 6"/>' % ORANGE_L)
    o.append('<rect x="44" y="186" width="72" height="46" fill="%s" opacity="0.45"/>' % ORANGE)
    o.append('<rect x="44" y="186" width="72" height="46" fill="none" stroke="%s" stroke-width="2"/>' % ORANGE)
    o.append('</g>')
    return ''.join(o)


def cover_vvod():
    """Ввод в эксплуатацию: готовое здание, акт с печатью и ключ."""
    ox, oy, s = 820, 348, 0.95
    o = []
    o.append(shadow(820, 700, 380, 52, 0.11))
    o.append(plate(-210, -210, 0, 420, 420, '#eceef4', STROKE, 1.4, ox, oy, s))
    # основной корпус
    o.append(box(-150, -150, 0, 300, 190, 150, False, ox, oy, s))
    for i in range(6):
        o.append(box(-140 + i * 48, 38, 12, 34, 2, 56, True, ox, oy, s))
    o.append(box(96, -150, 0, 34, 2, 150, True, ox, oy, s))
    o.append(box(-120, -120, 150, 90, 70, 26, False, ox, oy, s))
    o.append(box(20, -110, 150, 60, 50, 16, False, ox, oy, s))
    # низкое крыло
    o.append(box(-150, 40, 0, 130, 120, 78, False, ox, oy, s))
    o.append(box(-60, 150, 0, 70, 26, 40, True, ox, oy, s))
    # печать «объект принят»
    o.append(check_badge(1224, 216, 58))
    # акт ввода
    o.append('<g transform="translate(122 250) rotate(-7)">')
    o.append('<rect x="-5" y="9" width="228" height="290" rx="9" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="228" height="290" rx="9" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="28" width="118" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i, wd in enumerate([180, 154, 170, 136, 180]):
        o.append('<rect x="24" y="%d" width="%d" height="8" rx="4" fill="%s" opacity="0.55"/>'
                 % (64 + i * 23, wd, LINE))
    o.append(circle(162, 230, 38, '#ffffff', ORANGE, 4))
    o.append(circle(162, 230, 27, 'none', ORANGE, 1.6, dash='4 5', opacity=0.7))
    o.append(path('M 147 230 L 158 242 L 180 217', 'none', ORANGE, 6))
    o.append('<rect x="24" y="244" width="82" height="8" rx="4" fill="%s" opacity="0.55"/>' % LINE)
    o.append('</g>')
    # ключ
    o.append('<g transform="translate(430 648) rotate(-14)">')
    o.append(circle(0, 0, 28, 'none', ORANGE_D, 12))
    o.append(line((24, 0), (122, 0), ORANGE_D, 12))
    o.append(line((100, 0), (100, 24), ORANGE_D, 12))
    o.append(line((76, 0), (76, 20), ORANGE_D, 12))
    o.append('</g>')
    return ''.join(o)


def cover_samostroy():
    """Легализация самостроя: объект из «пунктирного» становится законным."""
    ox, oy, s = 705, 420, 1.0
    o = []
    o.append(shadow(705, 700, 400, 52, 0.11))
    o.append(plate(-330, -180, 0, 620, 360, '#eceef4', STROKE, 1.4, ox, oy, s))
    P = lambda a, b, c: proj(a, b, c, ox, oy, s)
    # «незаконная» часть — каркас пунктиром
    x, y, w, d, h = -300, -110, 150, 170, 118
    o.append(poly([P(x, y, 0), P(x + w, y, 0), P(x + w, y + d, 0), P(x, y + d, 0)],
                  ORANGE, None, 0, 0.08))
    edges = [
        ((x, y, 0), (x + w, y, 0)), ((x + w, y, 0), (x + w, y + d, 0)),
        ((x + w, y + d, 0), (x, y + d, 0)), ((x, y + d, 0), (x, y, 0)),
        ((x, y, h), (x + w, y, h)), ((x + w, y, h), (x + w, y + d, h)),
        ((x + w, y + d, h), (x, y + d, h)), ((x, y + d, h), (x, y, h)),
        ((x, y, 0), (x, y, h)), ((x + w, y, 0), (x + w, y, h)),
        ((x + w, y + d, 0), (x + w, y + d, h)), ((x, y + d, 0), (x, y + d, h)),
    ]
    for a, b in edges:
        o.append(line(P(*a), P(*b), '#9aa2b8', 2.6, dash='11 9'))
    # знак «!» над самостроем
    pex = P(x + w / 2, y + d / 2, h + 96)
    o.append(circle(pex[0], pex[1], 46, '#ffffff', ORANGE_D, 6.5))
    o.append(line((pex[0], pex[1] - 22), (pex[0], pex[1] + 8), ORANGE_D, 8))
    o.append(circle(pex[0], pex[1] + 24, 5, ORANGE_D))
    # «узаконенный» объект
    o.append(box(0, -130, 0, 220, 250, 150, False, ox, oy, s))
    o.append(box(0, -130, 150, 220, 250, 12, False, ox, oy, s,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(0, -130, 150, 34, 250, 16, True, ox, oy, s))
    for i in range(4):
        o.append(box(16 + i * 52, 118, 20, 34, 2, 66, True, ox, oy, s))
    # стрелка перехода
    a1 = P(x + w + 16, y + d / 2, h + 60)
    a2 = P(-16, -6, 210)
    cx1, cy1 = (a1[0] + a2[0]) / 2, min(a1[1], a2[1]) - 74
    o.append(path('M %.1f %.1f Q %.1f %.1f %.1f %.1f' % (
        a1[0], a1[1], cx1, cy1, a2[0], a2[1]), 'none', ORANGE, 6))
    o.append(path('M %.1f %.1f l -30 -8 m 30 8 l -9 29' % (a2[0], a2[1]),
                  'none', ORANGE, 6))
    # печать-галочка над узаконенным объектом
    o.append(check_badge(1200, 300, 58))
    return ''.join(o)


def cover_izyskaniya():
    """Инженерные изыскания: разрез грунта, скважина, геодезия."""
    ox, oy, s = 620, 268, 1.0
    o = []
    o.append(shadow(620, 706, 380, 54, 0.11))
    # слои грунта снизу вверх
    layers = [(-230, 58, '#bfc7d9'), (-172, 56, '#ccd3e1'),
              (-116, 56, '#dbe0ea'), (-60, 60, '#eceef4')]
    for z, th, col in layers:
        o.append(box(-190, -190, z, 380, 380, th, False, ox, oy, s,
                     top=col, left=_dark(col, 0.93), right=_dark(col, 0.84), sw=1.2))
    ztop = 0
    # точки геодезической съёмки на поверхности
    for (a, b) in [(-140, 60), (120, -130), (140, 120), (-90, -150)]:
        p = proj(a, b, ztop, ox, oy, s)
        o.append(circle(p[0], p[1], 14, 'none', ORANGE, 2.4, dash='4 5'))
        o.append(circle(p[0], p[1], 5, ORANGE))
    # устье скважины у переднего угла
    bx, by = 120, 120
    o.append(box(bx - 26, by - 26, ztop, 52, 52, 8, True, ox, oy, s))
    # ствол скважины по переднему ребру — виден «в разрезе»
    p_top = proj(bx, by, ztop, ox, oy, s)
    p_bot = proj(bx, by, -228, ox, oy, s)
    o.append(line((p_top[0], p_top[1]), (p_bot[0], p_bot[1] + 26), ORANGE_D, 10))
    for z in (-70, -128, -186):
        p = proj(bx, by, z, ox, oy, s)
        o.append(circle(p[0], p[1], 10, ORANGE, '#ffffff', 2.6))
    # буровая вышка над устьем
    top = proj(bx, by, ztop + 190, ox, oy, s)
    legs = [(-60, -60), (60, -60), (60, 60), (-60, 60)]
    for (a, b) in legs:
        o.append(line(proj(bx + a, by + b, ztop + 8, ox, oy, s), top, MUTED, 4.5, opacity=0.9))
    for frac in (0.34, 0.64):
        k = 1 - frac
        ring = [proj(bx + a * k, by + b * k, ztop + 190 * frac, ox, oy, s) for (a, b) in legs]
        o.append(poly(ring, 'none', MUTED, 2.6, 0.75))
    o.append(circle(top[0], top[1], 13, ORANGE))
    # проба грунта / керн
    o.append('<g transform="translate(1194 512)">')
    o.append('<rect x="-40" y="-150" width="80" height="256" rx="18" fill="#ffffff" stroke="%s" stroke-width="3"/>' % LINE)
    for i, col in enumerate(['#e4e8f1', '#ccd3e1', ORANGE, '#b3bccf']):
        o.append('<rect x="-31" y="%d" width="62" height="56" rx="8" fill="%s"/>'
                 % (-138 + i * 60, col))
    o.append(line((56, -138), (56, 100), MUTED, 2.4, dash='7 6', opacity=0.7))
    for yy in (-138, -18, 100):
        o.append(line((48, yy), (64, yy), MUTED, 2.4, opacity=0.7))
    o.append('</g>')
    # тренога с нивелиром
    o.append('<g transform="translate(1096 232)">')
    o.append(line((0, -18), (-44, 92), MUTED, 6))
    o.append(line((0, -18), (10, 96), MUTED, 6))
    o.append(line((0, -18), (46, 84), MUTED, 6))
    o.append('<rect x="-34" y="-58" width="66" height="42" rx="8" fill="%s"/>' % ORANGE)
    o.append('<rect x="26" y="-50" width="30" height="24" rx="6" fill="%s"/>' % ORANGE_D)
    o.append(circle(-42, -38, 11, '#ffffff', ORANGE_D, 4))
    o.append('</g>')
    return ''.join(o)


def cover_ekspertiza():
    """Экспертиза проектной документации: тома проекта, лупа, заключение."""
    o = []
    o.append(shadow(590, 706, 340, 52, 0.11))
    ox, oy, s = 570, 430, 1.05
    # стопка томов
    zz = 0
    for i, col in enumerate(['#dfe3ee', '#e7eaf1', '#f2f4f9', '#ffffff']):
        off = (3 - i) * 9
        o.append(box(-180 - off, -130 - off, zz, 360, 260, 24, False, ox, oy, s,
                     top=col, left=_dark(col, 0.93), right=_dark(col, 0.85)))
        zz += 24
    # оранжевые торцы томов на боковой грани
    for i in range(4):
        off = (3 - i) * 9
        o.append(box(-180 - off, -130 - off, i * 24 + 4, 26, 260, 16, True, ox, oy, s))
    # чертёж на верхнем томе
    P = lambda a, b: proj(a, b, zz + 1, ox, oy, s)
    o.append(poly([P(-140, -96), P(146, -96), P(146, 96), P(-140, 96)],
                  '#ffffff', LINE, 1.6))
    for i in range(-140, 147, 41):
        o.append(line(P(i, -96), P(i, 96), '#dde1ec', 1.2))
    for i in range(-96, 97, 48):
        o.append(line(P(-140, i), P(146, i), '#dde1ec', 1.2))
    o.append(poly([P(-96, -56), P(52, -56), P(52, 44), P(-96, 44)], ORANGE, None, 0, 0.20))
    o.append(poly([P(-96, -56), P(52, -56), P(52, 44), P(-96, 44)], 'none', ORANGE, 3))
    o.append(line(P(52, -6), P(128, -6), ORANGE_D, 2.6))
    o.append(line(P(-96, 68), P(52, 68), ORANGE_D, 2.6, dash='9 7'))
    # лупа
    o.append('<g transform="translate(972 430) rotate(18)">')
    o.append(circle(0, 0, 116, '#ffffff', None, 0, opacity=0.5))
    o.append(circle(0, 0, 116, 'none', ORANGE, 14))
    o.append(circle(0, 0, 116, 'none', '#ffffff', 4, opacity=0.5))
    o.append(line((82, 82), (166, 166), ORANGE_D, 22))
    o.append(path('M -50 4 L -15 43 L 56 -45', 'none', ORANGE_D, 14))
    o.append('</g>')
    # положительное заключение
    o.append('<g transform="translate(1116 116) rotate(7)">')
    o.append('<rect x="-5" y="9" width="196" height="216" rx="9" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="196" height="216" rx="9" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="20" y="22" width="96" height="12" rx="6" fill="%s"/>' % ORANGE)
    for i, wd in enumerate([154, 128, 144, 110]):
        o.append('<rect x="20" y="%d" width="%d" height="8" rx="4" fill="%s" opacity="0.55"/>'
                 % (54 + i * 22, wd, LINE))
    o.append(circle(140, 168, 30, '#ffffff', ORANGE, 3.4))
    o.append(path('M 128 168 L 137 178 L 154 158', 'none', ORANGE, 5))
    o.append('</g>')
    return ''.join(o)


def cover_tu():
    """Технические условия: инженерные сети подходят к объекту."""
    ox, oy, s = 640, 356, 1.05
    o = []
    o.append(shadow(640, 706, 400, 54, 0.11))
    o.append(plate(-230, -230, 0, 460, 460, '#eceef4', STROKE, 1.4, ox, oy, s))
    for i in range(-230, 231, 46):
        o.append(line(proj(i, -230, 0, ox, oy, s), proj(i, 230, 0, ox, oy, s),
                      '#dfe3ed', 1, opacity=0.8))
        o.append(line(proj(-230, i, 0, ox, oy, s), proj(230, i, 0, ox, oy, s),
                      '#dfe3ed', 1, opacity=0.8))
    # трассы сетей: от границ площадки к зданию
    routes = [((-230, -60), (-100, -60)), ((-60, -230), (-60, -100)),
              ((230, 70), (100, 70)), ((70, 230), (70, 100))]
    for (p1c, p2c) in routes:
        p1 = proj(p1c[0], p1c[1], 2, ox, oy, s)
        p2 = proj(p2c[0], p2c[1], 2, ox, oy, s)
        o.append(line(p1, p2, ORANGE, 11, opacity=0.28))
        o.append(line(p1, p2, ORANGE_D, 4, dash='14 10'))
        o.append(circle(p1[0], p1[1], 11, '#ffffff', ORANGE, 4))
    # здание
    o.append(box(-100, -100, 0, 200, 200, 140, False, ox, oy, s))
    o.append(box(-100, -100, 140, 200, 200, 14, False, ox, oy, s,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-100, -100, 154, 40, 128, 12, True, ox, oy, s))
    for i in range(3):
        o.append(box(-78 + i * 58, 98, 22, 36, 2, 62, True, ox, oy, s))
    # опора ЛЭП с проводами к зданию
    o.append('<g transform="translate(150 300)">')
    o.append(line((0, 16), (0, 268), MUTED, 8))
    o.append(line((-52, 56), (52, 56), MUTED, 7))
    o.append(line((-40, 100), (40, 100), MUTED, 7))
    o.append(line((-52, 56), (0, 16), MUTED, 5))
    o.append(line((52, 56), (0, 16), MUTED, 5))
    for (x0, y0) in ((-52, 56), (52, 56), (-40, 100), (40, 100)):
        o.append(circle(x0, y0, 7, ORANGE))
    o.append('</g>')
    # провода от опоры к вводу в здание
    wire_end = proj(-100, -40, 92, ox, oy, s)
    o.append(path('M 202 356 Q %.0f %.0f %.0f %.0f' % (
        (202 + wire_end[0]) / 2, max(356, wire_end[1]) + 46, wire_end[0], wire_end[1]),
        'none', ORANGE_D, 3.6))
    o.append(path('M 190 400 Q %.0f %.0f %.0f %.0f' % (
        (190 + wire_end[0]) / 2, max(400, wire_end[1] + 30) + 46, wire_end[0], wire_end[1] + 30),
        'none', ORANGE_D, 3.6))
    o.append(circle(wire_end[0], wire_end[1] + 15, 12, ORANGE, '#ffffff', 3.4))
    # бейджи ресурсов: электричество, вода, газ
    badges = [
        (1216, 152, 'M 10 -30 L -14 6 L 4 6 L -10 34', None),
        (1216, 300, None, 'drop'),
        (1216, 448, None, 'valve'),
    ]
    for (cx, cy, d, kind) in badges:
        o.append(circle(cx, cy + 4, 54, '#38405c', opacity=0.09))
        o.append(circle(cx, cy, 54, '#ffffff', ORANGE, 6))
        if d:
            o.append('<g transform="translate(%d %d)">%s</g>'
                     % (cx, cy, path(d, 'none', ORANGE_D, 9)))
        elif kind == 'drop':
            o.append('<g transform="translate(%d %d)">%s</g>' % (cx, cy, path(
                'M 0 -32 C 20 -8 28 4 28 16 A 28 28 0 1 1 -28 16 C -28 4 -20 -8 0 -32 Z',
                ORANGE_D)))
        else:
            o.append('<g transform="translate(%d %d)">' % (cx, cy))
            o.append(circle(0, 4, 20, 'none', ORANGE_D, 8))
            o.append(line((-34, 4), (-22, 4), ORANGE_D, 11, cap='butt'))
            o.append(line((22, 4), (34, 4), ORANGE_D, 11, cap='butt'))
            o.append(line((0, -16), (0, -32), ORANGE_D, 8))
            o.append(line((-16, -32), (16, -32), ORANGE_D, 8))
            o.append('</g>')
    return ''.join(o)


def _dark(hex_color, k):
    hex_color = hex_color.lstrip('#')
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (0, 2, 4))
    return '#%02x%02x%02x' % (max(0, int(r * k)), max(0, int(g * k)), max(0, int(b * k)))


def cover_rekonstrukciya():
    """Реконструкция: существующее здание и надстройка с пристройкой пунктиром."""
    ox, oy, s = 830, 372, 0.95
    o = []
    o.append(shadow(830, 706, 400, 54, 0.11))
    o.append(plate(-230, -220, 0, 470, 440, '#eceef4', STROKE, 1.4, ox, oy, s))
    # существующий корпус — сплошной
    o.append(box(-170, -140, 0, 250, 200, 132, False, ox, oy, s))
    for i in range(5):
        o.append(box(-158 + i * 48, 58, 12, 32, 2, 48, True, ox, oy, s))
    o.append(box(-60, 58, 0, 46, 2, 76, True, ox, oy, s))
    # надстраиваемый этаж — оранжевый, «новое»
    o.append(box(-170, -140, 132, 250, 200, 96, True, ox, oy, s))
    # пристройка — пунктиром, её ещё нет
    o.append(iso_dash_rect(84, -140, 0, 150, 200, ORANGE, 3.0, '13 10', ox, oy, s))
    o.append(iso_dash_rect(84, -140, 108, 150, 200, ORANGE, 2.2, '9 8', ox, oy, s))
    for xx in (84, 234):
        for yy in (-140, 60):
            a = proj(xx, yy, 0, ox, oy, s)
            b = proj(xx, yy, 108, ox, oy, s)
            o.append(line(a, b, ORANGE, 2.2, dash='9 8'))
    # стрелка роста вверх
    o.append('<g transform="translate(1218 208)">')
    o.append(line((0, 96), (0, -18), ORANGE_D, 11))
    o.append(path('M -34 8 L 0 -30 L 34 8', 'none', ORANGE_D, 11))
    o.append('</g>')
    # было / стало — два габарита
    o.append('<g transform="translate(126 250)">')
    o.append('<rect x="-5" y="9" width="214" height="212" rx="9" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="214" height="212" rx="9" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="26" width="96" height="12" rx="6" fill="%s" opacity="0.5"/>' % MUTED)
    o.append('<rect x="24" y="60" width="72" height="58" rx="4" fill="none" stroke="%s" stroke-width="3"/>' % MUTED)
    o.append(path('M 112 92 L 146 92', 'none', MUTED, 3))
    o.append(path('M 134 82 L 146 92 L 134 102', 'none', MUTED, 3))
    o.append('<rect x="156" y="46" width="34" height="86" rx="4" fill="none" stroke="%s" stroke-width="3.4"/>' % ORANGE)
    o.append('<rect x="24" y="150" width="166" height="9" rx="4" fill="%s" opacity="0.5"/>' % LINE)
    o.append('<rect x="24" y="172" width="122" height="9" rx="4" fill="%s" opacity="0.5"/>' % LINE)
    o.append('</g>')
    return ''.join(o)


def cover_prodlenie():
    """Продление: разрешение с датой и циферблат, показывающий, что срок идёт."""
    ox, oy, s = 900, 396, 0.92
    o = []
    o.append(shadow(880, 706, 370, 50, 0.11))
    o.append(plate(-200, -190, 0, 400, 380, '#eceef4', STROKE, 1.4, ox, oy, s))
    # башенный кран — стройка идёт
    o.append('<g>')
    a = proj(-190, -150, 0, ox, oy, s)
    b = proj(-190, -150, 195, ox, oy, s)
    o.append(line(a, b, MUTED, 5))
    top = proj(-190, -150, 195, ox, oy, s)
    o.append(line(top, (top[0] + 210, top[1] - 34), MUTED, 5))
    o.append(line(top, (top[0] - 72, top[1] + 12), MUTED, 5))
    o.append(line((top[0] + 168, top[1] - 27), (top[0] + 168, top[1] + 74), ORANGE, 3.4))
    o.append('</g>')
    o.append(box(-150, -130, 0, 260, 190, 120, False, ox, oy, s))
    for i in range(5):
        o.append(box(-138 + i * 50, 58, 12, 34, 2, 44, True, ox, oy, s))
    o.append(box(24, -130, 0, 34, 2, 120, True, ox, oy, s))
    # разрешение со сроком
    o.append('<g transform="translate(140 214) rotate(-6)">')
    o.append('<rect x="-5" y="9" width="236" height="300" rx="9" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="236" height="300" rx="9" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="28" width="126" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i, wd in enumerate([186, 150, 174]):
        o.append('<rect x="26" y="%d" width="%d" height="8" rx="4" fill="%s" opacity="0.55"/>'
                 % (64 + i * 23, wd, LINE))
    # строка «действует до» с подчёркиванием
    o.append('<rect x="26" y="152" width="104" height="10" rx="5" fill="%s" opacity="0.75"/>' % MUTED)
    o.append('<rect x="26" y="178" width="150" height="16" rx="8" fill="%s" opacity="0.16"/>' % ORANGE)
    o.append('<rect x="26" y="178" width="150" height="16" rx="8" fill="none" stroke="%s" stroke-width="2.4" stroke-dasharray="7 6"/>' % ORANGE)
    for i, wd in enumerate([176, 128]):
        o.append('<rect x="26" y="%d" width="%d" height="8" rx="4" fill="%s" opacity="0.55"/>'
                 % (222 + i * 22, wd, LINE))
    o.append('</g>')
    # циферблат: срок идёт
    cx, cy = 1200, 236
    o.append(circle(cx, cy + 5, 74, '#38405c', opacity=0.10))
    o.append(circle(cx, cy, 74, '#ffffff', MUTED, 5))
    o.append(circle(cx, cy, 74, 'none', ORANGE, 9, dash='121 268'))
    for ang in range(0, 360, 30):
        import math as _m
        r1, r2 = 58, 66
        a1 = _m.radians(ang)
        o.append(line((cx + r1 * _m.sin(a1), cy - r1 * _m.cos(a1)),
                      (cx + r2 * _m.sin(a1), cy - r2 * _m.cos(a1)), MUTED, 3, opacity=0.6))
    o.append(line((cx, cy), (cx, cy - 42), INK, 7))
    o.append(line((cx, cy), (cx + 34, cy + 18), ORANGE_D, 7))
    o.append(circle(cx, cy, 7, INK))
    return ''.join(o)


def cover_posle_rns():
    """После получения РНС: площадка с вешками выноса в натуру и журналом работ."""
    ox, oy, s = 860, 384, 0.95
    o = []
    o.append(shadow(860, 706, 390, 52, 0.11))
    o.append(plate(-220, -200, 0, 440, 400, '#eceef4', STROKE, 1.4, ox, oy, s))
    # пятно застройки размечено пунктиром
    o.append(iso_dash_rect(-150, -140, 2, 300, 280, ORANGE, 3.0, '14 10', ox, oy, s))
    # каркас будущего здания
    for xx in (-150, -50, 50, 150):
        for yy in (-140, 140):
            a = proj(xx, yy, 2, ox, oy, s)
            b = proj(xx, yy, 150, ox, oy, s)
            o.append(line(a, b, MUTED, 3.4))
    for z in (150, 78):
        pp = [proj(-150, -140, z, ox, oy, s), proj(150, -140, z, ox, oy, s),
              proj(150, 140, z, ox, oy, s), proj(-150, 140, z, ox, oy, s)]
        o.append(poly(pp, 'none', MUTED, 3.4))
    # фундаментная плита
    o.append(box(-150, -140, 0, 300, 280, 12, False, ox, oy, s))
    # геодезические вешки по углам
    for xx, yy in ((-186, -176), (186, -176), (186, 176), (-186, 176)):
        a = proj(xx, yy, 0, ox, oy, s)
        o.append(line(a, (a[0], a[1] - 54), ORANGE_D, 4.5))
        o.append('<rect x="%.1f" y="%.1f" width="20" height="14" fill="%s"/>' % (a[0], a[1] - 56, ORANGE))
        o.append(circle(a[0], a[1], 5, ORANGE_D))
    # журнал работ
    o.append('<g transform="translate(120 250) rotate(-5)">')
    o.append('<rect x="-5" y="9" width="226" height="286" rx="9" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="226" height="286" rx="9" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="0" y="0" width="26" height="286" rx="9" fill="%s" opacity="0.85"/>' % ORANGE)
    o.append('<rect x="48" y="26" width="120" height="12" rx="6" fill="%s" opacity="0.6"/>' % MUTED)
    for i in range(6):
        y = 66 + i * 34
        o.append(circle(60, y + 4, 9, 'none', ORANGE if i < 3 else LINE, 3))
        if i < 3:
            o.append(path('M 55 %d L 59 %d L 66 %d' % (y + 4, y + 9, y - 2), 'none', ORANGE, 3))
        o.append('<rect x="82" y="%d" width="%d" height="8" rx="4" fill="%s" opacity="0.55"/>'
                 % (y, [116, 96, 124, 104, 88, 112][i], LINE))
    o.append('</g>')
    # печать «на учёте»
    o.append(check_badge(1218, 214, 56))
    return ''.join(o)


def cover_pozhar():
    """Пожарные требования: здание, разделённое противопожарной стеной,
    эвакуационные направления и извещатель под потолком."""
    ox, oy, s = 850, 372, 0.95
    o = []
    o.append(shadow(850, 706, 400, 52, 0.11))
    o.append(plate(-230, -210, 0, 460, 420, '#eceef4', STROKE, 1.4, ox, oy, s))
    # два пожарных отсека
    o.append(box(-170, -150, 0, 160, 260, 130, False, ox, oy, s))
    o.append(box(10, -150, 0, 160, 260, 130, False, ox, oy, s))
    # противопожарная стена между ними — оранжевая
    o.append(box(-12, -150, 0, 22, 260, 158, True, ox, oy, s))
    # эвакуационные выходы
    for xx in (-120, 60):
        o.append(box(xx, 110, 0, 44, 2, 62, True, ox, oy, s))
        a = proj(xx + 22, 150, 6, ox, oy, s)
        o.append(line(a, (a[0], a[1] + 66), ORANGE_D, 5))
        o.append(path('M %.1f %.1f L %.1f %.1f L %.1f %.1f' % (
            a[0] - 16, a[1] + 48, a[0], a[1] + 70, a[0] + 16, a[1] + 48), 'none', ORANGE_D, 5))
    # извещатели на кровле
    for xx in (-110, -40, 60, 130):
        c = proj(xx, -20, 130, ox, oy, s)
        o.append(circle(c[0], c[1], 7, '#ffffff', ORANGE, 3))
        o.append(circle(c[0], c[1], 15, 'none', ORANGE, 1.6, dash='4 5', opacity=0.7))
    # карточка с классами
    o.append('<g transform="translate(120 236) rotate(-5)">')
    o.append('<rect x="-5" y="9" width="230" height="268" rx="9" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="230" height="268" rx="9" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="26" width="122" height="13" rx="6" fill="%s"/>' % ORANGE)
    labels = [58, 96, 134]
    for i, y in enumerate(labels):
        o.append('<rect x="24" y="%d" width="90" height="9" rx="4" fill="%s" opacity="0.5"/>' % (y, MUTED))
        o.append('<rect x="132" y="%d" width="%d" height="20" rx="6" fill="%s" opacity="%.2f"/>'
                 % (y - 6, [40, 56, 34][i], ORANGE, 0.16 + i * 0.12))
    o.append('<rect x="24" y="186" width="182" height="8" rx="4" fill="%s" opacity="0.55"/>' % LINE)
    o.append('<rect x="24" y="208" width="140" height="8" rx="4" fill="%s" opacity="0.55"/>' % LINE)
    o.append('<rect x="24" y="230" width="164" height="8" rx="4" fill="%s" opacity="0.55"/>' % LINE)
    o.append('</g>')
    # знак пути эвакуации
    o.append('<g transform="translate(1206 214)">')
    o.append('<rect x="-52" y="-34" width="104" height="68" rx="12" fill="#0f9d58"/>')
    o.append(path('M -22 0 L 18 0', 'none', '#ffffff', 7))
    o.append(path('M 4 -14 L 20 0 L 4 14', 'none', '#ffffff', 7))
    o.append('</g>')
    return ''.join(o)


def cover_stadii_dokumentacii():
    """Проектная и рабочая документация: две стопки альбомов —
    утверждённый комплект и рабочие чертежи с узлами."""
    ox, oy, s = 690, 372, 1.0
    o = []
    o.append(shadow(690, 700, 400, 52, 0.11))
    o.append(plate(-240, -200, 0, 480, 400, '#eceef4', STROKE, 1.4, ox, oy, s))
    # левая стопка — проектная документация (тома)
    for i in range(5):
        orange = (i == 4)
        o.append(box(-190, -110, i * 26, 150, 200, 24, orange, ox, oy, s))
    # правая стопка — рабочая документация, выше и тоньше листами
    for i in range(8):
        orange = (i == 7)
        o.append(box(30, -110, i * 17, 150, 200, 15, orange, ox, oy, s))
    # подписи-плашки на верхних томах
    a = proj(-115, -10, 5 * 26 + 4, ox, oy, s)
    b = proj(105, -10, 8 * 17 + 4, ox, oy, s)
    for c, w in ((a, 96), (b, 96)):
        o.append('<rect x="%.1f" y="%.1f" width="%d" height="14" rx="7" fill="#ffffff" opacity="0.92"/>'
                 % (c[0] - w / 2, c[1] - 7, w))
    # карточка «состав разделов»
    o.append('<g transform="translate(94 132) rotate(-4)">')
    o.append('<rect x="-5" y="9" width="252" height="196" rx="10" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="252" height="196" rx="10" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="104" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i, y in enumerate((58, 88, 118, 148)):
        o.append('<rect x="24" y="%d" width="18" height="12" rx="4" fill="%s" opacity="%.2f"/>'
                 % (y, ORANGE, 0.22 + i * 0.14))
        o.append('<rect x="52" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.5"/>'
                 % (y + 2, [166, 138, 176, 122][i], MUTED))
    o.append('</g>')
    # карточка «узел» — деталь рабочей стадии
    o.append('<g transform="translate(1046 138) rotate(4)">')
    o.append('<rect x="-5" y="9" width="248" height="224" rx="10" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="248" height="224" rx="10" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append(circle(124, 112, 74, 'none', LINE, 2, dash='7 7'))
    o.append('<rect x="76" y="86" width="96" height="20" rx="3" fill="%s" opacity="0.18"/>' % MUTED)
    o.append('<rect x="76" y="118" width="96" height="20" rx="3" fill="%s" opacity="0.18"/>' % MUTED)
    o.append(line((72, 112), (176, 112), ORANGE, 5))
    for x0 in (92, 124, 156):
        o.append(circle(x0, 112, 7, '#ffffff', ORANGE_D, 3.4))
    o.append(line((40, 196), (208, 196), MUTED, 2, dash='6 6', opacity=0.55))
    o.append('</g>')
    # стрелка «П → Р»
    o.append(path('M 618 640 L 762 640', 'none', ORANGE, 7))
    o.append(path('M 736 618 L 764 640 L 736 662', 'none', ORANGE, 7))
    return ''.join(o)


def cover_tehzakazchik():
    """Технический заказчик: фигура в центре, вокруг — участники стройки,
    связанные с ней линиями."""
    ox, oy, s = 690, 400, 1.0
    o = []
    o.append(shadow(690, 690, 380, 50, 0.11))
    o.append(plate(-200, -200, 0, 400, 400, '#eceef4', STROKE, 1.4, ox, oy, s))
    o.append(iso_dash_rect(-200, -200, 1, 400, 400, ORANGE_L, 2.2, '10 9', ox, oy, s))
    # центральный «пост» — стол с планшетом
    o.append(box(-52, -52, 0, 104, 104, 74, True, ox, oy, s))
    top = proj(0, 0, 74, ox, oy, s)
    o.append('<rect x="%.1f" y="%.1f" width="86" height="60" rx="8" fill="#ffffff" stroke="%s" stroke-width="2.4"/>'
             % (top[0] - 43, top[1] - 46, LINE))
    for i, y in enumerate((-32, -18, -4)):
        o.append('<rect x="%.1f" y="%.1f" width="%d" height="7" rx="3.5" fill="%s" opacity="%.2f"/>'
                 % (top[0] - 30, top[1] + y, [60, 44, 52][i], ORANGE, 0.75 - i * 0.2))
    # четыре участника по углам площадки
    corners = [(-150, -150), (150, -150), (150, 150), (-150, 150)]
    for (cx, cy) in corners:
        o.append(box(cx - 34, cy - 34, 0, 68, 68, 46, False, ox, oy, s))
        c = proj(cx, cy, 46, ox, oy, s)
        o.append(circle(c[0], c[1] - 14, 15, '#ffffff', ORANGE, 4))
        # связь с центром
        a = proj(0, 0, 40, ox, oy, s)
        o.append(line((a[0], a[1]), (c[0], c[1] - 4), ORANGE_D, 3, dash='9 8', opacity=0.75))
    # печать-галочка
    o.append(check_badge(1212, 190, 56))
    # карточка «функции»
    o.append('<g transform="translate(84 452) rotate(-3)">')
    o.append('<rect x="-5" y="9" width="236" height="182" rx="10" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="236" height="182" rx="10" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="22" y="22" width="112" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i, y in enumerate((56, 88, 120, 148)):
        o.append(circle(31, y + 5, 8, '#ffffff', ORANGE, 3))
        o.append(path('M 27 %d L 30 %d L 36 %d' % (y + 5, y + 9, y), 'none', ORANGE, 2.6))
        o.append('<rect x="50" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.5"/>'
                 % (y + 1, [154, 126, 162, 110][i], MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_stu():
    """СТУ: здание, выходящее за нормативную рамку, и согласованный
    документ с печатью."""
    ox, oy, s = 640, 388, 0.98
    o = []
    o.append(shadow(640, 706, 400, 52, 0.11))
    o.append(plate(-240, -220, 0, 480, 440, '#eceef4', STROKE, 1.4, ox, oy, s))
    # нормативная рамка — пунктир
    o.append(plate(-160, -140, 0.5, 260, 300, ORANGE, None, 0, ox, oy, s, opacity=0.10))
    o.append(iso_dash_rect(-160, -140, 0.7, 260, 300, MUTED, 3.0, '13 10', ox, oy, s))
    # здание, выходящее за рамку
    o.append(box(-150, -140, 0, 320, 250, 128, False, ox, oy, s))
    o.append(box(-150, -140, 128, 320, 250, 12, False, ox, oy, s,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # выступающая часть подсвечена оранжевым
    o.append(box(100, -140, 0, 70, 250, 128, True, ox, oy, s))
    # компенсирующие мероприятия — форсунки на кровле
    for xx in (-110, -40, 30, 100, 150):
        c = proj(xx, -20, 140, ox, oy, s)
        o.append(circle(c[0], c[1], 7, '#ffffff', ORANGE, 3))
        o.append(circle(c[0], c[1], 16, 'none', ORANGE, 1.6, dash='4 5', opacity=0.7))
    # размерная линия превышения
    a = proj(100, 160, 4, ox, oy, s)
    b = proj(170, 160, 4, ox, oy, s)
    o.append(line((a[0], a[1] + 52), (b[0], b[1] + 52), ORANGE_D, 3.4))
    for pnt in (a, b):
        o.append(line((pnt[0], pnt[1] + 40), (pnt[0], pnt[1] + 64), ORANGE_D, 3.4))
    # документ СТУ с печатью
    o.append('<g transform="translate(1010 122) rotate(4)">')
    o.append('<rect x="-6" y="10" width="286" height="356" rx="12" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="286" height="356" rx="12" fill="#ffffff" stroke="%s" stroke-width="2.4"/>' % LINE)
    o.append('<rect x="28" y="30" width="134" height="15" rx="7" fill="%s"/>' % ORANGE)
    o.append('<rect x="28" y="60" width="96" height="9" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    for i, y in enumerate((104, 138, 172, 206)):
        o.append('<rect x="28" y="%d" width="20" height="12" rx="4" fill="%s" opacity="%.2f"/>'
                 % (y, ORANGE, 0.2 + i * 0.13))
        o.append('<rect x="58" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.5"/>'
                 % (y + 2, [196, 164, 204, 148][i], MUTED))
    o.append(line((28, 250), (258, 250), LINE, 2, dash='8 7'))
    o.append('<rect x="28" y="272" width="120" height="9" rx="4" fill="%s" opacity="0.4"/>' % MUTED)
    o.append('<rect x="28" y="296" width="86" height="9" rx="4" fill="%s" opacity="0.4"/>' % MUTED)
    o.append('</g>')
    o.append(check_badge(1256, 428, 52))
    return ''.join(o)


def cover_obsledovanie():
    """Обследование перед реконструкцией: каркас старого здания,
    точки замеров, шурф у фундамента и заключение."""
    ox, oy, s = 630, 380, 1.0
    o = []
    o.append(shadow(630, 706, 400, 52, 0.11))
    o.append(plate(-230, -200, 0, 460, 400, '#eceef4', STROKE, 1.4, ox, oy, s))
    # существующее здание — приглушённое
    o.append(box(-150, -130, 0, 300, 260, 136, False, ox, oy, s,
                 top='#f0f1f6', left='#dfe3ec', right='#cbd1de'))
    # каркас: колонны и ригели поверх объёма
    for xx in (-90, -10, 70):
        p1 = proj(xx, 130, 4, ox, oy, s)
        p2 = proj(xx, 130, 132, ox, oy, s)
        o.append(line(p1, p2, MUTED, 3.4, opacity=0.5))
    p1 = proj(-150, 130, 96, ox, oy, s)
    p2 = proj(150, 130, 96, ox, oy, s)
    o.append(line(p1, p2, MUTED, 3.4, opacity=0.5))
    # точки инструментальных замеров
    marks = [(-110, 130, 108), (-50, 130, 52), (30, 130, 116), (150, -40, 96), (150, 60, 44)]
    for (mx, my, mz) in marks:
        c = proj(mx, my, mz, ox, oy, s)
        o.append(circle(c[0], c[1], 15, 'none', ORANGE, 2, dash='4 5', opacity=0.8))
        o.append(circle(c[0], c[1], 7, '#ffffff', ORANGE, 3.4))
    # трещина на фасаде
    f = proj(20, 130, 24, ox, oy, s)
    o.append(path('M %.1f %.1f l 10 -26 l -8 -22 l 12 -28' % (f[0], f[1]),
                  'none', ORANGE_D, 3.6))
    # шурф у фундамента
    o.append(plate(-206, 110, 0.5, 62, 62, '#dfe3ec', STROKE, 1.4, ox, oy, s))
    o.append(iso_dash_rect(-206, 110, 1.2, 62, 62, ORANGE, 3, '11 9', ox, oy, s))
    sh = proj(-175, 141, 2, ox, oy, s)
    o.append(circle(sh[0], sh[1], 9, ORANGE, '#ffffff', 3))
    # заключение с категорией состояния
    o.append('<g transform="translate(1020 152) rotate(-4)">')
    o.append('<rect x="-6" y="10" width="272" height="322" rx="12" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="272" height="322" rx="12" fill="#ffffff" stroke="%s" stroke-width="2.4"/>' % LINE)
    o.append('<rect x="26" y="28" width="150" height="15" rx="7" fill="%s"/>' % ORANGE)
    o.append('<rect x="26" y="58" width="104" height="9" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    cats = [(104, 0.16), (140, 0.30), (176, 0.72), (212, 0.20)]
    for i, (y, op) in enumerate(cats):
        o.append('<rect x="26" y="%d" width="220" height="26" rx="7" fill="%s" opacity="%.2f"/>'
                 % (y, ORANGE, op))
        o.append('<rect x="40" y="%d" width="%d" height="8" rx="4" fill="#ffffff" opacity="0.85"/>'
                 % (y + 9, [120, 148, 132, 104][i]))
    o.append('<rect x="26" y="262" width="180" height="8" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('<rect x="26" y="284" width="140" height="8" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('</g>')
    # лупа
    o.append('<g transform="translate(214 178)">')
    o.append(circle(0, 0, 46, '#ffffff', ORANGE, 8, opacity=0.96))
    o.append(line((32, 32), (66, 66), ORANGE_D, 11))
    o.append(line((-18, -6), (18, -6), MUTED, 4, opacity=0.6))
    o.append(line((-18, 10), (6, 10), MUTED, 4, opacity=0.6))
    o.append('</g>')
    return ''.join(o)


def cover_zouit():
    """ЗОУИТ: участок, срезанный охранными зонами, и оставшееся
    пятно застройки."""
    ox, oy, s = 700, 340, 1.12
    o = []
    o.append(shadow(700, 690, 400, 54, 0.11))
    # плита участка
    o.append(plate(-180, -180, 0, 360, 360, '#f2f3f7', STROKE, 1.5, ox, oy, s))
    for i in range(-180, 181, 36):
        o.append(line(proj(i, -180, 0, ox, oy, s), proj(i, 180, 0, ox, oy, s),
                      '#d4d9e6', 1, opacity=0.9))
        o.append(line(proj(-180, i, 0, ox, oy, s), proj(180, i, 0, ox, oy, s),
                      '#d4d9e6', 1, opacity=0.9))
    o.append(iso_dash_rect(-180, -180, 0.4, 360, 360, ORANGE, 3.4, '15 11', ox, oy, s))
    # охранная зона ЛЭП — дальняя полоса
    o.append(plate(-180, -180, 0.8, 360, 96, ORANGE, None, 0, ox, oy, s, opacity=0.26))
    o.append(iso_dash_rect(-180, -180, 1.0, 360, 96, ORANGE_D, 2.4, '10 8', ox, oy, s))
    # охранная зона подземной сети — левая полоса
    o.append(plate(96, -84, 0.8, 84, 264, ORANGE, None, 0, ox, oy, s, opacity=0.30))
    o.append(iso_dash_rect(96, -84, 1.0, 84, 264, ORANGE_D, 2.4, '10 8', ox, oy, s))
    p1 = proj(138, -84, 2.4, ox, oy, s)
    p2 = proj(138, 180, 2.4, ox, oy, s)
    o.append(line(p1, p2, '#ffffff', 9, opacity=0.75))
    o.append(line(p1, p2, ORANGE_D, 4.4, dash='15 11'))
    for yy in (-30, 60, 150):
        c = proj(138, yy, 3, ox, oy, s)
        o.append(circle(c[0], c[1], 10, '#ffffff', ORANGE_D, 3.4))
    # опора ЛЭП в дальней полосе
    tower = proj(30, -134, 0, ox, oy, s)
    o.append('<g transform="translate(%.1f %.1f)">' % (tower[0], tower[1]))
    o.append(line((0, 4), (0, -132), MUTED, 7))
    o.append(line((-40, -100), (40, -100), MUTED, 6))
    o.append(line((-31, -70), (31, -70), MUTED, 6))
    for (x0, y0) in ((-40, -100), (40, -100), (-31, -70), (31, -70)):
        o.append(circle(x0, y0, 6, ORANGE))
    o.append('</g>')
    # оставшееся пятно застройки
    o.append(iso_dash_rect(-180, -84, 1.2, 276, 264, '#3f9f6a', 3.2, '13 9', ox, oy, s))
    # здание внутри разрешённого пятна
    o.append(box(-124, -34, 0, 184, 164, 72, False, ox, oy, s))
    o.append(box(-124, -34, 72, 184, 164, 10, False, ox, oy, s,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-124, -34, 82, 40, 106, 9, True, ox, oy, s))
    # легенда
    o.append('<g transform="translate(70 402)">')
    o.append('<rect x="-5" y="9" width="252" height="222" rx="10" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="252" height="222" rx="10" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="22" y="24" width="126" height="13" rx="6" fill="%s"/>' % ORANGE)
    rows = [(62, ORANGE, 0.55), (104, ORANGE, 0.28), (146, '#3f9f6a', 0.75)]
    for i, (y, col, op) in enumerate(rows):
        o.append('<rect x="22" y="%d" width="26" height="18" rx="5" fill="%s" opacity="%.2f"/>'
                 % (y, col, op))
        o.append('<rect x="58" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.5"/>'
                 % (y + 5, [162, 134, 172][i], MUTED))
    o.append('<rect x="22" y="190" width="196" height="8" rx="4" fill="%s" opacity="0.4"/>' % MUTED)
    o.append('</g>')
    # знак запрета застройки в охранной зоне
    o.append('<g transform="translate(1246 158)">')
    o.append(circle(0, 4, 52, '#38405c', opacity=0.10))
    o.append(circle(0, 0, 52, '#ffffff', ORANGE_D, 9))
    o.append(line((-26, 26), (26, -26), ORANGE_D, 9))
    o.append('</g>')
    return ''.join(o)



def cover_vri():
    """Смена ВРИ: участок, у которого меняется назначение — от сельхозполя
    к коммерческому объекту, с карточкой кода использования."""
    ox, oy, sc = 660, 350, 1.10
    o = []
    o.append(shadow(680, 690, 400, 54, 0.11))
    o.append(plate(-190, -190, 0, 380, 380, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
    for i in range(-190, 191, 38):
        o.append(line(proj(i, -190, 0, ox, oy, sc), proj(i, 190, 0, ox, oy, sc),
                      '#d4d9e6', 1, opacity=0.9))
        o.append(line(proj(-190, i, 0, ox, oy, sc), proj(190, i, 0, ox, oy, sc),
                      '#d4d9e6', 1, opacity=0.9))
    o.append(iso_dash_rect(-190, -190, 0.4, 380, 380, ORANGE, 3.4, '15 11', ox, oy, sc))
    # левая половина — прежнее назначение: борозды поля
    o.append(plate(-190, -190, 0.8, 190, 380, '#3f9f6a', None, 0, ox, oy, sc, opacity=0.16))
    for i in range(-176, -8, 24):
        o.append(line(proj(i, -178, 1.2, ox, oy, sc), proj(i, 178, 1.2, ox, oy, sc),
                      '#3f9f6a', 2.6, opacity=0.45))
    # правая половина — новое назначение: здание на площадке
    o.append(plate(0, -190, 0.8, 190, 380, ORANGE, None, 0, ox, oy, sc, opacity=0.16))
    o.append(box(26, -110, 0, 140, 210, 78, False, ox, oy, sc))
    o.append(box(26, -110, 78, 140, 210, 10, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(26, -110, 88, 34, 130, 9, True, ox, oy, sc))
    # граница смены — жирная линия по центру со стрелкой перехода
    a1 = proj(0, -190, 3, ox, oy, sc)
    a2 = proj(0, 190, 3, ox, oy, sc)
    o.append(line(a1, a2, '#ffffff', 10, opacity=0.8))
    o.append(line(a1, a2, ORANGE_D, 4.4, dash='16 12'))
    # стрелка «было → стало»
    o.append('<g transform="translate(612 126)">')
    o.append(path('M -86 0 L 52 0', None, ORANGE_D, 6))
    o.append(poly([(52, -16), (86, 0), (52, 16)], ORANGE_D))
    o.append('</g>')
    # карточка кода ВРИ
    o.append('<g transform="translate(1006 402)">')
    o.append('<rect x="-5" y="9" width="286" height="216" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="286" height="216" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="26" width="118" height="13" rx="6" fill="%s"/>' % ORANGE)
    o.append('<rect x="24" y="62" width="156" height="26" rx="7" fill="%s" opacity="0.12"/>' % MUTED)
    o.append('<rect x="34" y="71" width="98" height="9" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    o.append(path('M 200 75 L 244 75', None, ORANGE_D, 5))
    o.append(poly([(244, 65), (262, 75), (244, 85)], ORANGE_D))
    o.append('<rect x="24" y="112" width="238" height="30" rx="8" fill="%s" opacity="0.16"/>' % ORANGE)
    o.append('<rect x="36" y="122" width="132" height="10" rx="5" fill="%s" opacity="0.75"/>' % ORANGE_D)
    for i, w in enumerate((214, 178)):
        o.append('<rect x="24" y="%d" width="%d" height="8" rx="4" fill="%s" opacity="0.35"/>'
                 % (162 + i * 22, w, MUTED))
    o.append('</g>')
    o.append(check_badge(1214, 168))
    return ''.join(o)


def cover_pos():
    """ПОС: стройплощадка вокруг здания — кран с зоной работы, склад,
    бытовки, временный проезд, рядом полоса календарного плана."""
    ox, oy, sc = 640, 350, 1.06
    o = []
    o.append(shadow(660, 694, 396, 54, 0.11))
    o.append(plate(-200, -200, 0, 400, 400, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
    for i in range(-200, 201, 40):
        o.append(line(proj(i, -200, 0, ox, oy, sc), proj(i, 200, 0, ox, oy, sc),
                      '#d4d9e6', 1, opacity=0.9))
        o.append(line(proj(-200, i, 0, ox, oy, sc), proj(200, i, 0, ox, oy, sc),
                      '#d4d9e6', 1, opacity=0.9))
    # ограждение площадки
    o.append(iso_dash_rect(-200, -200, 0.4, 400, 400, ORANGE, 3.4, '15 11', ox, oy, sc))
    # зона работы крана
    cr = proj(-150, 150, 2, ox, oy, sc)
    o.append(circle(cr[0], cr[1], 216, ORANGE, None, 0, opacity=0.10))
    o.append(circle(cr[0], cr[1], 216, 'none', ORANGE_D, 2.6, dash='12 9', opacity=0.65))
    # строящееся здание
    o.append(box(-30, -120, 0, 176, 200, 66, False, ox, oy, sc))
    o.append(box(-30, -120, 66, 176, 200, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # каркас недостроенного этажа: колонны и полный контур поверху
    top_z = 128
    corners = ((-30, -120), (146, -120), (146, 80), (-30, 80))
    for (dx, dy) in corners:
        o.append(line(proj(dx, dy, 74, ox, oy, sc), proj(dx, dy, top_z, ox, oy, sc), MUTED, 5))
    for i in range(4):
        a = corners[i]
        b = corners[(i + 1) % 4]
        o.append(line(proj(a[0], a[1], top_z, ox, oy, sc),
                      proj(b[0], b[1], top_z, ox, oy, sc), MUTED, 5))
    # башенный кран
    o.append('<g transform="translate(%.1f %.1f)">' % (cr[0], cr[1]))
    o.append(line((0, 6), (0, -238), MUTED, 8))
    for yy in range(-30, -238, -34):
        o.append(line((-9, yy), (9, yy - 17), MUTED, 3, opacity=0.7))
    o.append(line((-58, -238), (168, -238), ORANGE_D, 7))
    o.append(line((-58, -238), (0, -276), ORANGE_D, 4))
    o.append(line((168, -238), (0, -276), ORANGE_D, 4))
    o.append(line((124, -238), (124, -178), MUTED, 3))
    o.append('<rect x="108" y="-178" width="34" height="26" rx="5" fill="%s"/>' % ORANGE)
    o.append('</g>')
    # склад материалов
    for i, dy in enumerate((-166, -120, -74)):
        o.append(box(-184, dy, 0, 62, 34, 16 + i * 3, False, ox, oy, sc,
                     top=ORANGE_L, left=ORANGE, right=ORANGE_D))
    # бытовой городок
    o.append(box(-190, -8, 0, 74, 44, 30, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-190, 44, 0, 74, 44, 30, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # временный проезд
    o.append(plate(-60, 128, 0.6, 260, 56, MUTED, None, 0, ox, oy, sc, opacity=0.18))
    o.append(line(proj(-40, 156, 1.4, ox, oy, sc), proj(190, 156, 1.4, ox, oy, sc),
                  '#ffffff', 3.4, dash='16 14'))
    # календарный план
    o.append('<g transform="translate(1010 396)">')
    o.append('<rect x="-5" y="9" width="290" height="228" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="290" height="228" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="134" height="13" rx="6" fill="%s"/>' % ORANGE)
    bars = [(58, 18, 118), (94, 52, 104), (130, 96, 92), (166, 128, 76)]
    for (y, x0, w) in bars:
        o.append('<rect x="24" y="%d" width="242" height="18" rx="6" fill="%s" opacity="0.10"/>'
                 % (y, MUTED))
        o.append('<rect x="%d" y="%d" width="%d" height="18" rx="6" fill="%s" opacity="0.80"/>'
                 % (24 + x0, y, w, ORANGE))
    o.append(line((24, 200), (266, 200), MUTED, 2, opacity=0.35))
    o.append('<rect x="24" y="208" width="150" height="8" rx="4" fill="%s" opacity="0.4"/>' % MUTED)
    o.append('</g>')
    return ''.join(o)


def cover_parkovka():
    """Благоустройство: здание занимает меньшую часть участка, остальное —
    парковка с рядами машиномест, проезды и озеленение."""
    ox, oy, sc = 660, 336, 1.10
    o = []
    o.append(shadow(680, 686, 404, 54, 0.11))
    o.append(plate(-200, -190, 0, 400, 380, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
    o.append(iso_dash_rect(-200, -190, 0.4, 400, 380, ORANGE, 3.4, '15 11', ox, oy, sc))
    # озеленение по дальнему краю
    o.append(plate(-200, -190, 0.6, 400, 46, '#3f9f6a', None, 0, ox, oy, sc, opacity=0.20))
    # здание — заметно меньше половины участка
    o.append(box(-176, -128, 0, 150, 176, 74, False, ox, oy, sc))
    o.append(box(-176, -128, 74, 150, 176, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-176, -128, 83, 34, 112, 8, True, ox, oy, sc))
    # проезд вокруг здания
    o.append(plate(-6, -140, 0.6, 66, 300, MUTED, None, 0, ox, oy, sc, opacity=0.20))
    o.append(line(proj(27, -132, 1.4, ox, oy, sc), proj(27, 150, 1.4, ox, oy, sc),
                  '#ffffff', 3.4, dash='16 14'))
    # ряды машиномест
    for r, x0 in enumerate((72, 138)):
        for i in range(6):
            y0 = -140 + i * 48
            o.append(plate(x0, y0, 0.9, 54, 38, '#ffffff', STROKE, 1.4, ox, oy, sc))
            if (r + i) % 3 == 0:
                o.append(box(x0 + 8, y0 + 7, 1.2, 38, 24, 15, False, ox, oy, sc,
                             top=ORANGE_L, left=ORANGE, right=ORANGE_D))
    # место для маломобильных — шире и ближе ко входу
    o.append(plate(72, 152, 0.9, 78, 38, ORANGE, None, 0, ox, oy, sc, opacity=0.30))
    o.append(iso_dash_rect(72, 152, 1.2, 78, 38, ORANGE_D, 2.6, '9 7', ox, oy, sc))
    # выноска с расчётом мест
    o.append('<g transform="translate(1016 400)">')
    o.append('<rect x="-5" y="9" width="280" height="212" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="280" height="212" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="126" height="13" rx="6" fill="%s"/>' % ORANGE)
    rows = [(62, 0.55), (100, 0.40), (138, 0.28)]
    for i, (y, op) in enumerate(rows):
        o.append('<rect x="24" y="%d" width="26" height="24" rx="6" fill="%s" opacity="%.2f"/>'
                 % (y, ORANGE, op))
        o.append('<rect x="60" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.45"/>'
                 % (y + 8, [150, 186, 128][i], MUTED))
    o.append(line((24, 174), (256, 174), MUTED, 2, opacity=0.35))
    o.append('<rect x="24" y="184" width="164" height="9" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('</g>')
    return ''.join(o)


def cover_stroykontrol():
    """Строительный контроль и авторский надзор: здание в лесах, рядом два
    журнала — один с галочками приёмки, второй с чертёжной страницей."""
    ox, oy, sc = 560, 356, 1.12
    o = []
    o.append(shadow(590, 668, 340, 50, 0.11))
    o.append(plate(-150, -150, 0, 300, 300, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
    o.append(iso_dash_rect(-150, -150, 0.4, 300, 300, ORANGE, 3.2, '15 11', ox, oy, sc))
    # корпус в работе: два готовых этажа и один строящийся
    o.append(box(-104, -104, 0, 200, 200, 62, False, ox, oy, sc))
    o.append(box(-104, -104, 62, 200, 200, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-104, -104, 70, 200, 200, 54, False, ox, oy, sc))
    o.append(box(-104, -104, 124, 200, 200, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # верхний этаж — только каркас: колонны по углам
    for cx, cy in ((-104, -104), (96, -104), (-104, 96), (96, 96)):
        o.append(box(cx - 5, cy - 5, 132, 12, 12, 46, False, ox, oy, sc))
    o.append(iso_dash_rect(-104, -104, 178, 200, 200, ORANGE, 2.8, '11 9', ox, oy, sc))
    # леса вдоль двух видимых граней
    for i in range(5):
        x = -104 + i * 50
        o.append(line(proj(x, 104, 0, ox, oy, sc), proj(x, 104, 178, ox, oy, sc),
                      MUTED, 2.2, opacity=0.55))
    for lvl in (44, 92, 140):
        o.append(line(proj(-104, 104, lvl, ox, oy, sc), proj(96, 104, lvl, ox, oy, sc),
                      MUTED, 2.2, opacity=0.55))
    # журнал работ: строки с галочками
    o.append('<g transform="translate(956 214)">')
    o.append('<rect x="-5" y="9" width="268" height="212" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="268" height="212" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="118" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i, y in enumerate((66, 104, 142, 180)):
        o.append(circle(36, y, 11, '#ffffff', ORANGE if i < 3 else MUTED, 2.4))
        if i < 3:
            o.append(path('M %.1f %.1f L %.1f %.1f L %.1f %.1f' % (
                31, y, 34.5, y + 4.5, 42, y - 5), 'none', ORANGE, 2.8))
        o.append('<rect x="60" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.45"/>'
                 % (y - 5, [176, 138, 160, 118][i], MUTED))
    o.append('</g>')
    # журнал авторского надзора: страница с чертежом узла
    o.append('<g transform="translate(956 462)">')
    o.append('<rect x="-5" y="9" width="268" height="176" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="268" height="176" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="86" height="13" rx="6" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('<rect x="24" y="58" width="132" height="92" rx="8" fill="none" stroke="%s" stroke-width="2"/>' % LINE)
    o.append(line((24, 104), (156, 104), ORANGE, 2.6, dash='9 7'))
    o.append(line((90, 58), (90, 150), MUTED, 1.8, opacity=0.5, dash='6 6'))
    o.append(circle(90, 104, 15, 'none', ORANGE, 2.6))
    o.append('<rect x="176" y="58" width="68" height="9" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('<rect x="176" y="84" width="52" height="9" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('<rect x="176" y="110" width="62" height="9" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('</g>')
    return ''.join(o)


def cover_teplotehnika():
    """Энергоэффективность: тёплый объём с уходящим через кровлю теплом,
    отдельно вынесенный фрагмент стены со слоями и шкала класса."""
    ox, oy, sc = 470, 330, 1.06
    o = []
    o.append(shadow(500, 616, 300, 46, 0.11))
    o.append(plate(-136, -136, 0, 272, 272, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
    # отапливаемый объём
    o.append(box(-96, -96, 0, 192, 192, 92, False, ox, oy, sc))
    o.append(plate(-96, -96, 92.4, 192, 192, ORANGE, None, 0, ox, oy, sc, opacity=0.16))
    o.append(box(-96, -96, 92, 192, 192, 9, False, ox, oy, sc,
                 top='#f7f4f2', left='#e2e6ef', right='#d0d5e2'))
    # тепло уходит через кровлю
    for i, (x, y) in enumerate(((-72, 18), (0, 0), (72, -18))):
        p1 = proj(x, y, 104, ox, oy, sc)
        o.append(path('M %.1f %.1f l 0 -62' % p1, 'none', ORANGE, 3.6))
        o.append(path('M %.1f %.1f l -10 14 M %.1f %.1f l 10 14'
                      % (p1[0], p1[1] - 62, p1[0], p1[1] - 62), 'none', ORANGE, 3.6))
    # вынесенный фрагмент стены: пирог из четырёх слоёв
    fx, fy, fsc = 736, 534, 1.06
    layers = ((0, 20, '#dfe3ec'), (20, 46, ORANGE_L), (66, 12, '#eef1f7'), (78, 16, '#cfd5e2'))
    for off, th, col in layers:
        o.append(box(off, -70, 0, th, 140, 118, False, fx, fy, fsc,
                     top=col, left=col, right=col, stroke=STROKE, sw=1.1))
    o.append(iso_dash_rect(0, -70, 120, 94, 140, ORANGE, 2.6, '10 8', fx, fy, fsc))
    # выноска от здания к фрагменту
    o.append(line(proj(96, 40, 46, ox, oy, sc), proj(0, -70, 118, fx, fy, fsc),
                  MUTED, 2, dash='8 8', opacity=0.55))
    # шкала класса энергосбережения
    o.append('<g transform="translate(992 148)">')
    o.append('<rect x="-5" y="9" width="292" height="256" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="292" height="256" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="126" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i in range(5):
        y = 62 + i * 38
        w = 88 + i * 36
        col = ORANGE if i == 1 else MUTED
        op = 1.0 if i == 1 else 0.26
        o.append('<rect x="24" y="%d" width="%d" height="24" rx="8" fill="%s" opacity="%.2f"/>'
                 % (y, w, col, op))
    o.append(circle(158, 112, 13, 'none', ORANGE, 3.0))
    o.append('</g>')
    return ''.join(o)


def cover_oblik():
    """Согласование облика: фасад на планшете, развёртка улицы с соседями
    и палитра отделочных материалов."""
    ox, oy, sc = 560, 380, 1.10
    o = []
    o.append(shadow(600, 662, 350, 48, 0.11))
    o.append(plate(-170, -140, 0, 340, 280, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
    # соседняя застройка — развёртка вдоль улицы
    o.append(box(-170, 24, 0, 74, 62, 78, False, ox, oy, sc))
    o.append(box(-84, 24, 0, 64, 62, 58, False, ox, oy, sc))
    # проектируемое здание — оранжевый акцент
    o.append(box(-6, 10, 0, 122, 90, 104, True, ox, oy, sc))
    o.append(box(-6, 10, 104, 122, 90, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # витражи на уличном фасаде
    for i in range(3):
        o.append(box(4 + i * 38, 98, 16, 26, 4, 46, False, ox, oy, sc,
                     top='#ffffff', left='#eef1f7', right='#dfe4ee', sw=0.9))
    # вывеска
    o.append(box(20, 98, 74, 82, 4, 18, False, ox, oy, sc,
                 top=ORANGE_L, left=ORANGE, right=ORANGE_D, sw=0.9))
    o.append(iso_dash_rect(-6, 10, 118, 122, 90, ORANGE, 2.8, '11 9', ox, oy, sc))
    # улица
    o.append(plate(-170, 106, 0.6, 340, 40, MUTED, None, 0, ox, oy, sc, opacity=0.18))
    o.append(line(proj(-170, 126, 1.4, ox, oy, sc), proj(170, 126, 1.4, ox, oy, sc),
                  '#ffffff', 3.2, dash='16 14'))
    # альбом облика: лист с фасадом и палитрой
    o.append('<g transform="translate(950 210)">')
    o.append('<rect x="-5" y="9" width="286" height="222" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="286" height="222" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="132" height="13" rx="6" fill="%s"/>' % ORANGE)
    o.append('<rect x="24" y="58" width="238" height="112" rx="8" fill="none" stroke="%s" stroke-width="2"/>' % LINE)
    for i in range(4):
        o.append('<rect x="%d" y="76" width="34" height="46" rx="5" fill="%s" opacity="0.30"/>'
                 % (38 + i * 56, MUTED))
    o.append(line((24, 138), (262, 138), MUTED, 2, opacity=0.35))
    o.append('<rect x="38" y="146" width="210" height="9" rx="4" fill="%s" opacity="0.40"/>' % MUTED)
    o.append('</g>')
    # палитра материалов
    o.append('<g transform="translate(950 470)">')
    o.append('<rect x="-5" y="9" width="286" height="132" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="286" height="132" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    swatches = ('#e7eaf1', ORANGE, '#cfd5e2', '#b9c0d0')
    for i, col in enumerate(swatches):
        o.append('<rect x="%d" y="24" width="52" height="52" rx="10" fill="%s" stroke="%s" stroke-width="1.6"/>'
                 % (24 + i * 62, col, STROKE))
        o.append('<rect x="%d" y="90" width="40" height="9" rx="4" fill="%s" opacity="0.40"/>'
                 % (30 + i * 62, MUTED))
    o.append('</g>')
    o.append(check_badge(1220, 168, 46))
    return ''.join(o)


def cover_szz():
    """Санитарно-защитная зона: ориентировочный контур выходит за границу
    участка на соседнюю застройку, сокращённый — помещается."""
    ox, oy, sc = 506, 352, 0.92
    o = []
    o.append(shadow(536, 646, 316, 46, 0.11))
    # ориентировочная зона — большой пунктирный контур за пределами участка
    o.append(plate(-300, -290, 0, 600, 580, ORANGE, None, 0, ox, oy, sc, opacity=0.09))
    o.append(iso_dash_rect(-300, -290, 0.2, 600, 580, ORANGE, 3.0, '16 12', ox, oy, sc))
    # сокращённая зона — помещается в участок
    o.append(plate(-168, -160, 0.4, 336, 320, ORANGE, None, 0, ox, oy, sc, opacity=0.16))
    o.append(iso_dash_rect(-168, -160, 0.6, 336, 320, ORANGE_D, 2.8, '9 7', ox, oy, sc))
    # участок
    o.append(plate(-150, -142, 0.8, 300, 284, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # объект — источник воздействия
    o.append(box(-84, -80, 1, 168, 160, 74, False, ox, oy, sc))
    o.append(box(-84, -80, 75, 168, 160, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(24, -46, 83, 22, 22, 54, True, ox, oy, sc))
    # соседняя жилая застройка на краю ориентировочной зоны
    for i, (x, y) in enumerate(((-296, 140), (-236, 226), (-64, 272))):
        o.append(box(x, y, 0, 56, 46, 44 + i * 8, False, ox, oy, sc,
                     top='#ffffff', left='#e7eaf1', right='#d3d8e4'))
    # карточка: было — стало
    o.append('<g transform="translate(968 236)">')
    o.append('<rect x="-5" y="9" width="276" height="234" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="276" height="234" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="122" height="13" rx="6" fill="%s"/>' % ORANGE)
    o.append(circle(84, 132, 54, 'none', ORANGE, 2.6, dash='11 9'))
    o.append(circle(84, 132, 27, ORANGE, None, 0, opacity=0.85))
    o.append(path('M 156 132 l 40 0 M 182 122 l 14 10 l -14 10', 'none', MUTED, 2.8, opacity=0.6))
    o.append('<rect x="206" y="106" width="46" height="52" rx="8" fill="%s" opacity="0.22"/>' % ORANGE)
    o.append('<rect x="24" y="200" width="180" height="9" rx="4" fill="%s" opacity="0.42"/>' % MUTED)
    o.append('</g>')
    return ''.join(o)


def cover_seti():
    """Наружные сети: трасса от точки подключения идёт вдоль дороги,
    пересекает её и заходит на участок; колодцы по трассе."""
    ox, oy, sc = 546, 336, 1.06
    o = []
    o.append(shadow(576, 662, 344, 50, 0.11))
    o.append(plate(-60, -150, 0, 220, 300, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(iso_dash_rect(-60, -150, 0.3, 220, 300, ORANGE, 2.8, '14 11', ox, oy, sc))
    # здание на участке
    o.append(box(-16, -94, 0.8, 148, 168, 78, False, ox, oy, sc))
    o.append(box(-16, -94, 78.8, 148, 168, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # дорога вдоль левой границы участка
    o.append(plate(-160, -190, 0.4, 76, 380, MUTED, None, 0, ox, oy, sc, opacity=0.20))
    o.append(line(proj(-122, -184, 1.2, ox, oy, sc), proj(-122, 186, 1.2, ox, oy, sc),
                  '#ffffff', 3.4, dash='18 15'))
    # трасса: вдоль дороги, поворот, пересечение дороги, ввод в здание
    pts_ = [(-186, 176), (-186, 20), (-16, 20)]
    for a, b in zip(pts_, pts_[1:]):
        o.append(line(proj(a[0], a[1], 2, ox, oy, sc), proj(b[0], b[1], 2, ox, oy, sc),
                      ORANGE, 5.0))
    # прокол под дорогой — выделен пунктиром поверх
    o.append(line(proj(-160, 20, 2.4, ox, oy, sc), proj(-84, 20, 2.4, ox, oy, sc),
                  '#ffffff', 2.4, dash='7 7'))
    # колодцы по трассе
    for x, y in ((-186, 176), (-186, 96), (-186, 20), (-60, 20)):
        c = proj(x, y, 3, ox, oy, sc)
        o.append(circle(c[0], c[1], 9.5, '#ffffff', ORANGE_D, 3.0))
    # точка подключения — крупный узел
    c = proj(-186, 176, 3, ox, oy, sc)
    o.append(circle(c[0], c[1], 19, 'none', ORANGE, 2.4, dash='7 6', opacity=0.8))
    # карточка: смета по трассе
    o.append('<g transform="translate(968 208)">')
    o.append('<rect x="-5" y="9" width="276" height="222" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="276" height="222" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="134" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i, (y, w, op) in enumerate(((66, 74, 0.85), (106, 128, 0.55), (146, 196, 0.30))):
        o.append('<rect x="24" y="%d" width="%d" height="22" rx="7" fill="%s" opacity="%.2f"/>'
                 % (y, w, ORANGE, op))
    o.append(line((24, 190), (252, 190), MUTED, 2, opacity=0.35))
    o.append('<rect x="24" y="198" width="150" height="9" rx="4" fill="%s" opacity="0.42"/>' % MUTED)
    o.append('</g>')
    o.append('<g transform="translate(968 464)">')
    o.append('<rect x="-5" y="9" width="276" height="132" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="276" height="132" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    for i, y in enumerate((34, 74)):
        o.append(circle(46, y + 11, 11, '#ffffff', ORANGE if i == 0 else MUTED, 2.4))
        o.append('<rect x="72" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.42"/>'
                 % (y + 6, [162, 128][i], MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_tz():
    """Техническое задание: лист с пунктами слева, из которых собирается
    объём здания справа."""
    ox, oy, sc = 800, 350, 1.06
    o = []
    o.append(shadow(830, 640, 288, 46, 0.11))
    o.append(plate(-130, -130, 0, 260, 260, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
    o.append(iso_dash_rect(-130, -130, 0.3, 260, 260, ORANGE, 2.8, '14 11', ox, oy, sc))
    o.append(box(-92, -92, 0.6, 184, 184, 66, False, ox, oy, sc))
    o.append(box(-92, -92, 66.6, 184, 184, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-92, -92, 74.6, 184, 184, 52, False, ox, oy, sc))
    o.append(box(-92, -92, 126.6, 184, 184, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # ворота и входная группа — параметры из задания
    o.append(box(-46, 92, 6, 62, 4, 44, True, ox, oy, sc, sw=0.9))
    # размерная линия по фасаду
    o.append(line(proj(-92, 120, 2, ox, oy, sc), proj(92, 120, 2, ox, oy, sc),
                  ORANGE, 2.4, dash='9 7'))
    # лист задания
    o.append('<g transform="translate(150 178)">')
    o.append('<rect x="-6" y="10" width="330" height="404" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="330" height="404" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="28" y="30" width="150" height="15" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((28, 68), (302, 68), MUTED, 2, opacity=0.3))
    rows = ((92, 214), (140, 178), (188, 232), (236, 160), (284, 206), (332, 142))
    for i, (y, w) in enumerate(rows):
        filled = i < 4
        o.append(circle(42, y + 6, 11, '#ffffff', ORANGE if filled else MUTED, 2.4))
        if filled:
            o.append(path('M %.1f %.1f L %.1f %.1f L %.1f %.1f'
                          % (37, y + 6, 40.5, y + 10.5, 48, y + 1), 'none', ORANGE, 2.8))
        o.append('<rect x="68" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="%.2f"/>'
                 % (y + 1, w, MUTED, 0.45 if filled else 0.25))
    o.append('</g>')
    # связь листа и объёма
    o.append(path('M 500 366 C 560 366 580 350 640 350', 'none', ORANGE, 3.0, dash='10 9', opacity=0.75))
    o.append(path('M 626 341 l 16 9 l -16 9', 'none', ORANGE, 3.0, opacity=0.75))
    return ''.join(o)


def cover_pat():
    """Приаэродромная территория: концентрические подзоны, конус ограничения
    высоты над участком и силуэт самолёта."""
    ox, oy, sc = 520, 356, 0.94
    o = []
    o.append(shadow(550, 650, 330, 48, 0.11))
    # три подзоны — вложенные пунктирные контуры
    for i, (half, op, dash) in enumerate(((330, 0.07, '18 13'), (248, 0.10, '13 10'), (168, 0.14, '9 8'))):
        o.append(plate(-half, -half, 0.1 + i * 0.2, half * 2, half * 2, ORANGE,
                       None, 0, ox, oy, sc, opacity=op))
        o.append(iso_dash_rect(-half, -half, 0.2 + i * 0.2, half * 2, half * 2,
                               ORANGE if i else ORANGE_L, 2.6 + i * 0.3, dash, ox, oy, sc))
    # участок и здание
    o.append(plate(-120, -112, 0.9, 240, 224, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(box(-70, -64, 1, 140, 132, 62, False, ox, oy, sc))
    o.append(box(-70, -64, 63, 140, 132, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # предельная отметка над зданием
    o.append(iso_dash_rect(-70, -64, 128, 140, 132, ORANGE, 3.0, '11 9', ox, oy, sc))
    a = proj(-70, 68, 71, ox, oy, sc)
    b = proj(-70, 68, 128, ox, oy, sc)
    o.append(line(a, b, ORANGE, 3.0))
    o.append(path('M %.1f %.1f l -8 11 M %.1f %.1f l 8 11' % (b[0], b[1], b[0], b[1]),
                  'none', ORANGE, 3.0))
    # силуэт самолёта на глиссаде
    o.append('<g transform="translate(1040 150) rotate(12) scale(1.25)">')
    o.append(path('M 0 0 L 58 -6 L 74 0 L 58 6 Z', ORANGE, None, 0))
    o.append(path('M 26 -3 L 10 -34 L 22 -34 L 44 -4 Z', ORANGE_D, None, 0))
    o.append(path('M 26 3 L 10 34 L 22 34 L 44 4 Z', ORANGE, None, 0))
    o.append(path('M 4 -2 L -8 -18 L -1 -18 L 12 -3 Z', ORANGE_D, None, 0))
    o.append('</g>')
    o.append(path('M 946 268 C 1046 300 1128 330 1268 344', 'none', MUTED, 2.4,
                  dash='12 10', opacity=0.45))
    # карточка подзон
    o.append('<g transform="translate(986 376)">')
    o.append('<rect x="-5" y="9" width="286" height="238" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="286" height="238" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="128" height="13" rx="6" fill="%s"/>' % ORANGE)
    for i in range(6):
        y = 62 + i * 29
        hot = i in (2, 5)
        o.append('<rect x="24" y="%d" width="20" height="18" rx="6" fill="%s" opacity="%.2f"/>'
                 % (y, ORANGE, 1.0 if hot else 0.22))
        o.append('<rect x="56" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="%.2f"/>'
                 % (y + 5, [150, 118, 196, 132, 104, 176][i], MUTED, 0.45 if hot else 0.28))
    o.append('</g>')
    return ''.join(o)


def cover_kategoriya():
    """Категория земель: два уровня фильтров — верхний (категория) меняется
    тяжело, нижний (ВРИ) проще; поле с межой и участок под застройку."""
    ox, oy, sc = 546, 340, 1.00
    o = []
    o.append(shadow(576, 652, 340, 48, 0.11))
    # сельхозполе — борозды
    o.append(plate(-300, -150, 0, 300, 300, '#3f9f6a', None, 0, ox, oy, sc, opacity=0.16))
    for i in range(9):
        x = -292 + i * 33
        o.append(line(proj(x, -146, 0.6, ox, oy, sc), proj(x, 146, 0.6, ox, oy, sc),
                      '#3f9f6a', 2.4, opacity=0.35))
    # участок под застройку
    o.append(plate(6, -150, 0.4, 292, 300, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(box(54, -96, 0.8, 190, 186, 72, False, ox, oy, sc))
    o.append(box(54, -96, 72.8, 190, 186, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(94, 90, 8, 60, 4, 34, True, ox, oy, sc, sw=0.9))
    # межа — граница категорий, поверх сцены, чтобы читалась
    o.append(line(proj(0, -168, 1.4, ox, oy, sc), proj(0, 168, 1.4, ox, oy, sc),
                  ORANGE, 5.0, dash='18 13'))
    # два уровня фильтров карточкой
    o.append('<g transform="translate(986 226)">')
    o.append('<rect x="-5" y="9" width="286" height="150" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="286" height="150" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="134" height="13" rx="6" fill="%s"/>' % ORANGE)
    o.append('<rect x="24" y="58" width="238" height="26" rx="9" fill="%s" opacity="0.85"/>' % ORANGE)
    o.append('<rect x="24" y="100" width="164" height="9" rx="4" fill="%s" opacity="0.42"/>' % MUTED)
    o.append('<rect x="24" y="122" width="118" height="9" rx="4" fill="%s" opacity="0.30"/>' % MUTED)
    o.append('</g>')
    o.append('<g transform="translate(986 414)">')
    o.append('<rect x="-5" y="9" width="286" height="150" rx="12" fill="#38405c" opacity="0.09"/>')
    o.append('<rect x="0" y="0" width="286" height="150" rx="12" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="24" width="102" height="13" rx="6" fill="%s" opacity="0.45"/>' % MUTED)
    o.append('<rect x="24" y="58" width="238" height="26" rx="9" fill="%s" opacity="0.24"/>' % ORANGE)
    o.append('<rect x="24" y="100" width="188" height="9" rx="4" fill="%s" opacity="0.38"/>' % MUTED)
    o.append('<rect x="24" y="122" width="136" height="9" rx="4" fill="%s" opacity="0.26"/>' % MUTED)
    o.append('</g>')
    o.append(line((1129, 376), (1129, 414), MUTED, 2.4, dash='7 7', opacity=0.5))
    return ''.join(o)


def cover_arenda():
    """Аренда: здание на участке, договор с выделенными пунктами и шкала
    срока, где стройка упирается в конец аренды."""
    ox, oy, sc = 838, 336, 1.02
    o = []
    o.append(shadow(866, 636, 296, 46, 0.11))
    o.append(plate(-136, -132, 0, 272, 266, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(iso_dash_rect(-136, -132, 0.3, 272, 266, ORANGE, 3.0, '15 11', ox, oy, sc))
    o.append(box(-84, -84, 0.7, 172, 172, 74, False, ox, oy, sc))
    o.append(box(-84, -84, 74.7, 172, 172, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-46, 84, 6, 62, 4, 40, True, ox, oy, sc, sw=0.9))
    # договор
    o.append('<g transform="translate(148 150)">')
    o.append('<rect x="-6" y="10" width="324" height="396" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="324" height="396" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="28" y="30" width="162" height="15" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((28, 68), (296, 68), MUTED, 2, opacity=0.3))
    rows = ((90, 236, True), (124, 188, False), (158, 252, True), (192, 164, False),
            (226, 214, False), (260, 142, True), (294, 198, False))
    for y, w, hot in rows:
        if hot:
            o.append('<rect x="20" y="%d" width="%d" height="20" rx="6" fill="%s" opacity="0.16"/>'
                     % (y - 5, w + 22, ORANGE))
            o.append('<rect x="20" y="%d" width="4" height="20" rx="2" fill="%s"/>' % (y - 5, ORANGE))
        o.append('<rect x="36" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="%.2f"/>'
                 % (y, w, ORANGE if hot else MUTED, 0.55 if hot else 0.30))
    # шкала срока внизу договора
    o.append(line((36, 344), (288, 344), MUTED, 3, opacity=0.28))
    o.append(line((36, 344), (212, 344), ORANGE, 5))
    o.append(circle(36, 344, 8, '#ffffff', ORANGE, 3))
    o.append(circle(288, 344, 8, '#ffffff', MUTED, 3))
    o.append(path('M 212 330 l 0 28', 'none', ORANGE_D, 3.4))
    o.append('</g>')
    o.append(path('M 500 348 C 556 348 578 336 634 336', 'none', ORANGE, 3.0, dash='10 9', opacity=0.75))
    o.append(path('M 620 327 l 16 9 l -16 9', 'none', ORANGE, 3.0, opacity=0.75))
    return ''.join(o)


def cover_snos():
    """Снос: на площадке остаётся пятно от старой постройки — сама она
    показана пунктиром, рядом уведомление с отметкой о приёме."""
    ox, oy, sc = 812, 352, 1.02
    o = []
    o.append(shadow(846, 646, 288, 46, 0.11))
    o.append(plate(-142, -138, 0, 284, 276, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # новое пятно застройки — то, ради чего сносят
    o.append(iso_dash_rect(-108, -104, 0.3, 216, 208, ORANGE, 3.0, '15 11', ox, oy, sc))
    # старое здание: нижний ряд ещё стоит, верх разобран и показан пунктиром
    o.append(box(-74, -70, 0.7, 150, 142, 30, False, ox, oy, sc,
                 top='#e9ecf3', left='#dfe3ec', right='#cdd3e1'))
    for h in (30, 62):
        P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
        q = [P(-74, -70, h), P(76, -70, h), P(76, 72, h), P(-74, 72, h)]
        o.append(poly(q, 'none', MUTED, 1.8, opacity=0.4,
                      extra='stroke-dasharray="11 9"'))
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    for a, b in ((-74, -70), (76, -70), (76, 72), (-74, 72)):
        o.append(line(P(a, b, 30), P(a, b, 62), MUTED, 1.8, dash='11 9', opacity=0.4))
    # обломки на площадке
    for x, y, w, d, h in ((-118, 86, 30, 22, 9), (-84, 96, 22, 18, 7),
                          (92, 60, 26, 20, 8), (96, -96, 20, 16, 6)):
        o.append(box(x, y, 0.7, w, d, h, True, ox, oy, sc, sw=0.9))
    # уведомление с отметкой
    o.append('<g transform="translate(150 176)">')
    o.append('<rect x="-6" y="10" width="312" height="368" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="312" height="368" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="28" y="30" width="176" height="15" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((28, 68), (284, 68), MUTED, 2, opacity=0.3))
    for i, w in enumerate((228, 186, 244, 160, 206)):
        o.append('<rect x="28" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.30"/>'
                 % (92 + i * 30, w, MUTED))
    o.append('<rect x="28" y="248" width="120" height="10" rx="5" fill="%s" opacity="0.55"/>' % ORANGE)
    o.append('</g>')
    o.append(check_badge(392, 476, 50))
    o.append(path('M 486 404 C 548 404 568 372 626 366', 'none', ORANGE, 3.0,
                  dash='10 9', opacity=0.75))
    o.append(path('M 612 357 l 16 9 l -16 9', 'none', ORANGE, 3.0, opacity=0.75))
    return ''.join(o)


def cover_spozu():
    """СПОЗУ: участок с пятном застройки, отступами до границ и таблицей
    показателей — здание помещается внутрь разрешённых рамок."""
    ox, oy, sc = 820, 344, 1.02
    o = []
    o.append(shadow(852, 648, 300, 46, 0.11))
    # участок
    o.append(plate(-160, -152, 0, 320, 304, '#f2f3f7', STROKE, 1.8, ox, oy, sc))
    # место допустимого размещения
    o.append(iso_dash_rect(-108, -100, 0.3, 216, 200, ORANGE, 3.0, '15 11', ox, oy, sc))
    # здание внутри пятна
    o.append(box(-86, -78, 0.7, 128, 106, 52, False, ox, oy, sc))
    o.append(box(-86, -78, 52.7, 128, 106, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # парковка: ряды мест вдоль нижней границы
    for i in range(5):
        o.append(plate(-96 + i * 34, 76, 0.5, 26, 46, '#e8ebf2', STROKE, 0.9, ox, oy, sc))
    # проезд
    o.append(plate(72, -100, 0.4, 44, 200, '#e4e8f0', STROKE, 0.9, ox, oy, sc))
    # размерные линии отступов
    P = lambda a, b, z=0.8: proj(a, b, z, ox, oy, sc)
    o.append(line(P(-160, 120), P(-108, 120), ORANGE, 2.4))
    o.append(line(P(-160, 114), P(-160, 126), ORANGE, 2.4))
    o.append(line(P(-108, 114), P(-108, 126), ORANGE, 2.4))
    o.append(line(P(126, -100), P(126, 152), ORANGE, 2.4))
    o.append(line(P(120, -100), P(132, -100), ORANGE, 2.4))
    o.append(line(P(120, 152), P(132, 152), ORANGE, 2.4))
    # таблица показателей
    o.append('<g transform="translate(142 200)">')
    o.append('<rect x="-6" y="10" width="300" height="316" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="300" height="316" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="28" width="150" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((26, 62), (274, 62), MUTED, 2, opacity=0.3))
    for i, (wl, wr, hot) in enumerate(((124, 62, False), (150, 48, True),
                                       (110, 70, False), (138, 54, True),
                                       (118, 60, False), (146, 44, False))):
        y = 86 + i * 36
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.30"/>' % (y, wl, MUTED))
        o.append('<rect x="%d" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="%.2f"/>'
                 % (274 - wr, y, wr, ORANGE if hot else MUTED, 0.55 if hot else 0.34))
        o.append(line((26, y + 24), (274, y + 24), LINE, 1.4))
    o.append('</g>')
    return ''.join(o)


def cover_etapy():
    """Этапы: первая очередь достроена и работает, вторая ещё контур,
    внизу шкала с отметкой ввода первой части."""
    ox, oy, sc = 828, 330, 1.0
    o = []
    o.append(shadow(860, 640, 306, 46, 0.11))
    o.append(plate(-178, -140, 0, 356, 286, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # первый этап — готовый корпус
    o.append(box(-152, -104, 0.7, 150, 210, 78, False, ox, oy, sc))
    o.append(box(-152, -104, 78.7, 150, 210, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-112, 106, 6, 40, 4, 30, True, ox, oy, sc, sw=0.9))
    # граница между этапами
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    o.append(line(P(10, -104, 0.9), P(10, 106, 0.9), ORANGE, 3.0, dash='13 9'))
    # второй этап — контур
    o.append(iso_dash_rect(26, -104, 0.4, 136, 210, MUTED, 2.4, '12 10', ox, oy, sc))
    for a, b in ((26, -104), (162, -104), (162, 106), (26, 106)):
        o.append(line(P(a, b, 0.4), P(a, b, 74), MUTED, 1.8, dash='11 9', opacity=0.45))
    q = [P(26, -104, 74), P(162, -104, 74), P(162, 106, 74), P(26, 106, 74)]
    o.append(poly(q, 'none', MUTED, 1.8, opacity=0.45, extra='stroke-dasharray="11 9"'))
    # башенный кран над второй очередью
    o.append(line((1034, 150), (1034, 356), MUTED, 3.4, opacity=0.55))
    o.append(line((944, 156), (1104, 156), MUTED, 3.4, opacity=0.55))
    o.append(line((968, 156), (968, 206), MUTED, 2.2, dash='7 7', opacity=0.5))
    o.append('<rect x="958" y="206" width="22" height="18" rx="4" fill="%s" opacity="0.45"/>' % MUTED)
    # печать на первой очереди — введена
    o.append(check_badge(438, 300, 48))
    # шкала этапов
    o.append('<g transform="translate(150 508)">')
    o.append('<rect x="-6" y="10" width="330" height="128" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="330" height="128" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append(line((34, 52), (296, 52), MUTED, 3, opacity=0.26))
    o.append(line((34, 52), (170, 52), ORANGE, 5))
    o.append(circle(34, 52, 8, '#ffffff', ORANGE, 3))
    o.append(circle(170, 52, 8, '#ffffff', ORANGE, 3))
    o.append(circle(296, 52, 8, '#ffffff', MUTED, 3))
    o.append('<rect x="26" y="84" width="112" height="10" rx="5" fill="%s" opacity="0.55"/>' % ORANGE)
    o.append('<rect x="186" y="84" width="96" height="10" rx="5" fill="%s" opacity="0.28"/>' % MUTED)
    o.append('</g>')
    return ''.join(o)


def cover_otklonenie():
    """Отклонение от параметров: здание выходит за разрешённое пятно —
    превышение показано оранжевым, рядом протокол обсуждений."""
    ox, oy, sc = 830, 348, 1.02
    o = []
    o.append(shadow(858, 646, 292, 46, 0.11))
    o.append(plate(-158, -150, 0, 330, 300, '#f2f3f7', STROKE, 1.7, ox, oy, sc))
    # разрешённое место размещения
    o.append(iso_dash_rect(-104, -100, 0.3, 190, 186, MUTED, 2.6, '13 10', ox, oy, sc))
    # здание крупнее пятна — выходит за границу
    o.append(box(-104, -100, 0.7, 226, 186, 76, False, ox, oy, sc))
    o.append(box(-104, -100, 76.7, 226, 186, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # вышедшая часть — оранжевым
    o.append(box(86, -100, 0.9, 36, 186, 76, True, ox, oy, sc, sw=1.0))
    # размерная скоба на превышение
    P = lambda a, b, z=0.9: proj(a, b, z, ox, oy, sc)
    o.append(line(P(86, 124), P(122, 124), ORANGE, 2.8))
    o.append(line(P(86, 118), P(86, 130), ORANGE, 2.8))
    o.append(line(P(122, 118), P(122, 130), ORANGE, 2.8))
    # протокол обсуждений: подписи и голоса
    o.append('<g transform="translate(140 168)">')
    o.append('<rect x="-6" y="10" width="318" height="382" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="318" height="382" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="28" y="30" width="168" height="15" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((28, 68), (290, 68), MUTED, 2, opacity=0.3))
    for i in range(5):
        y = 96 + i * 44
        o.append(circle(44, y + 5, 11, '#ffffff', ORANGE if i in (0, 2) else MUTED,
                        2.4, opacity=1 if i in (0, 2) else 0.45))
        o.append('<rect x="70" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="%.2f"/>'
                 % (y, (196, 152, 214, 140, 178)[i],
                    ORANGE if i in (0, 2) else MUTED, 0.5 if i in (0, 2) else 0.28))
    o.append('</g>')
    o.append(path('M 486 400 C 546 400 566 374 622 368', 'none', ORANGE, 3.0,
                  dash='10 9', opacity=0.75))
    o.append(path('M 608 359 l 16 9 l -16 9', 'none', ORANGE, 3.0, opacity=0.75))
    return ''.join(o)


def cover_naznachenie():
    """Смена назначения: то же здание, но набор требований к нему другой —
    слева старый перечень погашен, справа новый подсвечен."""
    ox, oy, sc = 860, 330, 1.0
    o = []
    o.append(shadow(888, 626, 268, 44, 0.11))
    o.append(plate(-128, -124, 0, 256, 248, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(box(-92, -88, 0.7, 184, 176, 82, False, ox, oy, sc))
    o.append(box(-92, -88, 82.7, 184, 176, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # новая входная группа и эвакуационный выход — то, что появляется с назначением
    o.append(box(-52, 88, 6, 54, 4, 40, True, ox, oy, sc, sw=0.9))
    o.append(box(30, 88, 6, 28, 4, 34, True, ox, oy, sc, sw=0.9))
    # два перечня требований
    o.append('<g transform="translate(120 214)">')
    o.append('<rect x="-6" y="10" width="248" height="268" rx="14" fill="#38405c" opacity="0.08"/>')
    o.append('<rect x="0" y="0" width="248" height="268" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="26" width="104" height="13" rx="6" fill="%s" opacity="0.38"/>' % MUTED)
    o.append(line((24, 58), (224, 58), MUTED, 1.8, opacity=0.22))
    for i, w in enumerate((150, 118, 166, 132, 104)):
        y = 82 + i * 34
        o.append('<rect x="24" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.22"/>' % (y, w, MUTED))
        o.append(line((20, y + 4), (28 + w, y + 4), MUTED, 1.6, opacity=0.34))
    o.append('</g>')
    o.append('<g transform="translate(408 196)">')
    o.append('<rect x="-6" y="10" width="252" height="300" rx="14" fill="#38405c" opacity="0.11"/>')
    o.append('<rect x="0" y="0" width="252" height="300" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="26" width="128" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((24, 60), (228, 60), MUTED, 2, opacity=0.3))
    for i, w in enumerate((164, 132, 180, 146, 118, 158)):
        y = 86 + i * 34
        o.append('<rect x="24" y="%d" width="4" height="10" rx="2" fill="%s"/>' % (y, ORANGE))
        o.append('<rect x="38" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.42"/>' % (y, w, ORANGE))
    o.append('</g>')
    o.append(path('M 374 342 l 28 0', 'none', ORANGE, 3.2))
    o.append(path('M 392 333 l 12 9 l -12 9', 'none', ORANGE, 3.2))
    return ''.join(o)


def cover_konservaciya():
    """Консервация: недостроенный каркас под временным укрытием,
    рядом шкала, на которой срок разрешения продолжает идти."""
    ox, oy, sc = 828, 344, 1.02
    o = []
    o.append(shadow(856, 648, 286, 46, 0.11))
    o.append(plate(-146, -140, 0, 292, 280, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # недостроенный объём: нижний этаж есть, верх — контур
    o.append(box(-88, -84, 0.7, 176, 168, 40, False, ox, oy, sc))
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    for a, b in ((-88, -84), (88, -84), (88, 84), (-88, 84)):
        o.append(line(P(a, b, 40), P(a, b, 88), MUTED, 1.8, dash='11 9', opacity=0.42))
    q = [P(-88, -84, 88), P(88, -84, 88), P(88, 84, 88), P(-88, 84, 88)]
    o.append(poly(q, 'none', MUTED, 1.8, opacity=0.42, extra='stroke-dasharray="11 9"'))
    # временное укрытие поверх
    top = [P(-94, -90, 44), P(94, -90, 44), P(94, 90, 44), P(-94, 90, 44)]
    o.append(poly(top, ORANGE, ORANGE_D, 2.0, opacity=0.2))
    o.append(poly(top, 'none', ORANGE, 2.6))
    # ограждение по периметру площадки
    for i in range(7):
        t = -146 + i * 48
        o.append(line(P(t, -140, 0.8), P(t, -140, 20), MUTED, 2.0, opacity=0.38))
    o.append(line(P(-146, -140, 20), P(146, -140, 20), MUTED, 2.0, opacity=0.38))
    for i in range(7):
        t = -140 + i * 47
        o.append(line(P(-146, t, 0.8), P(-146, t, 20), MUTED, 2.0, opacity=0.38))
    o.append(line(P(-146, -140, 20), P(-146, 140, 20), MUTED, 2.0, opacity=0.38))
    # шкала: срок разрешения идёт, работы стоят
    o.append('<g transform="translate(136 452)">')
    o.append('<rect x="-6" y="10" width="336" height="150" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="336" height="150" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="28" y="26" width="132" height="13" rx="6" fill="%s"/>' % ORANGE)
    o.append(line((32, 74), (304, 74), ORANGE, 5, opacity=0.85))
    o.append(circle(32, 74, 8, '#ffffff', ORANGE, 3))
    o.append(circle(304, 74, 8, '#ffffff', ORANGE, 3))
    o.append(line((140, 62), (140, 86), MUTED, 2.6, dash='5 5', opacity=0.6))
    o.append(line((32, 110), (140, 110), MUTED, 5, opacity=0.34))
    o.append(line((140, 110), (304, 110), MUTED, 2.4, dash='9 8', opacity=0.34))
    o.append('</g>')
    return ''.join(o)


def cover_razdel():
    """Раздел на помещения: единый объём разрезан на блоки, у каждого
    свой вход, граница между ними — оранжевая линия."""
    ox, oy, sc = 840, 336, 1.02
    o = []
    o.append(shadow(866, 640, 292, 46, 0.11))
    o.append(plate(-150, -142, 0, 300, 284, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # три блока в одном объёме
    xs = ((-118, 76), (-34, 76), (50, 76))
    for i, (x, w) in enumerate(xs):
        top = ('#ffffff', '#f4f6fb', '#eef1f8')[i]
        o.append(box(x, -96, 0.7, w, 192, 70, False, ox, oy, sc,
                     top=top, left='#e2e6ef', right='#d0d5e2'))
        # своя входная группа у каждого блока
        o.append(box(x + 22, 96, 6, 32, 4, 30, True, ox, oy, sc, sw=0.9))
    # границы между блоками — оранжевым
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    for gx in (-38, 46):
        o.append(line(P(gx, -96, 0.9), P(gx, 96, 0.9), ORANGE, 3.0, dash='12 8'))
        o.append(line(P(gx, -96, 0.9), P(gx, -96, 70), ORANGE, 2.4, dash='10 8', opacity=0.75))
    # карточка: три записи в реестре
    o.append('<g transform="translate(140 196)">')
    o.append('<rect x="-6" y="10" width="296" height="300" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="296" height="300" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="28" width="142" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((26, 62), (270, 62), MUTED, 2, opacity=0.3))
    for i in range(3):
        y = 86 + i * 70
        o.append('<rect x="26" y="%d" width="40" height="40" rx="10" fill="%s" opacity="0.12"/>' % (y, ORANGE))
        o.append('<rect x="38" y="%d" width="16" height="16" rx="4" fill="%s"/>' % (y + 12, ORANGE))
        o.append('<rect x="80" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.45"/>'
                 % (y + 6, (158, 132, 146)[i], MUTED))
        o.append('<rect x="80" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.26"/>'
                 % (y + 24, (104, 120, 92)[i], MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_adres():
    """Адрес: здание с адресной табличкой и булавкой на карте —
    объект получает точку в реестре."""
    ox, oy, sc = 848, 346, 1.0
    o = []
    o.append(shadow(874, 642, 268, 44, 0.11))
    o.append(plate(-130, -124, 0, 260, 248, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(box(-88, -84, 0.7, 176, 168, 76, False, ox, oy, sc))
    o.append(box(-88, -84, 76.7, 176, 168, 9, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(-48, 84, 6, 46, 4, 34, True, ox, oy, sc, sw=0.9))
    # булавка над зданием
    o.append(path('M 880 150 C 916 150 936 174 936 200 C 936 236 880 292 880 292'
                  ' C 880 292 824 236 824 200 C 824 174 844 150 880 150 Z',
                  ORANGE, ORANGE_D, 2.4))
    o.append(circle(880, 200, 20, '#ffffff'))
    o.append(line((880, 300), (880, 332), MUTED, 2.4, dash='6 7', opacity=0.6))
    # табличка с адресом на фасаде
    o.append('<g transform="translate(138 224)">')
    o.append('<rect x="-6" y="10" width="300" height="196" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="300" height="196" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="118" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append('<rect x="26" y="60" width="210" height="24" rx="8" fill="%s" opacity="0.85"/>' % ORANGE)
    o.append('<rect x="26" y="104" width="164" height="10" rx="5" fill="%s" opacity="0.34"/>' % MUTED)
    o.append('<rect x="26" y="128" width="196" height="10" rx="5" fill="%s" opacity="0.26"/>' % MUTED)
    o.append(line((26, 160), (274, 160), MUTED, 1.6, opacity=0.2))
    o.append('</g>')
    o.append(check_badge(392, 452, 44))
    return ''.join(o)


def cover_tipovoy():
    """Типовой или свой: один чертёж здания, но участки под ним разные —
    у второго ограничения, из-за которых привязка своя."""
    o = []
    # общий чертёж слева
    o.append('<g transform="translate(112 236)">')
    o.append('<rect x="-6" y="10" width="268" height="186" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="268" height="186" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="24" y="26" width="132" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((24, 60), (244, 60), MUTED, 2, opacity=0.28))
    o.append('<rect x="24" y="80" width="136" height="72" rx="8" fill="%s" opacity="0.10"/>' % ORANGE)
    o.append('<rect x="24" y="80" width="136" height="72" rx="8" fill="none" stroke="%s" stroke-width="2"/>' % ORANGE)
    for i, w in enumerate((60, 48)):
        o.append('<rect x="180" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.3"/>'
                 % (88 + i * 22, w, MUTED))
    o.append('</g>')

    # два участка: у первого чистое пятно, у второго — ограничения
    for i, (ox, oy) in enumerate(((694, 250), (694, 486))):
        sc = 0.72
        o.append(shadow(ox + 24, oy + 128, 176, 26, 0.09))
        o.append(plate(-150, -120, 0, 300, 240, '#f2f3f7', STROKE, 1.5, ox, oy, sc))
        o.append(box(-76, -70, 0.7, 152, 140, 56, False, ox, oy, sc))
        o.append(box(-76, -70, 56.7, 152, 140, 7, False, ox, oy, sc,
                     top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
        if i:
            # охранная полоса и срезанный угол — привязка получается другой
            o.append(iso_dash_rect(-150, 74, 0.4, 300, 46, ORANGE, 2.4, '11 8', ox, oy, sc))
            P = lambda a, b, z=0.5: proj(a, b, z, ox, oy, sc)
            o.append(poly([P(86, -120), P(150, -120), P(150, -52)], 'none', ORANGE, 2.4,
                          extra='stroke-dasharray="10 7"'))
        else:
            o.append(iso_dash_rect(-96, -90, 0.4, 192, 180, MUTED, 2.0, '10 8', ox, oy, sc))

    # связи от чертежа к обоим участкам
    o.append(path('M 386 302 C 452 302 478 284 536 276', 'none', ORANGE, 2.8, dash='10 8', opacity=0.8))
    o.append(path('M 522 267 l 16 9 l -16 9', 'none', ORANGE, 2.8, opacity=0.8))
    o.append(path('M 386 374 C 452 374 478 470 536 500', 'none', ORANGE, 2.8, dash='10 8', opacity=0.8))
    o.append(path('M 520 489 l 18 12 l -18 6', 'none', ORANGE, 2.8, opacity=0.8))
    return ''.join(o)


def cover_mgn():
    """Доступность: пандус ведёт ко входу в здание, рядом парковочное
    место со знаком и карточка с эмблемой доступности."""
    ox, oy, sc = 902, 330, 1.0
    o = []
    o.append(shadow(900, 648, 300, 46, 0.11))
    o.append(plate(-150, -140, 0, 300, 280, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # здание
    o.append(box(-96, -104, 0.7, 150, 150, 86, False, ox, oy, sc))
    o.append(box(-96, -104, 86.7, 150, 150, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # входная площадка на отметке пола
    o.append(plate(-96, 46, 24, 56, 34, '#e7eaf1', STROKE, 1.3, ox, oy, sc))
    # пандус: наклонная лента от земли к площадке
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    ramp = [P(-40, 46, 24), P(-40, 80, 24), P(76, 80, 0.6), P(76, 46, 0.6)]
    o.append(poly(ramp, ORANGE, ORANGE_D, 1.6, 0.9))
    # поручни
    o.append(line(P(-40, 46, 38), P(76, 46, 14), '#ffffff', 3.2, opacity=0.95))
    o.append(line(P(-40, 80, 38), P(76, 80, 14), '#ffffff', 3.2, opacity=0.95))
    for t in (0.0, 0.34, 0.68, 1.0):
        x = -40 + (76 + 40) * t
        z = 24 - 23.4 * t
        o.append(line(P(x, 46, z), P(x, 46, z + 14), '#ffffff', 2.4, opacity=0.8))
    # входной проём в фасаде, к которому ведёт пандус
    door = [P(-40, 46, 24), P(-6, 46, 24), P(-6, 46, 56), P(-40, 46, 56)]
    o.append(poly(door, '#ffffff', ORANGE, 2.6))
    # парковочные места, ближнее — для МГН
    o.append(plate(72, -60, 0.5, 64, 56, '#eceef4', STROKE, 1.3, ox, oy, sc))
    o.append(plate(72, 2, 0.5, 64, 56, '#eceef4', STROKE, 1.3, ox, oy, sc))
    o.append(iso_dash_rect(72, 2, 1.0, 64, 56, ORANGE, 3, '10 8', ox, oy, sc))
    m = proj(104, 30, 2, ox, oy, sc)
    o.append(circle(m[0], m[1] - 20, 17, '#ffffff', ORANGE, 3.4))
    o.append(circle(m[0], m[1] - 26, 4.6, ORANGE))
    o.append(path('M %.1f %.1f L %.1f %.1f L %.1f %.1f' % (m[0] - 6, m[1] - 20, m[0] - 6, m[1] - 12,
                                                          m[0] + 5, m[1] - 12), 'none', ORANGE, 3))
    # карточка с эмблемой доступности
    o.append('<g transform="translate(120 228)">')
    o.append('<rect x="-6" y="10" width="300" height="212" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="300" height="212" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append(circle(62, 70, 40, 'none', ORANGE, 4))
    o.append(circle(62, 48, 9, ORANGE))
    o.append(path('M 50 62 L 50 84 L 74 84', 'none', ORANGE, 5))
    o.append(circle(66, 90, 15, 'none', ORANGE, 4.5))
    o.append('<rect x="124" y="42" width="140" height="15" rx="7" fill="%s" opacity="0.8"/>' % ORANGE)
    o.append('<rect x="124" y="72" width="116" height="10" rx="5" fill="%s" opacity="0.32"/>' % MUTED)
    o.append('<rect x="124" y="94" width="138" height="10" rx="5" fill="%s" opacity="0.24"/>' % MUTED)
    o.append(line((28, 136), (272, 136), MUTED, 1.6, opacity=0.2))
    for i in range(3):
        o.append(path('M %d %d l 7 8 l 14 -16' % (30, 158 + i * 22), 'none', ORANGE, 3.4))
        o.append('<rect x="62" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.3"/>'
                 % (156 + i * 22, 182 - i * 26, MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_lift():
    """Лифт: разрез здания с шахтой на всю высоту, кабиной, приямком
    внизу и надшахтным объёмом над кровлей."""
    ox, oy, sc = 898, 300, 1.0
    o = []
    o.append(shadow(900, 660, 280, 44, 0.11))
    o.append(plate(-140, -130, 0, 280, 260, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # два этажа
    o.append(box(-92, -96, 0.7, 150, 150, 70, False, ox, oy, sc))
    o.append(box(-92, -96, 70.7, 150, 150, 70, False, ox, oy, sc))
    o.append(box(-92, -96, 140.7, 150, 150, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # шахта: отдельный объём на всю высоту здания, с выходом над кровлей
    o.append(box(58, -40, 0.9, 46, 46, 156, True, ox, oy, sc, sw=1.2))
    o.append(box(54, -44, 156.9, 54, 54, 20, False, ox, oy, sc,
                 top='#ffffff', left='#e7eaf1', right='#d3d8e4'))
    # приямок — пунктирный объём ниже отметки пола
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    o.append(iso_dash_rect(58, -40, 0.4, 46, 46, ORANGE, 2.4, '8 7', ox, oy, sc))
    for x in (58, 104):
        o.append(line(P(x, 6, 0), P(x, 6, -26), ORANGE, 2.2, dash='6 6', opacity=0.8))
    o.append(line(P(58, 6, -26), P(104, 6, -26), ORANGE, 2.2, dash='6 6', opacity=0.8))
    o.append(line(P(104, -40, 0), P(104, -40, -26), ORANGE, 2.2, dash='6 6', opacity=0.8))
    o.append(line(P(104, -40, -26), P(104, 6, -26), ORANGE, 2.2, dash='6 6', opacity=0.8))
    # стрелка движения кабины
    o.append(line((1104, 250), (1104, 470), ORANGE, 3, dash='12 9', opacity=0.85))
    o.append(path('M 1092 268 l 12 -18 l 12 18', 'none', ORANGE, 3.4))
    o.append(path('M 1092 452 l 12 18 l 12 -18', 'none', ORANGE, 3.4))
    # карточка: кабина и этажи
    o.append('<g transform="translate(104 222)">')
    o.append('<rect x="-6" y="10" width="304" height="224" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="304" height="224" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="104" height="172" rx="10" fill="none" stroke="%s" stroke-width="2.6"/>' % MUTED)
    o.append('<rect x="40" y="62" width="76" height="98" rx="7" fill="%s" opacity="0.16"/>' % ORANGE)
    o.append('<rect x="40" y="62" width="76" height="98" rx="7" fill="none" stroke="%s" stroke-width="2.8"/>' % ORANGE)
    o.append(line((78, 62), (78, 160), ORANGE, 2.2, dash='6 6', opacity=0.75))
    o.append(line((26, 176), (130, 176), ORANGE, 2.4, dash='7 6', opacity=0.8))
    for i in range(4):
        y = 44 + i * 42
        act = (i == 1)
        o.append('<rect x="158" y="%d" width="%d" height="12" rx="6" fill="%s" opacity="%.2f"/>'
                 % (y, 124 - i * 16, ORANGE if act else MUTED, 0.85 if act else 0.28))
        o.append(line((146, y + 6), (152, y + 6), MUTED, 2.4, opacity=0.5))
    o.append('</g>')
    return ''.join(o)


def cover_moshchnost():
    """Мощность: действующее здание, подстанция рядом и шкала, где
    выделенная мощность уже закончилась, а нужно больше."""
    ox, oy, sc = 918, 352, 1.0
    o = []
    o.append(shadow(910, 648, 288, 44, 0.11))
    o.append(plate(-148, -132, 0, 296, 268, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # действующее здание
    o.append(box(-104, -92, 0.7, 150, 142, 78, False, ox, oy, sc))
    o.append(box(-104, -92, 78.7, 150, 142, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # трансформаторная подстанция
    o.append(box(70, 10, 0.7, 54, 48, 40, True, ox, oy, sc, sw=1.1))
    o.append(box(70, 10, 40.7, 54, 48, 5, False, ox, oy, sc,
                 top='#ffffff', left='#e7eaf1', right='#d3d8e4'))
    # кабельная линия от подстанции к зданию
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    o.append(line(P(70, 34, 10), P(46, 34, 10), ORANGE, 3, dash='10 7', opacity=0.9))
    o.append(path('M %.1f %.1f l 16 -8 l 0 16 Z' % (P(46, 34, 10)[0] - 2, P(46, 34, 10)[1]),
                  ORANGE, None))
    # опора ЛЭП
    o.append(line(P(128, -70, 0), P(128, -70, 96), MUTED, 3))
    o.append(line(P(112, -70, 84), P(144, -70, 84), MUTED, 2.6))
    o.append(line(P(116, -70, 96), P(140, -70, 96), MUTED, 2.6))
    # знак молнии над подстанцией
    o.append(path('M 1116 236 l -26 44 l 18 0 l -10 36 l 30 -48 l -19 0 Z', ORANGE, ORANGE_D, 2))
    # карточка: шкала мощности
    o.append('<g transform="translate(112 232)">')
    o.append('<rect x="-6" y="10" width="298" height="206" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="298" height="206" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="28" width="118" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    # имеющаяся мощность
    o.append('<rect x="26" y="62" width="246" height="26" rx="13" fill="%s" opacity="0.14"/>' % MUTED)
    o.append('<rect x="26" y="62" width="150" height="26" rx="13" fill="%s"/>' % ORANGE)
    # требуемая — пунктиром до конца
    o.append('<rect x="176" y="62" width="96" height="26" rx="13" fill="none" stroke="%s" '
             'stroke-width="2.4" stroke-dasharray="8 7"/>' % ORANGE)
    o.append(line((176, 54), (176, 102), INK, 2.2, opacity=0.5))
    o.append('<rect x="26" y="112" width="96" height="10" rx="5" fill="%s" opacity="0.3"/>' % MUTED)
    o.append('<rect x="176" y="112" width="96" height="10" rx="5" fill="%s" opacity="0.45"/>' % ORANGE)
    o.append(line((26, 142), (272, 142), MUTED, 1.6, opacity=0.2))
    for i in range(2):
        o.append(path('M %d %d l 7 8 l 14 -16' % (28, 166 + i * 24), 'none', ORANGE, 3.4))
        o.append('<rect x="60" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.3"/>'
                 % (164 + i * 24, 196 - i * 40, MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_ekologiya():
    """Экология: объект внутри границ участка, потоки воздействия вокруг
    и карточка с категориями негативного воздействия."""
    ox, oy, sc = 906, 340, 1.0
    o = []
    o.append(shadow(900, 650, 292, 44, 0.11))
    o.append(plate(-146, -136, 0, 292, 272, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(iso_dash_rect(-146, -136, 0.5, 292, 272, ORANGE, 3, '14 10', ox, oy, sc))
    # здание с трубой
    o.append(box(-92, -84, 0.7, 142, 136, 74, False, ox, oy, sc))
    o.append(box(-92, -84, 74.7, 142, 136, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    o.append(box(10, -60, 82.7, 20, 20, 44, True, ox, oy, sc, sw=0.9))
    # выброс: дуги над трубой
    top = proj(20, -50, 128, ox, oy, sc)
    for i, r in enumerate((16, 26, 36)):
        o.append(path('M %.1f %.1f a %d %d 0 0 1 %d 0' % (top[0] - r, top[1] - i * 16, r, r, r * 2),
                      'none', ORANGE, 2.6, dash='7 6', opacity=0.75 - i * 0.18))
    # сток воды: капля и стрелка к границе участка
    o.append(path('M 1186 408 c 0 0 40 40 40 68 c 0 24 -18 40 -40 40 c -22 0 -40 -16 -40 -40 '
                  'c 0 -28 40 -68 40 -68 Z', '#ffffff', ORANGE, 3))
    o.append(path('M 1186 452 c -14 14 -20 28 -20 40', 'none', ORANGE, 2.4, opacity=0.5))
    o.append(line((1150, 524), (1096, 556), ORANGE, 2.8, dash='9 7', opacity=0.85))
    # контейнер для отходов
    o.append(box(-134, 58, 0.7, 54, 46, 36, False, ox, oy, sc, sw=1.1,
                 top='#ffffff', left='#e7eaf1', right='#d3d8e4'))
    o.append(box(-138, 54, 36.7, 62, 54, 7, True, ox, oy, sc, sw=1.0))
    # карточка: четыре категории воздействия
    o.append('<g transform="translate(112 228)">')
    o.append('<rect x="-6" y="10" width="292" height="212" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="292" height="212" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="104" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    for i in range(4):
        y = 60 + i * 36
        act = (i == 3)
        o.append('<rect x="26" y="%d" width="240" height="26" rx="8" fill="%s" opacity="%.2f"/>'
                 % (y, ORANGE if act else MUTED, 0.16 if act else 0.07))
        o.append('<rect x="38" y="%d" width="26" height="10" rx="5" fill="%s" opacity="%.2f"/>'
                 % (y + 8, ORANGE if act else MUTED, 0.9 if act else 0.34))
        o.append('<rect x="80" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="%.2f"/>'
                 % (y + 8, 150 - i * 22, ORANGE if act else MUTED, 0.5 if act else 0.24))
        if act:
            o.append('<rect x="26" y="%d" width="240" height="26" rx="8" fill="none" stroke="%s" '
                     'stroke-width="2.4"/>' % (y, ORANGE))
    o.append('</g>')
    return ''.join(o)


def cover_servitut():
    """Сервитут: здание на своём участке, а проезд к дороге идёт
    полосой через соседний — она выделена пунктиром."""
    ox, oy, sc = 892, 322, 1.0
    o = []
    o.append(shadow(900, 652, 300, 46, 0.11))
    # соседний участок
    o.append(plate(-170, -150, 0, 150, 300, '#eceef4', STROKE, 1.6, ox, oy, sc))
    # свой участок
    o.append(plate(-14, -150, 0, 170, 300, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(iso_dash_rect(-14, -150, 0.5, 170, 300, ORANGE, 3, '14 10', ox, oy, sc))
    # здание на своём участке
    o.append(box(16, -104, 0.7, 118, 128, 72, False, ox, oy, sc))
    o.append(box(16, -104, 72.7, 118, 128, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # полоса проезда через соседний участок
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    strip = [P(-170, 56, 0.6), P(-14, 56, 0.6), P(-14, 112, 0.6), P(-170, 112, 0.6)]
    o.append(poly(strip, ORANGE, None, 0, 0.16))
    o.append(poly(strip, 'none', ORANGE, 2.8, extra='stroke-dasharray="12 9"'))
    # стрелка движения к зданию
    o.append(line(P(-160, 84, 2), P(-30, 84, 2), ORANGE, 3, dash='10 8', opacity=0.95))
    a = P(-30, 84, 2)
    o.append(path('M %.1f %.1f l -18 -10 l 2 18 Z' % (a[0] + 2, a[1]), ORANGE, None))
    # дорога слева
    o.append(plate(-230, -150, 0, 56, 300, '#e2e6ef', STROKE, 1.4, ox, oy, sc))
    for y in range(-130, 131, 48):
        o.append(line(P(-202, y, 1), P(-202, y + 24, 1), '#ffffff', 3.4, opacity=0.9))
    # карточка: обременение в выписке
    o.append('<g transform="translate(96 230)">')
    o.append('<rect x="-6" y="10" width="284" height="208" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="284" height="208" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="128" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append(line((26, 56), (258, 56), MUTED, 1.6, opacity=0.2))
    for i in range(3):
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.26"/>'
                 % (74 + i * 26, 206 - i * 34, MUTED))
    o.append('<rect x="26" y="152" width="232" height="30" rx="9" fill="%s" opacity="0.14"/>' % ORANGE)
    o.append('<rect x="26" y="152" width="232" height="30" rx="9" fill="none" stroke="%s" stroke-width="2.4"/>' % ORANGE)
    o.append('<rect x="40" y="162" width="18" height="10" rx="5" fill="%s"/>' % ORANGE)
    o.append('<rect x="70" y="162" width="146" height="10" rx="5" fill="%s" opacity="0.45"/>' % ORANGE)
    o.append('</g>')
    return ''.join(o)


def cover_arkr():
    """АР и КР: каркас с шагом колонн и размерной линией полезной высоты,
    рядом карточка с двумя листами — архитектура и конструктив."""
    ox, oy, sc = 912, 352, 1.0
    o = []
    o.append(shadow(905, 648, 290, 44, 0.11))
    o.append(plate(-146, -128, 0, 292, 256, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # ряд колонн с равным шагом
    for i, x in enumerate((-96, -32, 32, 96)):
        o.append(box(x - 7, -70, 0.7, 14, 14, 92, i == 1, ox, oy, sc, sw=0.9))
        o.append(box(x - 7, 56, 0.7, 14, 14, 92, False, ox, oy, sc, sw=0.9))
    # балки поверху
    o.append(box(-103, -70, 92.7, 206, 14, 9, False, ox, oy, sc, sw=0.9,
                 top='#ffffff', left='#e7eaf1', right='#d3d8e4'))
    o.append(box(-103, 56, 92.7, 206, 14, 9, False, ox, oy, sc, sw=0.9,
                 top='#ffffff', left='#e7eaf1', right='#d3d8e4'))
    # шаг колонн пунктиром по земле
    o.append(line(P(-96, 90, 1), P(-32, 90, 1), ORANGE, 2.6, dash='8 7'))
    o.append(line(P(-96, 86, 1), P(-96, 94, 1), ORANGE, 2.4))
    o.append(line(P(-32, 86, 1), P(-32, 94, 1), ORANGE, 2.4))
    # размер полезной высоты справа
    top = P(120, -70, 92); bot = P(120, -70, 0)
    o.append(line(bot, top, ORANGE, 2.6, dash='9 7'))
    o.append(path('M %.1f %.1f l -8 12 l 16 0 Z' % (top[0], top[1]), ORANGE))
    o.append(path('M %.1f %.1f l -8 -12 l 16 0 Z' % (bot[0], bot[1]), ORANGE))
    # карточка: два листа — АР и КР
    o.append('<g transform="translate(104 224)">')
    o.append('<rect x="-6" y="10" width="300" height="220" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="300" height="220" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    # лист архитектуры: план с помещениями
    o.append('<rect x="24" y="26" width="118" height="168" rx="9" fill="none" stroke="%s" stroke-width="2"/>' % MUTED)
    o.append('<rect x="38" y="44" width="42" height="56" rx="4" fill="%s" opacity="0.13"/>' % ORANGE)
    o.append('<rect x="88" y="44" width="40" height="56" rx="4" fill="%s" opacity="0.07"/>' % MUTED)
    o.append('<rect x="38" y="112" width="90" height="64" rx="4" fill="%s" opacity="0.07"/>' % MUTED)
    # лист конструктива: сетка колонн
    o.append('<rect x="158" y="26" width="118" height="168" rx="9" fill="none" stroke="%s" stroke-width="2"/>' % MUTED)
    for gx in range(0, 3):
        for gy in range(0, 4):
            cx, cy = 182 + gx * 36, 54 + gy * 38
            o.append(circle(cx, cy, 6, '#ffffff', ORANGE if (gx + gy) % 3 == 0 else MUTED, 2.6))
    for gy in range(0, 4):
        o.append(line((182, 54 + gy * 38), (254, 54 + gy * 38), MUTED, 1.4, opacity=0.4))
    o.append('</g>')
    return ''.join(o)


def cover_fundament():
    """Фундамент: разрез грунта со слоями, сваи до плотного слоя
    и отметка уровня воды."""
    o = []
    o.append(shadow(900, 640, 300, 40, 0.10))
    # разрез: слои грунта
    layers = (
        (300, 64, '#e7eaf1'),
        (364, 58, '#dfe3ec'),
        (422, 86, '#eceef4'),
        (508, 96, '#d3d8e4'),
    )
    for y, h, fill in layers:
        o.append('<rect x="640" y="%d" width="600" height="%d" fill="%s" stroke="%s" stroke-width="1.6"/>'
                 % (y, h, fill, STROKE))
    # здание на поверхности: стена с проёмами и парапетом, чтобы разрез
    # читался как дом, а не как белый прямоугольник
    o.append('<rect x="760" y="196" width="340" height="104" fill="#ffffff" stroke="%s" stroke-width="2"/>' % STROKE)
    o.append('<rect x="752" y="182" width="356" height="16" rx="3" fill="#f2f4f9" stroke="%s" stroke-width="1.8"/>' % STROKE)
    for wx in (792, 872, 952, 1032):
        o.append('<rect x="%d" y="222" width="42" height="44" rx="4" fill="%s" opacity="0.10" stroke="%s" stroke-width="1.6"/>'
                 % (wx, MUTED, STROKE))
    o.append(line((760, 300), (1100, 300), STROKE, 2.4))
    # сваи до плотного слоя
    for x in (800, 880, 960, 1040):
        o.append('<rect x="%d" y="300" width="22" height="226" rx="3" fill="%s" stroke="%s" stroke-width="1.6"/>'
                 % (x, ORANGE, ORANGE_D))
    # уровень грунтовых вод
    o.append(line((640, 408), (1240, 408), '#2b36ff', 2.4, dash='12 8', opacity=0.75))
    o.append(path('M 664 396 l 10 -14 l 10 14 Z', '#2b36ff', None, opacity=0.75))
    # подпись слоёв штриховкой
    for i, (y, h, _f) in enumerate(layers):
        for xx in range(652, 1240, 34):
            o.append(line((xx, y + 10), (xx + 14, y + h - 10), '#c3c9d8', 1.1, opacity=0.5))
    # карточка: что определяет выбор
    o.append('<g transform="translate(96 232)">')
    o.append('<rect x="-6" y="10" width="286" height="206" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="286" height="206" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="112" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    for i in range(3):
        y = 62 + i * 44
        o.append(circle(40, y + 6, 11, 'none', ORANGE, 3))
        o.append('<rect x="64" y="%d" width="%d" height="11" rx="5" fill="%s" opacity="0.7"/>'
                 % (y, 176 - i * 30, ORANGE if i == 0 else MUTED))
        o.append('<rect x="64" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.24"/>'
                 % (y + 18, 150 - i * 24, MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_avtonom():
    """Автономная инженерия: здание без линии от сети, рядом скважина,
    ёмкость очистных и блок котельной."""
    ox, oy, sc = 906, 344, 1.0
    o = []
    o.append(shadow(900, 650, 296, 44, 0.11))
    o.append(plate(-148, -134, 0, 296, 268, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # здание
    o.append(box(-86, -70, 0.7, 132, 122, 72, False, ox, oy, sc))
    o.append(box(-86, -70, 72.7, 132, 122, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # скважина: труба с оголовком, заметная на фоне здания
    o.append(line(P(-120, 60, 0), P(-120, 60, 62), MUTED, 5))
    o.append(box(-132, 48, 62, 24, 24, 18, True, ox, oy, sc, sw=1.0))
    o.append(circle(proj(-120, 60, 0, ox, oy, sc)[0], proj(-120, 60, 0, ox, oy, sc)[1] + 6,
                    26, 'none', ORANGE, 2.2, dash='7 6', opacity=0.7))
    # очистные: горизонтальная ёмкость
    o.append(box(72, 36, 0.7, 56, 34, 24, False, ox, oy, sc, sw=1.0,
                 top='#ffffff', left='#e7eaf1', right='#d3d8e4'))
    o.append(line(P(46, 52, 12), P(72, 52, 12), ORANGE, 3, dash='8 6'))
    # котельная с трубой
    o.append(box(62, -100, 0.7, 60, 52, 42, False, ox, oy, sc, sw=1.0))
    o.append(box(84, -86, 42.7, 16, 16, 52, True, ox, oy, sc, sw=0.9))
    o.append(line(P(66, -70, 16), P(46, -70, 16), ORANGE, 3, dash='8 6'))
    # перечёркнутая линия к сети: от края участка к зданию
    o.append(line((1206, 236), (1120, 300), MUTED, 3, dash='10 8', opacity=0.5))
    o.append(circle(1163, 268, 22, '#ffffff', MUTED, 2.6, opacity=0.9))
    o.append(line((1150, 255), (1176, 281), ORANGE, 3.4))
    o.append(line((1176, 255), (1150, 281), ORANGE, 3.4))
    # карточка: три ресурса
    o.append('<g transform="translate(104 230)">')
    o.append('<rect x="-6" y="10" width="292" height="206" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="292" height="206" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    for i in range(3):
        y = 30 + i * 58
        o.append('<rect x="24" y="%d" width="244" height="46" rx="10" fill="%s" opacity="0.06"/>' % (y, MUTED))
        o.append(circle(50, y + 23, 13, 'none', ORANGE, 3))
        o.append('<rect x="78" y="%d" width="%d" height="11" rx="5" fill="%s" opacity="0.72"/>'
                 % (y + 10, 120 - i * 18, ORANGE))
        o.append('<rect x="78" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.26"/>'
                 % (y + 27, 168 - i * 26, MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_vynos():
    """Вынос сетей: чужая трасса идёт через пятно застройки,
    рядом новая трасса в обход пунктиром."""
    ox, oy, sc = 898, 336, 1.0
    o = []
    o.append(shadow(900, 648, 300, 44, 0.11))
    o.append(plate(-150, -136, 0, 300, 272, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # пятно застройки
    o.append(iso_dash_rect(-66, -58, 0.6, 140, 120, ORANGE, 3, '13 10', ox, oy, sc))
    o.append(box(-66, -58, 0.7, 140, 120, 56, False, ox, oy, sc))
    o.append(box(-66, -58, 56.7, 140, 120, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # старая трасса — сквозь пятно
    o.append(line(P(-150, 20, 1), P(150, 20, 1), MUTED, 5, opacity=0.75))
    for x in range(-140, 150, 44):
        o.append(circle(P(x, 20, 1)[0], P(x, 20, 1)[1], 5, '#ffffff', MUTED, 2))
    # охранная зона старой трассы
    o.append(iso_dash_rect(-150, -4, 0.4, 300, 48, MUTED, 2, '7 7', ox, oy, sc))
    # новая трасса в обход
    pts = [P(-150, 20, 1), P(-108, 104, 1), P(108, 104, 1), P(150, 20, 1)]
    d = 'M %.1f %.1f L %.1f %.1f L %.1f %.1f L %.1f %.1f' % (
        pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1])
    o.append(path(d, 'none', ORANGE, 4, dash='14 9'))
    # крест на старой трассе под зданием
    c = P(0, 20, 30)
    o.append(circle(c[0], c[1], 24, '#ffffff', ORANGE, 3))
    o.append(line((c[0] - 11, c[1] - 11), (c[0] + 11, c[1] + 11), ORANGE, 3.6))
    o.append(line((c[0] + 11, c[1] - 11), (c[0] - 11, c[1] + 11), ORANGE, 3.6))
    # карточка: где искать сети
    o.append('<g transform="translate(96 228)">')
    o.append('<rect x="-6" y="10" width="288" height="212" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="288" height="212" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="120" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append(line((26, 58), (262, 58), MUTED, 1.6, opacity=0.2))
    for i in range(3):
        y = 78 + i * 40
        o.append('<rect x="26" y="%d" width="30" height="10" rx="5" fill="%s" opacity="0.8"/>' % (y, ORANGE))
        o.append('<rect x="68" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.3"/>'
                 % (y, 190 - i * 32, MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_antiterror():
    """Защищённость объекта: здание с камерами и ограждением по периметру,
    рядом карточка паспорта с печатью."""
    ox, oy, sc = 916, 348, 1.0
    o = []
    o.append(shadow(905, 650, 290, 44, 0.11))
    o.append(plate(-144, -130, 0, 288, 262, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # ограждение по периметру
    for x in range(-144, 145, 36):
        o.append(line(P(x, -130, 0), P(x, -130, 20), MUTED, 2.2, opacity=0.8))
        o.append(line(P(x, 132, 0), P(x, 132, 20), MUTED, 2.2, opacity=0.5))
    o.append(line(P(-144, -130, 18), P(144, -130, 18), MUTED, 2, opacity=0.8))
    # здание
    o.append(box(-74, -62, 0.7, 136, 116, 70, False, ox, oy, sc))
    o.append(box(-74, -62, 70.7, 136, 116, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # камеры на углах: мачта с корпусом и конусом обзора
    for cx, cy in ((-74, -62), (62, -62)):
        base = P(cx, cy, 78)
        o.append(line(P(cx, cy, 70), P(cx, cy, 104), MUTED, 3))
        tip = P(cx, cy, 104)
        o.append('<rect x="%.1f" y="%.1f" width="26" height="12" rx="4" fill="%s" stroke="%s" stroke-width="1.6"/>'
                 % (tip[0] - 4, tip[1] - 12, ORANGE, ORANGE_D))
        o.append(path('M %.1f %.1f L %.1f %.1f L %.1f %.1f Z'
                      % (tip[0] + 22, tip[1] - 6, tip[0] + 92, tip[1] + 34, tip[0] + 92, tip[1] - 30),
                      ORANGE, None, opacity=0.14))
    # шлагбаум на въезде
    o.append(line(P(-10, 132, 0), P(-10, 132, 26), MUTED, 3))
    bar = P(-10, 132, 24)
    o.append(line((bar[0], bar[1]), (bar[0] + 76, bar[1] - 22), ORANGE, 5))
    # карточка: паспорт с печатью
    o.append('<g transform="translate(100 226)">')
    o.append('<rect x="-6" y="10" width="290" height="214" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="290" height="214" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="150" height="15" rx="7" fill="%s" opacity="0.85"/>' % ORANGE)
    o.append(line((26, 58), (264, 58), MUTED, 1.6, opacity=0.2))
    for i in range(4):
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="%.2f"/>'
                 % (76 + i * 24, 196 - i * 26, MUTED, 0.28 - i * 0.03))
    o.append('</g>')
    o.append(check_badge(348, 430, 46))
    return ''.join(o)



def cover_pozhvoda():
    """Противопожарное водоснабжение: здание, два резервуара с насосной
    и пунктирный радиус обслуживания от гидранта."""
    ox, oy, sc = 892, 318, 1.0
    o = []
    o.append(shadow(900, 652, 300, 46, 0.11))
    o.append(plate(-200, -160, 0, 400, 320, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # здание
    o.append(box(-16, -120, 0.6, 150, 150, 76, False, ox, oy, sc))
    # два резервуара рядом
    for i, x in enumerate((-176, -176)):
        y = -110 + i * 96
        o.append(box(x, y, 0.6, 70, 70, 44, True, ox, oy, sc))
        o.append(box(x + 8, y + 8, 44.6, 54, 54, 6, False, ox, oy, sc,
                     top='#ffffff', left='#e2e6ef', right='#d0d5e2'))
    # насосная станция
    o.append(box(-176, 60, 0.6, 70, 54, 34, False, ox, oy, sc))
    # труба от резервуаров к зданию
    o.append(line(P(-106, -40, 10), P(-16, -40, 10), ORANGE, 3.4, dash='12 8'))
    # гидрант и радиус обслуживания
    o.append(box(60, 96, 0.6, 14, 14, 26, True, ox, oy, sc))
    c = P(67, 103, 2)
    o.append('<ellipse cx="%.1f" cy="%.1f" rx="150" ry="76" fill="none" stroke="%s" '
             'stroke-width="2.6" stroke-dasharray="13 10" opacity="0.85"/>' % (c[0], c[1], ORANGE))
    # подъезд с твёрдым покрытием
    o.append(plate(-200, 118, 0.3, 400, 42, '#e2e6ef', STROKE, 1.4, ox, oy, sc))
    # карточка: расчёт запаса
    o.append('<g transform="translate(96 228)">')
    o.append('<rect x="-6" y="10" width="284" height="206" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="284" height="206" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="136" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append(line((26, 56), (258, 56), MUTED, 1.6, opacity=0.2))
    for i in range(3):
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.26"/>'
                 % (72 + i * 24, 198 - i * 30, MUTED))
    o.append('<rect x="26" y="148" width="232" height="34" rx="10" fill="%s" opacity="0.14"/>' % ORANGE)
    o.append('<rect x="26" y="148" width="232" height="34" rx="10" fill="none" stroke="%s" stroke-width="2.4"/>' % ORANGE)
    o.append('<rect x="42" y="160" width="60" height="11" rx="5" fill="%s"/>' % ORANGE)
    o.append('<rect x="116" y="160" width="126" height="11" rx="5" fill="%s" opacity="0.42"/>' % ORANGE)
    o.append('</g>')
    return ''.join(o)


def cover_molniya():
    """Молниезащита: мачта с молниеприёмником над зданием, разряд
    и заземляющий контур по периметру в земле."""
    ox, oy, sc = 900, 392, 0.94
    o = []
    o.append(shadow(900, 664, 300, 46, 0.11))
    o.append(plate(-190, -150, 0, 380, 300, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # здание
    o.append(box(-70, -90, 0.6, 150, 160, 80, False, ox, oy, sc))
    o.append(box(-70, -90, 80.6, 150, 160, 8, False, ox, oy, sc,
                 top='#f2f4f9', left='#e2e6ef', right='#d0d5e2'))
    # молниеприёмник на кровле
    m = P(5, -10, 88)
    o.append(line((m[0], m[1]), (m[0], m[1] - 76), ORANGE, 4))
    o.append('<circle cx="%.1f" cy="%.1f" r="7" fill="%s"/>' % (m[0], m[1] - 80, ORANGE))
    # разряд — целиком в кадре, слева от мачты
    o.append(path('M %.1f %.1f l -26 -38 l 18 -5 l -22 -40' % (m[0] - 8, m[1] - 88),
                  'none', '#2b36ff', 4.2, cap='round'))
    # токоотвод по стене
    w = P(80, 70, 80)
    g = P(80, 70, 0)
    o.append(line((w[0], w[1]), (g[0], g[1]), ORANGE, 3, dash='10 7'))
    # контур заземления: пунктир по периметру в земле
    o.append(iso_dash_rect(-104, -124, -0.4, 218, 228, ORANGE, 3, '13 9', ox, oy, sc))
    for x, y in ((-104, -124), (114, -124), (114, 104), (-104, 104)):
        e = P(x, y, -0.4)
        o.append('<circle cx="%.1f" cy="%.1f" r="6.5" fill="%s" opacity="0.9"/>' % (e[0], e[1], ORANGE))
    # карточка: протокол измерений
    o.append('<g transform="translate(96 232)">')
    o.append('<rect x="-6" y="10" width="280" height="200" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="280" height="200" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="124" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append(line((26, 56), (254, 56), MUTED, 1.6, opacity=0.2))
    for i in range(4):
        o.append('<rect x="26" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.26"/>'
                 % (72 + i * 22, 196 - i * 26, MUTED))
    o.append('<circle cx="42" cy="172" r="12" fill="%s" opacity="0.16"/>' % ORANGE)
    o.append(path('M 36 172 l 5 6 l 10 -13', 'none', ORANGE, 3))
    o.append('<rect x="66" y="166" width="150" height="11" rx="5" fill="%s" opacity="0.42"/>' % ORANGE)
    o.append('</g>')
    return ''.join(o)


def cover_razdel():
    """Раздел и объединение: один большой участок и граница, по которой
    он делится, со стрелками в обе стороны."""
    ox, oy, sc = 900, 322, 1.0
    o = []
    o.append(shadow(900, 652, 300, 46, 0.11))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # две части участка
    o.append(plate(-200, -150, 0, 190, 300, '#eceef4', STROKE, 1.6, ox, oy, sc))
    o.append(plate(-10, -150, 0, 200, 300, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # граница между ними
    o.append(line(P(-10, -150, 0.5), P(-10, 150, 0.5), ORANGE, 3.6, dash='14 10'))
    # здание на правой части
    o.append(box(40, -80, 0.6, 120, 130, 68, False, ox, oy, sc))
    # стрелки: делим и объединяем
    a1, a2 = P(-60, -116, 6), P(-120, -116, 6)
    o.append(line(a1, a2, ORANGE, 3))
    o.append(path('M %.1f %.1f l 18 -9 l -2 18 Z' % (a2[0], a2[1]), ORANGE, None))
    b1, b2 = P(30, -116, 6), P(96, -116, 6)
    o.append(line(b1, b2, ORANGE, 3))
    o.append(path('M %.1f %.1f l -18 -9 l 2 18 Z' % (b2[0], b2[1]), ORANGE, None))
    # кадастровые точки по углам
    for x, y in ((-200, -150), (190, -150), (190, 150), (-200, 150), (-10, -150), (-10, 150)):
        c = P(x, y, 1)
        o.append('<circle cx="%.1f" cy="%.1f" r="6" fill="#ffffff" stroke="%s" stroke-width="2.4"/>'
                 % (c[0], c[1], ORANGE))
    # карточка: выписка с двумя номерами
    o.append('<g transform="translate(96 230)">')
    o.append('<rect x="-6" y="10" width="282" height="204" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="282" height="204" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="118" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append(line((26, 56), (256, 56), MUTED, 1.6, opacity=0.2))
    for i in range(2):
        y = 74 + i * 56
        o.append('<rect x="26" y="%d" width="230" height="42" rx="10" fill="%s" opacity="0.10"/>' % (y, ORANGE))
        o.append('<rect x="26" y="%d" width="230" height="42" rx="10" fill="none" stroke="%s" stroke-width="2.2"/>' % (y, ORANGE))
        o.append('<rect x="42" y="%d" width="54" height="10" rx="5" fill="%s"/>' % (y + 16, ORANGE))
        o.append('<rect x="110" y="%d" width="128" height="10" rx="5" fill="%s" opacity="0.42"/>' % (y + 16, ORANGE))
    o.append('</g>')
    return ''.join(o)


def cover_livnevka():
    """Ливнёвка: площадка с уклоном, стрелки стока к лотку, колодец
    и очистная ёмкость."""
    ox, oy, sc = 856, 324, 0.95
    o = []
    o.append(shadow(900, 652, 300, 46, 0.11))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    o.append(plate(-200, -160, 0, 400, 320, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # здание с кровлей
    o.append(box(-150, -120, 0.6, 140, 140, 70, False, ox, oy, sc))
    o.append(box(-150, -120, 70.6, 140, 140, 7, False, ox, oy, sc,
                 top='#eef1f7', left='#e2e6ef', right='#d0d5e2'))
    # покрытие площадки
    o.append(plate(0, -120, 0.3, 190, 240, '#e6e9f1', STROKE, 1.4, ox, oy, sc))
    # стрелки стока к лотку
    for i in range(3):
        y = -80 + i * 78
        s1, s2 = P(170, y, 3), P(24, y, 3)
        o.append(line(s1, s2, '#2b36ff', 2.8, dash='11 8', opacity=0.8))
        o.append(path('M %.1f %.1f l 16 -9 l -2 18 Z' % (s2[0], s2[1]), '#2b36ff', None, opacity=0.8))
    # лоток вдоль здания
    o.append(plate(2, -120, 0.5, 20, 240, ORANGE, ORANGE_D, 1.8, ox, oy, sc, 0.5))
    # колодец и очистная ёмкость
    o.append(box(-40, 130, 0.6, 36, 36, 18, True, ox, oy, sc))
    o.append(box(40, 130, 0.6, 96, 44, 30, False, ox, oy, sc))
    o.append(line(P(-4, 148, 8), P(40, 148, 8), ORANGE, 3, dash='10 7'))
    # выпуск
    out = P(136, 148, 8)
    o.append(line(out, P(190, 148, 8), '#2b36ff', 3))
    o.append(path('M %.1f %.1f l -16 -9 l 2 18 Z' % (P(190, 148, 8)[0], P(190, 148, 8)[1]), '#2b36ff', None))
    # карточка: расчёт расхода
    o.append('<g transform="translate(96 234)">')
    o.append('<rect x="-6" y="10" width="278" height="198" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="278" height="198" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="130" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append(line((26, 56), (252, 56), MUTED, 1.6, opacity=0.2))
    for i, w in enumerate((188, 150, 206)):
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.26"/>'
                 % (72 + i * 26, w, MUTED))
    o.append('<rect x="26" y="152" width="226" height="30" rx="9" fill="#2b36ff" opacity="0.12"/>')
    o.append('<rect x="26" y="152" width="226" height="30" rx="9" fill="none" stroke="#2b36ff" stroke-width="2.2"/>')
    o.append('<rect x="42" y="162" width="46" height="10" rx="5" fill="#2b36ff"/>')
    o.append('<rect x="100" y="162" width="136" height="10" rx="5" fill="#2b36ff" opacity="0.4"/>')
    o.append('</g>')
    return ''.join(o)


def cover_primykanie():
    """Примыкание: дорога с разметкой, съезд с радиусами к участку
    и сектор видимости."""
    ox, oy, sc = 900, 320, 1.0
    o = []
    o.append(shadow(900, 652, 300, 46, 0.11))
    P = lambda a, b, c: proj(a, b, c, ox, oy, sc)
    # участок
    o.append(plate(-40, -150, 0, 230, 300, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(box(30, -90, 0.6, 130, 140, 70, False, ox, oy, sc))
    # дорога
    o.append(plate(-200, -160, 0, 120, 320, '#dfe3ec', STROKE, 1.5, ox, oy, sc))
    for y in range(-150, 151, 54):
        o.append(line(P(-140, y, 1), P(-140, y + 26, 1), '#ffffff', 4, opacity=0.95))
    # съезд с радиусами
    o.append(plate(-80, -26, 0.4, 120, 52, ORANGE, ORANGE_D, 2, ox, oy, sc, 0.42))
    # переходно-скоростная полоса
    o.append(plate(-80, -150, 0.4, 36, 124, ORANGE, ORANGE_D, 1.8, ox, oy, sc, 0.22))
    o.append(plate(-80, 26, 0.4, 36, 124, ORANGE, ORANGE_D, 1.8, ox, oy, sc, 0.22))
    # сектор видимости
    v = P(-86, 0, 3)
    o.append(path('M %.1f %.1f l -96 -72 l -4 150 Z' % (v[0], v[1]), '#2b36ff', None, opacity=0.12))
    o.append(path('M %.1f %.1f l -96 -72 M %.1f %.1f l -100 78' % (v[0], v[1], v[0], v[1]),
                  'none', '#2b36ff', 2.4, dash='11 8', opacity=0.75))
    # фура на съезде
    o.append(box(-54, -16, 0.8, 54, 26, 26, False, ox, oy, sc,
                 top='#ffffff', left='#e2e6ef', right='#d0d5e2'))
    # карточка: технические условия
    o.append('<g transform="translate(96 232)">')
    o.append('<rect x="-6" y="10" width="280" height="202" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="280" height="202" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="142" height="13" rx="6" fill="%s" opacity="0.4"/>' % MUTED)
    o.append(line((26, 56), (254, 56), MUTED, 1.6, opacity=0.2))
    for i, w in enumerate((200, 164, 186)):
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.26"/>'
                 % (72 + i * 26, w, MUTED))
    o.append('<rect x="26" y="154" width="228" height="32" rx="10" fill="%s" opacity="0.14"/>' % ORANGE)
    o.append('<rect x="26" y="154" width="228" height="32" rx="10" fill="none" stroke="%s" stroke-width="2.4"/>' % ORANGE)
    o.append('<rect x="42" y="165" width="74" height="10" rx="5" fill="%s"/>' % ORANGE)
    o.append('<rect x="128" y="165" width="110" height="10" rx="5" fill="%s" opacity="0.42"/>' % ORANGE)
    o.append('</g>')
    return ''.join(o)


def cover_razryv():
    """Противопожарные расстояния: два объёма и размерная линия между
    ними — расстояние считается от зданий, а не от участка."""
    ox, oy, sc = 880, 330, 1.0
    o = []
    o.append(shadow(890, 650, 300, 46, 0.11))
    o.append(plate(-160, -140, 0, 320, 280, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    # два здания, между ними зазор
    o.append(box(-130, -70, 0.7, 86, 140, 74, False, ox, oy, sc))
    o.append(box(44, -70, 0.7, 86, 140, 62, False, ox, oy, sc,
                 top='#ffffff', left='#e2e6ef', right='#d0d5e2'))
    # размерная линия в зазоре
    o.append(line(P(-44, 0, 2), P(44, 0, 2), ORANGE, 3.0))
    for gx in (-44, 44):
        o.append(line(P(gx, -26, 2), P(gx, 26, 2), ORANGE, 2.4))
        o.append(line(P(gx, 0, 2), P(gx, 0, 48), ORANGE, 2.0, dash='8 7', opacity=0.7))
    # карточка: от чего зависит расстояние
    o.append('<g transform="translate(150 206)">')
    o.append('<rect x="-6" y="10" width="286" height="248" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="286" height="248" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="128" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((26, 60), (260, 60), MUTED, 2, opacity=0.3))
    for i in range(3):
        y = 84 + i * 50
        o.append('<rect x="26" y="%d" width="34" height="34" rx="9" fill="%s" opacity="0.12"/>' % (y, ORANGE))
        o.append('<rect x="36" y="%d" width="14" height="14" rx="3" fill="%s"/>' % (y + 10, ORANGE))
        o.append('<rect x="74" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.42"/>'
                 % (y + 5, (150, 124, 138)[i], MUTED))
        o.append('<rect x="74" y="%d" width="%d" height="9" rx="4" fill="%s" opacity="0.24"/>'
                 % (y + 22, (96, 112, 86)[i], MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_otstupy():
    """Отступы: участок, внутри пунктиром место допустимого размещения,
    здание стоит внутри него, полоса по краю остаётся пустой."""
    ox, oy, sc = 880, 330, 1.0
    o = []
    o.append(shadow(890, 650, 296, 46, 0.11))
    o.append(plate(-150, -130, 0, 300, 260, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    # внутренняя рамка — место допустимого размещения
    inner = [P(-96, -78, 1.2), P(96, -78, 1.2), P(96, 78, 1.2), P(-96, 78, 1.2)]
    for i in range(4):
        o.append(line(inner[i], inner[(i + 1) % 4], ORANGE, 2.6, dash='12 9'))
    # стрелки отступа по двум сторонам
    for a, b in ((-150, -96), (96, 150)):
        o.append(line(P(a, 0, 1.6), P(b, 0, 1.6), ORANGE, 2.2))
    o.append(box(-74, -56, 1.4, 148, 112, 70, False, ox, oy, sc))
    # карточка: регламент зоны
    o.append('<g transform="translate(146 206)">')
    o.append('<rect x="-6" y="10" width="290" height="252" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="290" height="252" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="112" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((26, 60), (264, 60), MUTED, 2, opacity=0.3))
    for i in range(4):
        y = 80 + i * 40
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.4"/>'
                 % (y, (170, 142, 156, 128)[i], MUTED))
        o.append('<rect x="214" y="%d" width="46" height="10" rx="5" fill="%s" opacity="0.5"/>'
                 % (y, ORANGE))
    o.append('</g>')
    return ''.join(o)


def cover_dve_zony():
    """Две зоны: участок разрезан линией, половины разного тона,
    у каждой свой набор правил."""
    ox, oy, sc = 884, 332, 1.0
    o = []
    o.append(shadow(890, 650, 300, 46, 0.11))
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    o.append(plate(-150, -130, 0, 150, 260, '#eef1f8', STROKE, 1.6, ox, oy, sc))
    o.append(plate(0, -130, 0, 150, 260, '#f7f3ee', STROKE, 1.6, ox, oy, sc))
    # граница зон
    o.append(line(P(0, -130, 1.4), P(0, 130, 1.4), ORANGE, 3.4))
    o.append(line(P(0, -130, 1.4), P(0, -130, 56), ORANGE, 2.2, dash='10 8', opacity=0.7))
    o.append(line(P(0, 130, 1.4), P(0, 130, 56), ORANGE, 2.2, dash='10 8', opacity=0.7))
    o.append(box(-110, -52, 1.2, 84, 104, 66, False, ox, oy, sc))
    o.append(box(28, -44, 1.2, 70, 88, 40, False, ox, oy, sc,
                 top='#ffffff', left='#e4e2de', right='#d6d2cb'))
    # две карточки правил
    for k, dx in enumerate((112, 404)):
        o.append('<g transform="translate(%d 214)">' % dx)
        o.append('<rect x="-6" y="10" width="252" height="226" rx="14" fill="#38405c" opacity="0.10"/>')
        o.append('<rect x="0" y="0" width="252" height="226" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
        o.append('<rect x="24" y="24" width="%d" height="14" rx="7" fill="%s"/>'
                 % ((96, 118)[k], ORANGE if k == 0 else MUTED))
        o.append(line((24, 56), (228, 56), MUTED, 2, opacity=0.3))
        for i in range(3):
            y = 78 + i * 42
            o.append('<rect x="24" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.4"/>'
                     % (y, (150, 126, 138, 110)[i], MUTED))
        o.append('</g>')
    return ''.join(o)


def cover_tehplan():
    """Технический план: здание и запись в реестре с номером —
    объект становится существующим для закона."""
    ox, oy, sc = 848, 340, 1.0
    o = []
    o.append(shadow(866, 648, 272, 44, 0.11))
    o.append(plate(-132, -124, 0, 264, 250, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    o.append(box(-86, -80, 0.7, 172, 162, 78, False, ox, oy, sc))
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    # обмерные линии по контуру здания
    for (a1, b1, a2, b2) in ((-86, -80, 86, -80), (86, -80, 86, 82)):
        o.append(line(P(a1, b1, 82), P(a2, b2, 82), ORANGE, 2.4, dash='10 7'))
    # карточка реестра
    o.append('<g transform="translate(150 196)">')
    o.append('<rect x="-6" y="10" width="300" height="296" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="300" height="296" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="150" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((26, 62), (274, 62), MUTED, 2, opacity=0.3))
    # строка с кадастровым номером
    o.append('<rect x="26" y="84" width="248" height="42" rx="10" fill="%s" opacity="0.10"/>' % ORANGE)
    for i in range(4):
        o.append('<rect x="%d" y="100" width="%d" height="10" rx="5" fill="%s"/>'
                 % (42 + i * 58, (28, 28, 34, 46)[i], ORANGE))
    for i in range(3):
        y = 150 + i * 46
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.4"/>'
                 % (y, (164, 136, 150)[i], MUTED))
        o.append('<rect x="214" y="%d" width="60" height="10" rx="5" fill="%s" opacity="0.5"/>' % (y, MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_krasnye_linii():
    """Красные линии: полоса общего пользования вдоль участка,
    застройка отодвинута за линию."""
    ox, oy, sc = 884, 326, 1.0
    o = []
    o.append(shadow(890, 650, 304, 46, 0.11))
    P = lambda a, b, z: proj(a, b, z, ox, oy, sc)
    # проезжая часть
    o.append(plate(-160, 86, 0, 320, 70, '#e8eaf1', STROKE, 1.6, ox, oy, sc))
    for i in range(6):
        x = -140 + i * 52
        o.append(line(P(x, 121, 0.6), P(x + 26, 121, 0.6), '#ffffff', 3.2))
    # участок
    o.append(plate(-160, -140, 0, 320, 220, '#f2f3f7', STROKE, 1.6, ox, oy, sc))
    # красная линия — граница территории общего пользования
    o.append(line(P(-160, 80, 1.6), P(160, 80, 1.6), ORANGE, 3.6))
    o.append(line(P(-160, 80, 1.6), P(-160, 80, 46), ORANGE, 2.2, dash='10 8', opacity=0.7))
    o.append(line(P(160, 80, 1.6), P(160, 80, 46), ORANGE, 2.2, dash='10 8', opacity=0.7))
    # отступ от линии до здания
    o.append(line(P(0, 20, 2), P(0, 80, 2), ORANGE, 2.2, dash='9 7'))
    o.append(box(-104, -96, 1.2, 208, 116, 72, False, ox, oy, sc))
    # карточка: что отделяет линия
    o.append('<g transform="translate(142 212)">')
    o.append('<rect x="-6" y="10" width="282" height="230" rx="14" fill="#38405c" opacity="0.10"/>')
    o.append('<rect x="0" y="0" width="282" height="230" rx="14" fill="#ffffff" stroke="%s" stroke-width="2"/>' % LINE)
    o.append('<rect x="26" y="26" width="134" height="14" rx="7" fill="%s"/>' % ORANGE)
    o.append(line((26, 60), (256, 60), MUTED, 2, opacity=0.3))
    o.append('<rect x="26" y="82" width="230" height="4" rx="2" fill="%s"/>' % ORANGE)
    for i in range(3):
        y = 108 + i * 38
        o.append('<rect x="26" y="%d" width="%d" height="10" rx="5" fill="%s" opacity="0.4"/>'
                 % (y, (158, 132, 144)[i], MUTED))
    o.append('</g>')
    return ''.join(o)


def cover_skladskie_doki():
    ox, oy, sc = 805, 365, 1.55
    o = [plate(-190, -145, 0, 400, 335, ox=ox, oy=oy, s=sc)]
    o.append(box(-150, -120, 1, 280, 145, 68, ox=ox, oy=oy, s=sc))
    for x in (-105, -18, 69):
        o.append(box(x, 25, 3, 44, 14, 42, True, ox, oy, sc))
        o.append(box(x+6, 59, 2, 32, 72, 24, False, ox, oy, sc))
        o.append(box(x+6, 131, 2, 32, 25, 25, True, ox, oy, sc))
    return ''.join(o)


def cover_skladskoy_pol():
    ox, oy, sc = 687, 345, 1.68
    o = [box(-155, -115, -18, 310, 240, 18, ox=ox, oy=oy, s=sc)]
    P = lambda x, y, z: proj(x, y, z, ox, oy, sc)
    o.append(line(P(-155, 43, 1), P(155, 43, 1), ORANGE, 3.2, dash='10 6'))
    for x in (-108, -28, 52, 126):
        for y in (-70, -10):
            o.append(box(x, y, 1, 16, 16, 5, True, ox, oy, sc))
            o.append(box(x+6, y+6, 6, 4, 4, 95, False, ox, oy, sc))
    for z in (42, 75):
        for y in (-62, -2):
            o.append(line(P(-101, y, z), P(133, y, z), MUTED, 4.5))
    return ''.join(o)


def cover_temperaturnye_zony():
    ox, oy, sc = 713, 362, 1.62
    o = [plate(-172, -126, 0, 344, 250, ox=ox, oy=oy, s=sc)]
    o.append(box(-163, -116, 1, 150, 190, 17, False, ox, oy, sc,
                 top='#e0ecf7', left='#c3daed', right='#a5c5df'))
    o.append(box(8, -116, 1, 153, 190, 17, True, ox, oy, sc,
                 top='#ffd8c7', left='#ffa782', right='#ff8f5e'))
    o.append(box(-10, -116, 18, 8, 124, 74, False, ox, oy, sc))
    for x in (-137, 35):
        for y in (-83, -22, 38):
            o.append(box(x, y, 18, 84, 29, 24, False, ox, oy, sc))
    return ''.join(o)


def cover_rasshirenie_sklada():
    ox, oy, sc = 692, 343, 1.45
    o = [plate(-224, -153, 0, 450, 310, ox=ox, oy=oy, s=sc)]
    o.append(box(-186, -100, 1, 200, 174, 67, False, ox, oy, sc))
    o.append(box(18, -100, 1, 150, 174, 5, True, ox, oy, sc))
    P = lambda x, y, z: proj(x, y, z, ox, oy, sc)
    for x in (24, 69, 114, 161):
        o.append(line(P(x, -92, 6), P(x, -92, 68), ORANGE, 6))
        o.append(line(P(x, 68, 6), P(x, 68, 68), ORANGE, 6))
        o.append(line(P(x, -92, 68), P(x, 68, 68), ORANGE, 6))
    for y in (-92, 68):
        o.append(line(P(20, y, 68), P(166, y, 68), ORANGE, 5))
    return ''.join(o)


def cover_proemy_v_krovle():
    ox, oy, sc = 696, 387, 1.55
    o = [plate(-199, -139, 0, 398, 247, ox=ox, oy=oy, s=sc)]
    o.append(box(-146, -105, 1, 292, 177, 42, False, ox, oy, sc))
    o.append(box(-146, -105, 103, 292, 177, 9, False, ox, oy, sc))
    o.append(box(-97, -69, 112, 112, 31, 8, True, ox, oy, sc))
    o.append(box(64, -51, 112, 43, 36, 20, True, ox, oy, sc))
    o.append(box(-33, 14, 112, 58, 28, 14, True, ox, oy, sc))
    P = lambda x, y, z: proj(x, y, z, ox, oy, sc)
    for x, y in ((-146, 72), (146, 72), (146, -105)):
        o.append(line(P(x,y,45), P(x,y,103), MUTED, 1.7, dash='6 5'))
    return ''.join(o)


SCENES = {
    'doki-sklada': cover_skladskie_doki,
    'betonnyy-pol-sklada': cover_skladskoy_pol,
    'temperaturnye-zony-sklada': cover_temperaturnye_zony,
    'rasshirenie-deystvuyushchego-sklada': cover_rasshirenie_sklada,
    'proemy-v-krovle-sklada': cover_proemy_v_krovle,

    'gpzu-gradostroitelnyy-plan': cover_gpzu,
    'razreshenie-na-vvod-v-ekspluataciyu': cover_vvod,
    'legalizaciya-samostroya': cover_samostroy,
    'inzhenernye-izyskaniya': cover_izyskaniya,
    'ekspertiza-proektnoy-dokumentacii': cover_ekspertiza,
    'tehnicheskie-usloviya-na-podklyuchenie': cover_tu,
    'rekonstrukciya-ili-kapremont': cover_rekonstrukciya,
    'prodlenie-razresheniya-na-stroitelstvo': cover_prodlenie,
    'posle-polucheniya-rns': cover_posle_rns,
    'pozharnye-trebovaniya-k-zdaniyu': cover_pozhar,
    'proektnaya-i-rabochaya-dokumentaciya': cover_stadii_dokumentacii,
    'tehnicheskiy-zakazchik': cover_tehzakazchik,
    'specialnye-tehnicheskie-usloviya': cover_stu,
    'obsledovanie-pered-rekonstrukciey': cover_obsledovanie,
    'zouit-na-uchastke': cover_zouit,
    'kak-izmenit-vri-uchastka': cover_vri,
    'proekt-organizacii-stroitelstva': cover_pos,
    'blagoustroystvo-i-parkovka': cover_parkovka,
    'stroitelnyy-kontrol-i-avtorskiy-nadzor': cover_stroykontrol,
    'energoeffektivnost-i-teplotehnika': cover_teplotehnika,
    'soglasovanie-arhitekturnogo-oblika': cover_oblik,
    'sanitarno-zashchitnaya-zona': cover_szz,
    'naruzhnye-inzhenernye-seti': cover_seti,
    'tehnicheskoe-zadanie-na-proektirovanie': cover_tz,
    'priaerodromnaya-territoriya': cover_pat,
    'kategoriya-zemel-i-perevod': cover_kategoriya,
    'stroitelstvo-na-arendovannom-uchastke': cover_arenda,
    'uvedomlenie-o-snose': cover_snos,
    'spozu-planirovochnaya-organizaciya-uchastka': cover_spozu,
    'etapy-stroitelstva-i-vvod-ocheredyami': cover_etapy,
    'otklonenie-ot-predelnyh-parametrov': cover_otklonenie,
    'smena-naznacheniya-zdaniya': cover_naznachenie,
    'konservaciya-obekta-stroitelstva': cover_konservaciya,
    'razdel-zdaniya-na-pomeshcheniya': cover_razdel,
    'prisvoenie-adresa-obektu': cover_adres,
    'tipovoy-ili-individualnyy-proekt': cover_tipovoy,
    'dostupnost-dlya-mgn': cover_mgn,
    'lifty-i-podemnoe-oborudovanie': cover_lift,
    'uvelichenie-moshchnosti-elektrosnabzheniya': cover_moshchnost,
    'ekologicheskie-razdely-proekta': cover_ekologiya,
    'servitut-i-dostup-k-uchastku': cover_servitut,
    'arhitekturnye-i-konstruktivnye-resheniya': cover_arkr,
    'vybor-tipa-fundamenta': cover_fundament,
    'naruzhnoe-protivopozharnoe-vodosnabzhenie': cover_pozhvoda,
    'molniezashchita-i-zazemlenie': cover_molniya,
    'razdel-i-obedinenie-uchastkov': cover_razdel,
    'livnevaya-kanalizaciya-uchastka': cover_livnevka,
    'primykanie-k-avtomobilnoy-doroge': cover_primykanie,
    'avtonomnye-inzhenernye-sistemy': cover_avtonom,
    'vynos-setey-iz-pyatna-zastroyki': cover_vynos,
    'antiterroristicheskaya-zashchishchennost': cover_antiterror,
    'protivopozharnye-rasstoyaniya': cover_razryv,
    'otstupy-ot-granic-uchastka': cover_otstupy,
    'uchastok-v-dvuh-zonah': cover_dve_zony,
    'tehplan-i-kadastrovyy-uchet': cover_tehplan,
    'krasnye-linii-i-zastroyka': cover_krasnye_linii,
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in SCENES.items():
        save(name, fn())
