#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Сцены Higgsfield для статей Дзена: обложка и фото внутрь статьи.

Промпты лежат в content/dzen/creatives.json, у статьи поля scene_cover и
scene_inside. Сцена рисуется без единой надписи: модель пишет кириллицу
абракадаброй, поэтому весь текст обложки потом ставит вёрстка
(scripts/gen-dzen-creatives.py). Обложку рисуем только для согласованной
статьи — правило из CLAUDE.md, — поэтому статьи перечисляются явно.

    python3 scripts/gen-dzen-scenes.py 37 38 39      # только эти статьи
    python3 scripts/gen-dzen-scenes.py 37 --force     # перерисовать
    → content/dzen/scenes/<slug>-cover.jpg, <slug>-photo.jpg

Модель — nano_banana_2, переопределяется переменной SFERA_HF_MODEL.
"""
import io
import json
import os
import re
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'dzen', 'creatives.json')
OUT = os.path.join(ROOT, 'content', 'dzen', 'scenes')
HF = os.environ.get('SFERA_HF', '/opt/node22/bin/higgsfield')
MODEL = os.environ.get('SFERA_HF_MODEL', 'nano_banana_2')

# Общая приписка к каждому промпту: то, что ломало прошлые сцены.
TAIL = (' Photorealistic, natural light, Central Russia (Moscow region), late autumn. '
        'Absolutely no text, letters, numbers, signs, logos or watermarks anywhere in the frame.')


def run(prompt):
    cmd = [HF, 'generate', 'create', MODEL, '--prompt', prompt + TAIL,
           '--aspect-ratio', '16:9', '--wait', '--wait-timeout', '10m']
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
    out = r.stdout + r.stderr
    urls = re.findall(r'https://[^\s"\']+?\.(?:png|jpe?g|webp)(?:\?[^\s"\']*)?', out)
    if r.returncode != 0 or not urls:
        raise RuntimeError(out.strip()[-600:])
    return urls[0]


def save(url, path):
    from PIL import Image
    raw = urllib.request.urlopen(url, timeout=120).read()
    Image.open(io.BytesIO(raw)).convert('RGB').save(path, quality=92)


def main():
    nums = [a for a in sys.argv[1:] if a.isdigit()]
    force = '--force' in sys.argv
    if not nums:
        sys.exit('Перечислите номера согласованных статей: обложки рисуются только для них.')
    os.makedirs(OUT, exist_ok=True)
    data = json.load(io.open(SRC, encoding='utf-8'))
    failed = 0
    for art in data:
        slug = art['slug']
        if slug.split('-')[0] not in nums:
            continue
        for field, suffix in (('scene_cover', 'cover'), ('scene_inside', 'photo')):
            prompt = art.get(field)
            path = os.path.join(OUT, '%s-%s.jpg' % (slug, suffix))
            if not prompt:
                print('  %-40s нет поля %s' % (slug, field))
                continue
            if os.path.exists(path) and not force:
                print('  %-40s %s уже есть' % (slug, suffix))
                continue
            try:
                save(run(prompt), path)
                print('  %-40s %s готово' % (slug, suffix))
            except Exception as e:
                failed += 1
                print('  %-40s %s ОШИБКА: %s' % (slug, suffix, e))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
