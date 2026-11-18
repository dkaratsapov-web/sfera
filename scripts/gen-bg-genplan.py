#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Фон «генплан с пожарным запасом воды» — своя схема, а не фотография.

Пост говорит, что две ёмкости, насосная и подъезд к ним съедают место на
участке. Фотография площадки этого не показывает: на ней просто щебень.
Схема показывает — видно пятно здания, проезды и отдельно выделенный
кусок, который уходит под запас воды.

Рисуем вёрсткой по той же причине, что и чертёж: кириллицу генератор
картинок пишет абракадаброй, а здесь каждая подпись должна читаться.

    python3 scripts/gen-bg-genplan.py
    → content/max/bg/genplan.jpg
"""
import os
import sys
import glob
import base64
import io

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'content', 'max', 'bg', 'genplan.jpg')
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
/* Подложка — миллиметровка: генплан всегда лежит на сетке. */
.grid{position:absolute;inset:0;background-image:
  linear-gradient(rgba(42,47,58,.07) 1px,transparent 1px),
  linear-gradient(90deg,rgba(42,47,58,.07) 1px,transparent 1px);background-size:48px 48px}
.grid2{position:absolute;inset:0;background-image:
  linear-gradient(rgba(42,47,58,.045) 1px,transparent 1px),
  linear-gradient(90deg,rgba(42,47,58,.045) 1px,transparent 1px);background-size:12px 12px}
svg{position:absolute;inset:0;width:100%%;height:100%%}
.lot{fill:#f7f8fa;stroke:#2a2f3a;stroke-width:3;stroke-dasharray:14 7}
.bld{fill:#dfe3ea;stroke:#2a2f3a;stroke-width:4}
.road{fill:#e6e9ef;stroke:#9aa2b1;stroke-width:2}
.hatch{fill:rgba(255,90,31,.14);stroke:#ff5a1f;stroke-width:3}
.tank{fill:#fff;stroke:#ff5a1f;stroke-width:4}
.pump{fill:#fff;stroke:#ff5a1f;stroke-width:3.4}
.lbl{fill:#2a2f3a;font-weight:800;letter-spacing:.05em}
.lbl--mute{fill:#79818f;font-weight:700}
.note{fill:#ff5a1f;font-weight:800;letter-spacing:.03em}
.dim{stroke:#9aa2b1;stroke-width:1.6;fill:none}
</style></head><body><div class="c">
  <div class="grid2"></div><div class="grid"></div>
  <svg viewBox="0 0 600 600">
    <!-- участок: правая нижняя четверть кадра. Верх занят заголовком,
         левый низ — пунктами карточки. -->
    <rect class="lot" x="300" y="300" width="272" height="252"/>
    <rect class="road" x="300" y="566" width="272" height="26"/>
    <text class="lbl--mute" x="436" y="584" text-anchor="middle" font-size="12">ДОРОГА</text>
    <!-- то, что посчитали -->
    <rect class="bld" x="318" y="322" width="148" height="92"/>
    <text class="lbl" x="392" y="362" text-anchor="middle" font-size="15">СКЛАД</text>
    <text class="lbl--mute" x="392" y="382" text-anchor="middle" font-size="11">как считали</text>
    <rect class="road" x="318" y="424" width="148" height="78"/>
    <text class="lbl--mute" x="392" y="458" text-anchor="middle" font-size="11">ПЛОЩАДКА</text>
    <text class="lbl--mute" x="392" y="474" text-anchor="middle" font-size="11">ПОД ФУРЫ</text>
    <!-- то, что всплывает -->
    <rect class="hatch" x="480" y="322" width="72" height="180"/>
    <circle class="tank" cx="516" cy="356" r="22"/>
    <circle class="tank" cx="516" cy="408" r="22"/>
    <rect class="pump" x="498" y="440" width="36" height="26"/>
    <text class="lbl" x="516" y="360" text-anchor="middle" font-size="10">ЗАПАС</text>
    <text class="lbl" x="516" y="412" text-anchor="middle" font-size="10">ВОДЫ</text>
    <text class="lbl--mute" x="516" y="482" text-anchor="middle" font-size="9">НАСОСНАЯ</text>
    <!-- сколько участка уходит под узел -->
    <path class="dim" d="M480 312 L552 312 M480 304 L480 320 M552 304 L552 320"/>
    <text class="note" x="516" y="296" text-anchor="middle" font-size="11">ТОЖЕ УЧАСТОК</text>
    <path class="dim" d="M516 502 L516 566" stroke-dasharray="7 5"/>
    <text class="note" x="516" y="528" text-anchor="middle" font-size="10">ПОДЪЕЗД</text>
  </svg>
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
