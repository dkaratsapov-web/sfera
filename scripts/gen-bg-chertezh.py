#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Фон «чертёж с правками» — свой, с русскими подписями.

Зачем свой. Сгенерированная сцена чертежа выглядит убедительно ровно до
того момента, когда читатель разбирает надписи: там английские STOCK ROOM
и CHECK DIM. На картинке российской проектной компании это бросается в
глаза сразу. Кириллицу генератор пишет ещё хуже — буквы похожи на буквы,
а слов нет.

Поэтому план рисуется вёрсткой: помещения, размеры, штамп и пометки
архитектора — всё настоящими словами. Заодно он показывает ровно то, о
чём пост: правки по ходу работы.

    python3 scripts/gen-bg-chertezh.py
    → content/instagram/bg/chertezh.jpg
"""
import os, io, base64, glob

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
OUT = os.path.join(ROOT, 'content', 'instagram', 'bg', 'chertezh.jpg')
CHROME = _chrome()
SIZE = (1856, 2304)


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


ROOMS = [
    # x, y, w, h, подпись, площадь
    (40, 40, 300, 250, 'ТОРГОВЫЙ ЗАЛ', '740 м²'),
    (340, 40, 190, 150, 'КАФЕ', '96 м²'),
    (530, 40, 150, 150, 'САНУЗЛЫ', ''),
    (340, 190, 340, 100, 'ГАЛЕРЕЯ', ''),
    (40, 290, 200, 170, 'МАГАЗИН 1', '680 м²'),
    (240, 290, 200, 170, 'МАГАЗИН 2', '720 м²'),
    (440, 290, 240, 170, 'СКЛАД И ЗАГРУЗКА', ''),
]

HTML = """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
@font-face{font-family:'Manrope';src:url('%(font)s') format('woff2');font-weight:200 800}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Manrope','DejaVu Sans',sans-serif}
.c{position:relative;width:%(w)dpx;height:%(h)dpx;overflow:hidden;
  background:linear-gradient(160deg,#cfc7bb,#b9ae9f 55%%,#a99d8d)}
/* Стол: тёплая деревянная подложка, чтобы лист читался как лист. */
.desk{position:absolute;inset:0;background:
  repeating-linear-gradient(97deg,rgba(0,0,0,.05) 0 3px,rgba(255,255,255,.03) 3px 9px)}
.sheet{position:absolute;background:#fbfbf9;box-shadow:0 40px 90px rgba(0,0,0,.33)}
.sheet--back{left:7%%;top:30%%;width:86%%;height:50%%;transform:rotate(-2.4deg);background:#f3f2ee}
.sheet--mid{left:4%%;top:38%%;width:88%%;height:52%%;transform:rotate(1.4deg);background:#f7f6f2}
.sheet--main{left:6%%;top:44%%;width:84%%;height:52%%;transform:rotate(-.8deg);padding:40px}
svg{width:100%%;height:100%%;display:block}
.plan .wall{fill:none;stroke:#2a2f3a;stroke-width:7}
.plan .inner{fill:none;stroke:#2a2f3a;stroke-width:3.4}
.plan .thin{fill:none;stroke:#7b8291;stroke-width:1.4}
.plan .hatch{fill:rgba(42,47,58,.045)}
.plan text{font-family:'Manrope',sans-serif;fill:#2a2f3a;font-weight:800;letter-spacing:.06em}
.plan .sq{fill:#6b7280;font-weight:700;letter-spacing:.02em}
.plan .dim{fill:#7b8291;font-weight:700;letter-spacing:.04em}
/* Пометки архитектора — оранжевым, от руки: именно они делают чертёж
   рабочим, а не парадным. */
.mark{fill:none;stroke:#ff5a1f;stroke-width:3.4;stroke-linecap:round}
.mark--thick{stroke-width:4.6}
.note{font-family:'Manrope',sans-serif;fill:#ff5a1f;font-weight:800;letter-spacing:.03em}
.stamp{position:absolute;right:46px;bottom:46px;border:3px solid #2a2f3a;padding:14px 22px;
  background:#fbfbf9}
.stamp b{display:block;font-size:26px;font-weight:800;letter-spacing:.04em;color:#2a2f3a}
.stamp span{display:block;font-size:17px;font-weight:700;color:#6b7280;margin-top:5px;
  letter-spacing:.06em}
.pencil{position:absolute;right:6%%;top:80%%;width:420px;height:26px;border-radius:13px;
  background:linear-gradient(180deg,#f0b23a,#d08f1c);transform:rotate(-24deg);
  box-shadow:0 16px 30px rgba(0,0,0,.25)}
.pencil:after{content:'';position:absolute;right:-30px;top:0;border:13px solid transparent;
  border-left:32px solid #f3ddb5}
.ruler{position:absolute;right:2%%;top:72%%;width:560px;height:66px;border-radius:8px;
  background:linear-gradient(180deg,rgba(236,238,241,.95),rgba(206,210,217,.95));
  transform:rotate(-24deg);box-shadow:0 18px 34px rgba(0,0,0,.22);overflow:hidden}
.ruler i{position:absolute;top:0;width:2px;height:20px;background:rgba(60,66,78,.5)}
</style></head><body><div class="c">
  <div class="desk"></div>
  <div class="sheet sheet--back"></div>
  <div class="sheet sheet--mid"></div>
  <div class="sheet sheet--main">
    <svg class="plan" viewBox="0 0 720 500" preserveAspectRatio="xMidYMid meet">
      %(rooms)s
      <!-- наружный контур -->
      <rect class="wall" x="40" y="40" width="640" height="420"/>
      <!-- размерные линии -->
      <line class="thin" x1="40" y1="486" x2="680" y2="486"/>
      <line class="thin" x1="40" y1="478" x2="40" y2="494"/>
      <line class="thin" x1="680" y1="478" x2="680" y2="494"/>
      <text class="dim" x="360" y="481" text-anchor="middle" font-size="13">64 000</text>
      <line class="thin" x1="16" y1="40" x2="16" y2="460"/>
      <text class="dim" x="13" y="250" text-anchor="middle" font-size="13"
        transform="rotate(-90 13 250)">42 000</text>
      <!-- пометки по ходу работы: каждая у своего помещения и внутри листа -->
      <ellipse class="mark mark--thick" cx="434" cy="98" rx="72" ry="40"/>
      <path class="mark" d="M372 104 L250 86"/>
      <text class="note" x="62" y="80" font-size="15">ОКНО ВЫДАЧИ ДЛЯ АВТО</text>
      <path class="mark" d="M596 196 q34 26 6 56"/>
      <text class="note" x="420" y="268" font-size="15">ЛЕСТНИЦУ ПЕРЕНЕСТИ</text>
      <ellipse class="mark" cx="240" cy="375" rx="108" ry="54"/>
      <text class="note" x="300" y="448" font-size="15">650–800 м² КАЖДОМУ</text>
      <path class="mark" d="M120 258 q70 -16 140 0"/>
      <text class="note" x="110" y="248" font-size="15">ШАГ КОЛОНН 12 М</text>
    </svg>
    <div class="stamp"><b>ТОРГОВЫЙ ЦЕНТР</b>
      <span>ПЛАН 1 ЭТАЖА · КОНЦЕПЦИЯ 06</span></div>
  </div>
  <div class="ruler">%(ticks)s</div>
  <div class="pencil"></div>
</div></body></html>"""


def main():
    rooms = ''
    for x, y, w, h, name, sq in ROOMS:
        rooms += '<rect class="hatch" x="%d" y="%d" width="%d" height="%d"/>' % (x, y, w, h)
        rooms += '<rect class="inner" x="%d" y="%d" width="%d" height="%d"/>' % (x, y, w, h)
        rooms += ('<text x="%d" y="%d" text-anchor="middle" font-size="14">%s</text>'
                  % (x + w // 2, y + h // 2, name))
        if sq:
            rooms += ('<text class="sq" x="%d" y="%d" text-anchor="middle" font-size="12">%s</text>'
                      % (x + w // 2, y + h // 2 + 20, sq))
    ticks = ''.join('<i style="left:%dpx"></i>' % (14 + i * 26) for i in range(21))
    html = HTML % {'font': font_uri(), 'w': SIZE[0], 'h': SIZE[1],
                   'rooms': rooms, 'ticks': ticks}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        page = b.new_page(viewport={'width': SIZE[0], 'height': SIZE[1]}, device_scale_factor=1)
        page.set_content(html)
        page.wait_for_timeout(400)
        page.screenshot(path=OUT, type='jpeg', quality=92)
        b.close()
    print('готово: %s' % OUT)


if __name__ == '__main__':
    main()
