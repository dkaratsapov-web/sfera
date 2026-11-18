#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Снимки для кейса: сайт в рамке макбука и айфона, бот и расчёт — в айфоне.

Берутся не с макетов, а с живой сборки: поднимается локальный сервер
над out/, страницы снимаются как есть. Так в кейс не попадёт то, чего
на сайте нет.

Чат бота — единственное, что рисуется: снять его из мессенджера нечем,
поэтому экран собирается из настоящих текстов бота. В подписи к снимку
это сказано прямо.

Запуск: python3 scripts/gen-case-shots.py
Зависимости: playwright + Chromium (как у прочих генераторов).
"""

import base64
import html
import os
import socket
import subprocess
import time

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
SITE = os.path.join(ROOT, 'out')
OUT = os.path.join(ROOT, 'build', 'case')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')
E = lambda s: html.escape(str(s))

PHONE = {'width': 390, 'height': 844}
DESK = {'width': 1440, 'height': 900}

# Что снимаем: адрес, имя файла, устройство, подпись под картинкой.
SHOTS = [
    ('/', 'glavnaya-desktop', 'desk', 'Главная страница'),
    ('/', 'glavnaya-phone', 'phone', 'Главная на телефоне'),
    ('/proektirovanie/sklada/', 'proektirovanie-sklada', 'desk',
     'Страница направления: проектирование склада'),
    ('/razreshenie-na-stroitelstvo/sklada/', 'rns-sklada', 'desk',
     'Парная страница: разрешение на строительство склада'),
    ('/uslugi/', 'uslugi', 'desk', 'Раздел отдельных процедур'),
    ('/articles/', 'articles', 'desk', 'Статьи'),
    ('/kalkulyator-byudzheta/', 'kalkulyator', 'desk', 'Калькулятор бюджета объекта'),
    ('/max/', 'raschet-phone', 'phone', 'Расчёт, который бот выдаёт за подписку'),
]


def data_uri(path, mime='image/png'):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def free_port(start=8311):
    for p in range(start, start + 40):
        s = socket.socket()
        try:
            s.bind(('127.0.0.1', p))
            s.close()
            return p
        except OSError:
            s.close()
    raise RuntimeError('не нашёл свободный порт')


BASE_CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{font:400 15px/1.5 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;background:#eef0f6}
.stage{padding:40px;display:flex;justify-content:center;background:
  radial-gradient(1200px 500px at 50% -10%,#ffe9df 0%,#eef0f6 60%)}
"""

MAC = """
.mac{width:1180px}
.win{border-radius:14px;overflow:hidden;background:#fff;
  box-shadow:0 40px 90px -40px rgba(17,22,58,.55),0 2px 6px rgba(17,22,58,.08)}
.bar{height:38px;background:#e8eaf0;border-bottom:1px solid #d9dce6;display:flex;align-items:center;
  padding:0 14px;gap:8px}
.bar i{width:12px;height:12px;border-radius:50%;display:block}
.bar .r{background:#ff5f57}.bar .y{background:#febc2e}.bar .g{background:#28c840}
.bar .url{flex:1;margin:0 10px;background:#fff;border-radius:7px;height:24px;display:flex;align-items:center;
  justify-content:center;font-size:12.5px;color:#6b7280;border:1px solid #dfe2ec}
.win img{width:100%;display:block}
.foot{width:1180px;margin:14px auto 0;text-align:center;font-size:14px;color:#5c6374}
"""

IPH = """
.iph{width:430px}
.body{border-radius:54px;background:#0d0f1a;padding:11px;
  box-shadow:0 40px 90px -40px rgba(17,22,58,.6)}
.scr{border-radius:44px;overflow:hidden;background:#000;position:relative}
.scr img{width:100%;display:block}
.island{position:absolute;top:12px;left:50%;transform:translateX(-50%);width:118px;height:33px;
  background:#000;border-radius:20px;z-index:2}
.foot{width:430px;margin:14px auto 0;text-align:center;font-size:14px;color:#5c6374}
"""


def frame_html(kind, img_uri, caption, url=''):
    if kind == 'desk':
        inner = """<div class="mac"><div class="win">
            <div class="bar"><i class="r"></i><i class="y"></i><i class="g"></i>
              <span class="url">%s</span></div>
            <img src="%s" alt=""></div>
            <p class="foot">%s</p></div>""" % (E(url), img_uri, E(caption))
        css = MAC
    else:
        inner = """<div class="iph"><div class="body"><div class="scr">
            <span class="island"></span><img src="%s" alt=""></div></div>
            <p class="foot">%s</p></div>""" % (img_uri, E(caption))
        css = IPH
    return ('<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s%s</style></head>'
            '<body><div class="stage">%s</div></body></html>' % (BASE_CSS, css, inner))


