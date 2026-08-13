#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Обложка-заглушка для карточки кейса, пока нет фотографий объекта.

Рисует изометрическую сцену в стиле обложек статей (тот же фон с чертёжной
сеткой и та же палитра), но в пропорциях превью кейсов — 900x675.
Примитивы переиспользуются из scripts/gen-article-covers.py.

Запуск:  python3 scripts/gen-case-cover.py
"""

import importlib.util
import os

BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BASE)

spec = importlib.util.spec_from_file_location('covers', os.path.join(BASE, 'gen-article-covers.py'))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)

# формат превью кейсов и каталог назначения
c.W, c.H = 900, 675
c.OUT = os.path.join(ROOT, 'public', 'assets', 'cases', 'c6')

GLASS_T = '#dfe5f1'
GLASS_L = '#b9c3da'
GLASS_R = '#9fabc6'


def face_y(x0, y0, z0, w, h, ox, oy, s, fill):
    """Прямоугольник на грани здания, обращённой влево-вниз (y = const)."""
    P = lambda a, z: c.proj(a, y0, z, ox, oy, s)
    return c.poly([P(x0, z0), P(x0 + w, z0), P(x0 + w, z0 + h), P(x0, z0 + h)],
                  fill, c.STROKE, 0.9)


def cover_horugvino():
    """Двухэтажное вспомогательное здание на участке, объект введён в эксплуатацию."""
    ox, oy, s = 424, 372, 1.34
    o = []

    # участок с разбивочной сеткой
    o.append(c.plate(-118, -118, 0, 236, 236, '#f2f3f7', c.STROKE, 1.4, ox, oy, s))
    for i in range(-118, 119, 29):
        o.append(c.line(c.proj(i, -118, 0, ox, oy, s), c.proj(i, 118, 0, ox, oy, s), '#d4d9e6', 1, opacity=0.9))
        o.append(c.line(c.proj(-118, i, 0, ox, oy, s), c.proj(118, i, 0, ox, oy, s), '#d4d9e6', 1, opacity=0.9))
    o.append(c.iso_dash_rect(-118, -118, 0.4, 236, 236, c.ORANGE, 2.8, '13 9', ox, oy, s))

    # отмостка по периметру здания
    o.append(c.plate(-82, -66, 0.6, 164, 132, '#e9ecf3', c.STROKE, 1.2, ox, oy, s))

    # первый этаж
    o.append(c.box(-74, -58, 1, 148, 116, 44, ox=ox, oy=oy, s=s))
    o.append(c.box(-75, -59, 15, 150, 118, 17, ox=ox, oy=oy, s=s,
                   top=GLASS_T, left=GLASS_L, right=GLASS_R, sw=0.9))

    # второй этаж
    o.append(c.box(-74, -58, 45, 148, 116, 42, ox=ox, oy=oy, s=s))
    o.append(c.box(-75, -59, 58, 150, 118, 17, ox=ox, oy=oy, s=s,
                   top=GLASS_T, left=GLASS_L, right=GLASS_R, sw=0.9))

    # парапет кровли
    o.append(c.box(-76, -60, 87, 152, 120, 6, ox=ox, oy=oy, s=s, sw=1.0))
    # вентиляционный блок на кровле
    o.append(c.box(14, -30, 93, 36, 30, 13, ox=ox, oy=oy, s=s, sw=0.9))

    # входная группа со стороны фасада: крыльцо, дверной проём и козырёк
    o.append(c.plate(-34, 58, 1.2, 48, 24, '#e2e6ef', c.STROKE, 1.1, ox, oy, s))
    o.append(face_y(-22, 58.2, 1.5, 26, 26, ox, oy, s, '#8e99b3'))
    o.append(c.box(-32, 58, 28, 44, 13, 4, o=True, ox=ox, oy=oy, s=s, sw=0.9))

    # печать «объект введён в эксплуатацию»
    o.append(c.check_badge(730, 164, 56))

    return ''.join(o)


if __name__ == '__main__':
    os.makedirs(c.OUT, exist_ok=True)
    c.save('preview', cover_horugvino())
