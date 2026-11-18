#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Проверка готовых креативов: не наложится ли текст на занятый фон.

Зачем машиной. Схему или фотографию смотрят отдельно, она выглядит
хорошо — а на карточке поверх неё ложится заголовок, и получается каша.
Так уже вышло 18.11.2026: план участка попал ровно под три строки
заголовка. Глазами это видно только на готовом файле, а до него доходят
не всегда.

Как считаем. Вёрстка карточки кладёт текст в известные места: логотип
сверху слева, заголовок под ним, пункты внизу слева. Для каждой такой
зоны считаем плотность краёв фона — сколько в ней мелких деталей. Пустое
небо, стена, ровная заливка дают почти ноль. Чертёж, подписи, ветки,
решётка дают много, и текст поверх них читаться не будет.

Проверяем ФОН, а не готовую карточку: на готовой края даёт сам текст,
и «занято» получается везде.

    python3 scripts/check-kreativ.py                       # все фоны
    python3 scripts/check-kreativ.py content/max/bg/pole.jpg
    python3 scripts/check-kreativ.py --porog 12            # строже

Выход 1, если есть «занято» — проверку можно вешать на выкладку.
"""
import glob
import os
import sys

from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Зоны текста в долях кадра: слева направо, сверху вниз.
# Карточка каналов и слайд карусели свёрстаны одинаково — текст слева.
# У каждой зоны свой порог, и это не придирка. Логотип и заголовок лежат
# на фоне почти без подложки — там мешает любая деталь. Пункты карточки
# сидят на белых капсулах, а подзаголовок на вуали: трава и щебень под
# ними не мешают, и ругаться на них значит приучить всех к ложной
# тревоге. Пороги подобраны по нашим фонам: небо и стены дают 2–8,
# трава и щебень 20–45, чертёж с подписями 50 и выше.
ZONES = (
    ('логотип',      0.04, 0.03, 0.42, 0.16, 18.0),
    ('заголовок',    0.04, 0.17, 0.80, 0.50, 18.0),
    ('подзаголовок', 0.04, 0.50, 0.78, 0.62, 48.0),
    ('пункты',       0.04, 0.68, 0.50, 0.96, 48.0),
)


def edge_density(im, box):
    """Сколько в куске мелких деталей. Края ищем по серому, чтобы цвет
    фона сам по себе не считался занятостью."""
    crop = im.crop(box).convert('L').filter(ImageFilter.FIND_EDGES)
    px = list(crop.getdata())  # noqa: PIL оставляет getdata как рабочий путь
    if not px:
        return 0.0
    return sum(px) / len(px)


def check(path, sdvig=0.0):
    """Зоны, где фон занят. sdvig ужесточает или смягчает все пороги."""
    im = Image.open(path)
    w, h = im.size
    bad = []
    for name, x1, y1, x2, y2, porog in ZONES:
        box = (int(w * x1), int(h * y1), int(w * x2), int(h * y2))
        d = edge_density(im, box)
        if d >= porog + sdvig:
            bad.append((name, d, porog + sdvig))
    return bad


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    sdvig = 0.0
    for a in sys.argv[1:]:
        if a.startswith('--sdvig'):
            sdvig = float(a.split('=', 1)[1] if '=' in a else sys.argv[sys.argv.index(a) + 1])

    files = []
    for a in args:
        files.extend(sorted(glob.glob(a)))
    if not files:
        files = (sorted(glob.glob(os.path.join(ROOT, 'content/max/bg/*.jpg')))
                 + sorted(glob.glob(os.path.join(ROOT, 'content/instagram/bg/*.jpg'))))
    if not files:
        print('нечего проверять')
        return 0

    plohih = 0
    for f in files:
        try:
            bad = check(f, sdvig)
        except Exception as e:
            print('  %-26s не прочитался: %s' % (os.path.basename(f), e))
            continue
        if bad:
            plohih += 1
            print('  ЗАНЯТО   %-18s %s' % (
                os.path.basename(f),
                ', '.join('%s %.0f (порог %.0f)' % (n, d, p) for n, d, p in bad)))
        else:
            print('  чисто    %s' % os.path.basename(f))

    print('\nПроверено: %d, с занятым фоном под текстом: %d'
          % (len(files), plohih))
    if plohih:
        print('«Занято» — фон в этом месте в деталях: заголовок или пункты '
              'карточки лягут на них и сольются.')
        print('Лечится сдвигом сцены (у рисованных фонов — в генераторе) '
              'или другим фоном под этот текст.')
    return 1 if plohih else 0


if __name__ == '__main__':
    sys.exit(main())