BOT_CSS = """
.iph{width:430px}
.body{border-radius:54px;background:#0d0f1a;padding:11px;box-shadow:0 40px 90px -40px rgba(17,22,58,.6)}
.scr{border-radius:44px;overflow:hidden;background:#171a24;position:relative;min-height:860px;
  display:flex;flex-direction:column}
.island{position:absolute;top:12px;left:50%;transform:translateX(-50%);width:118px;height:33px;
  background:#000;border-radius:20px;z-index:3}
.top{background:#6e5bff;color:#fff;padding:52px 20px 14px;display:flex;align-items:center;gap:12px}
.top .ava{width:40px;height:40px;border-radius:50%;background:#fff;display:flex;align-items:center;
  justify-content:center;flex:0 0 40px}
.top .ava img{width:24px;height:24px}
.top b{font-size:16.5px;font-weight:800;display:block;line-height:1.2}
.top span{font-size:12.5px;opacity:.8}
.chat{flex:1;padding:18px 16px;display:flex;flex-direction:column;gap:10px;
  background:#171a24}
.msg{background:#252a38;color:#e9ecf5;border-radius:18px;padding:14px 16px;font-size:14.5px;line-height:1.5;
  max-width:92%}
.msg b{color:#fff}
.msg ol{margin:8px 0 0 18px;display:flex;flex-direction:column;gap:3px}
.btn{background:#2f3650;color:#fff;border-radius:14px;padding:13px;text-align:center;font-size:14.5px;
  font-weight:700;max-width:92%}
.btn.go{background:#6e5bff}
.time{font-size:11px;color:#8b91a6;text-align:right;margin-top:4px}
.bottom{background:#1d212c;border-top:1px solid #2a2f3d;padding:14px 18px;color:#6f7689;font-size:14px}
.foot{width:430px;margin:14px auto 0;text-align:center;font-size:14px;color:#5c6374}
"""


def bot_html(logo_uri):
    """Экран бота из настоящих текстов: приветствие, кнопка и выдача расчёта."""
    return ('<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>%s%s</style></head><body>'
            '<div class="stage"><div class="iph"><div class="body"><div class="scr">'
            '<span class="island"></span>'
            '<div class="top"><span class="ava"><img src="%s" alt=""></span>'
            '<span><b>Проектная компания Сфера</b><span>бот</span></span></div>'
            '<div class="chat">'
            '<div class="msg">Здравствуйте! 👋<br><br>'
            '«Бюджет объекта: расчёт по статьям» — считает склад, магазин или производство '
            'по статьям затрат: коробка, пол под нагрузку, площадка, сети, документы.<br><br>'
            '<b>Как получить:</b><ol>'
            '<li>Нажмите кнопку «Открыть калькулятор»</li>'
            '<li>Подпишитесь на наш канал</li>'
            '<li>Калькулятор придёт сюда сам</li>'
            '<li>Посчитайте свой проект</li>'
            '<li>Сохраните расчёт в PDF</li></ol>'
            '<div class="time">11:04</div></div>'
            '<div class="btn">Открыть калькулятор</div>'
            '<div class="msg">Готово! «Бюджет объекта: расчёт по статьям» — по кнопке ниже.<br><br>'
            'Цифры подставляете свои: площадь, тип объекта, регион. В конце расчёт можно '
            'сохранить или прислать нам на проверку.<div class="time">11:06</div></div>'
            '<div class="btn go">Открыть расчёт</div>'
            '</div><div class="bottom">Сообщение</div>'
            '</div></div><p class="foot">Бот выдаёт расчёт после подписки на канал</p>'
            '</div></div></body></html>' % (BASE_CSS, BOT_CSS, logo_uri))


def main():
    os.makedirs(OUT, exist_ok=True)
    port = free_port()
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(port)], cwd=SITE,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    made = []
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path=CHROME)
            raw = os.path.join(OUT, '_raw')
            os.makedirs(raw, exist_ok=True)

            for path, name, kind, caption in SHOTS:
                vp = DESK if kind == 'desk' else PHONE
                pg = br.new_page(viewport=vp, device_scale_factor=2)
                # Согласие на куки проставляем заранее: плашка закрывает треть
                # первого экрана, а в кейсе нужен сайт, а не предупреждение.
                pg.add_init_script("try{localStorage.setItem('cookie_ok','1')}catch(e){}")
                pg.goto('http://127.0.0.1:%d%s' % (port, path), wait_until='networkidle')
                pg.wait_for_timeout(700)
                # Снимаем первый экран, а не всю страницу: в рамке устройства
                # десятиметровый скриншот выглядит нечитаемой лентой.
                shot = os.path.join(raw, name + '.png')
                pg.screenshot(path=shot)
                pg.close()

                fr = br.new_page(viewport={'width': 1280 if kind == 'desk' else 520, 'height': 1200},
                                 device_scale_factor=2)
                fr.set_content(frame_html(kind, data_uri(shot), caption,
                                          'проектирование-под-ключ.рф' + path), wait_until='load')
                fr.wait_for_timeout(200)
                dst = os.path.join(OUT, name + '.png')
                fr.locator('.stage').screenshot(path=dst)
                fr.close()
                made.append((name, caption))
                print('  снято %s' % name)

            pg = br.new_page(viewport={'width': 520, 'height': 1200}, device_scale_factor=2)
            pg.set_content(bot_html(data_uri(LOGO)), wait_until='load')
            pg.wait_for_timeout(200)
            pg.locator('.stage').screenshot(path=os.path.join(OUT, 'bot-phone.png'))
            pg.close()
            made.append(('bot-phone', 'Бот в мессенджере'))
            print('  снято bot-phone')
            br.close()
    finally:
        srv.terminate()

    print('Готово: %d снимков в %s' % (len(made), OUT))


if __name__ == '__main__':
    main()
