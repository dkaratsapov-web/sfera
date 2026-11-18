#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Фон «две площади одного здания» — разрез склада с антресолью.

Пост рассказывает, как площадь по проекту и площадь в техническом плане
разошлись на антресоли. Фотография склада этого не показывает: снаружи
здание одно и то же. Разрез показывает — видно ярус, из-за которого
получаются две разные цифры на один и тот же бетон.

Рисуем вёрсткой, а не генератором картинок: кириллические подписи
модель пишет абракадаброй, а здесь каждая цифра должна читаться.

    python3 scripts/gen-bg-obmer.py
    → content/max/bg/obmer.jpg
"""
import os
import sys
import glob
import base64
import io

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'content', 'max', 'bg', 'obmer.jpg')
SIZE = (1200, 1200)


def _chrome():
    """Путь к Chromium — общий для всех генераторов (scripts/browser.py)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from browser import chrome
    return chrome()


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
    if not best:
        return ''
    return 'data:font/woff2;base64,%s' % base64.b64encode(io.open(best, 'rb').read()).decode()


HTML = """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
@font-face{font-family:'Manrope';src:url('%(font)s') format('woff2');font-weight:200 800}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Manrope','DejaVu Sans',sans-serif}
.c{position:relative;width:%(w)dpx;height:%(h)dpx;background:#eef0f4;overflow:hidden}
.grid{position:absolute;inset:0;background-image:
  linear-gradient(rgba(42,47,58,.07) 1px,transparent 1px),
  linear-gradient(90deg,rgba(42,47,58,.07) 1px,transparent 1px);background-size:48px 48px}
.grid2{position:absolute;inset:0;background-image:
  linear-gradient(rgba(42,47,58,.045) 1px,transparent 1px),
  linear-gradient(90deg,rgba(42,47,58,.045) 1px,transparent 1px);background-size:12px 12px}
svg{position:absolute;inset:0;width:100%%;height:100%%}
.shell{fill:#f7f8fa;stroke:#2a2f3a;stroke-width:4}
.floor{fill:#dfe3ea;stroke:#2a2f3a;stroke-width:3}
.mez{fill:rgba(255,90,31,.16);stroke:#ff5a1f;stroke-width:3.4}
.col{stroke:#9aa2b1;stroke-width:2.6}
.lbl{fill:#2a2f3a;font-weight:800;letter-spacing:.05em}
.lbl--mute{fill:#69707e;font-weight:700}
.note{fill:#cc3c08;font-weight:800;letter-spacing:.03em}
.dim{stroke:#9aa2b1;stroke-width:1.6;fill:none}
.num{fill:#2a2f3a;font-weight:800}
.num--hot{fill:#cc3c08;font-weight:800}
.rule{stroke:#c8cedb;stroke-width:1.6}
</style></head><body><div class="c">
  <div class="grid2"></div><div class="grid"></div>
  <svg viewBox="0 0 600 600"><g transform="translate(0,-10)">
    <!-- разрез здания: правая нижняя четверть кадра. Верх занят заголовком,
         левый низ — пунктами карточки. -->
    <rect class="shell" x="300" y="306" width="268" height="146"/>
    <rect class="floor" x="300" y="434" width="268" height="18"/>
    <!-- антресоль: тот самый ярус, из-за которого цифры разошлись -->
    <rect class="mez" x="306" y="368" width="144" height="14"/>
    <text class="note" x="378" y="360" text-anchor="middle" font-size="12">АНТРЕСОЛЬ</text>
    <path class="col" d="M330 382 L330 434 M390 382 L390 434 M444 382 L444 434"/>
    <!-- габарит здания -->
    <path class="dim" d="M300 472 L568 472 M300 464 L300 480 M568 464 L568 480"/>
    <text class="lbl--mute" x="568" y="496" text-anchor="end" font-size="11">УСЛОВНЫЙ ПРИМЕР</text>
    <!-- две цифры на один и тот же бетон -->
    <text class="lbl--mute" x="300" y="530" font-size="11">ПО ПРОЕКТУ</text>
    <text class="num" x="568" y="534" text-anchor="end" font-size="17">4 200 м²</text>
    <path class="rule" d="M300 550 L568 550"/>
    <text class="lbl--mute" x="300" y="576" font-size="11">В ТЕХПЛАНЕ</text>
    <text class="num--hot" x="568" y="580" text-anchor="end" font-size="17">4 386 м²</text>
  </g></svg>
</div></body></html>"""


def main():
    html = HTML % {'font': font_uri(), 'w': SIZE[0], 'h': SIZE[1]}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=_chrome(), args=['--no-sandbox'])
        page = b.new_page(viewport={'width': SIZE[0], 'height': SIZE[1]}, device_scale_factor=1)
        page.set_content(html)
        page.wait_for_timeout(350)
        page.screenshot(path=OUT, type='jpeg', quality=92)
        b.close()
    print('готово: %s' % OUT)


if __name__ == '__main__':
    main()
