#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Сборка PDF с контент-планом по трём направлениям: сайт, Дзен, VC.

Темы берутся из этого файла (правятся прямо здесь), даты считаются от START:
Дзен публикуется ежедневно, VC — только по будням, сайт — по своему графику.

Запуск:  python3 scripts/gen-content-plan-pdf.py
Зависимости: Chromium; шрифт Manrope из сборки Next.js (нужен `npm run build`).
"""

import base64
import datetime
import glob
import html
import os
import subprocess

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
OUT_DIR = os.path.join(ROOT, 'build')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')

START = datetime.date(2026, 8, 13)   # первый день публикаций
DOW = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

# --------------------------------------------------------------------------- данные

DZEN = [
    ('Купил участок под магазин, а строить нельзя', 'история + разбор ошибки с ВРИ', 'Анализ участка', 'ready'),
    ('7 причин, по которым отказывают в разрешении', 'список из практики', 'Как получить РНС', 'ready'),
    ('ГПЗУ простыми словами', 'объяснялка: что решает документ', 'ГПЗУ', 'ready'),
    ('Построили здание без разрешения. Что теперь', 'боль + пошаговый выход', 'Легализация самостроя', 'ready'),
    ('Сэкономили на геологии — фундамент вышел вдвое дороже', 'три сценария через деньги', 'Инженерные изыскания', 'ready'),
    ('Когда строить без разрешения законно', 'капитальное и некапитальное', 'Что такое РНС', 'plan'),
    ('ВРИ участка: почему нельзя строить что хочешь', 'база с примерами', 'Анализ участка', 'plan'),
    ('Как читать ГПЗУ: 5 главных пунктов', 'практикум по документу', 'ГПЗУ', 'plan'),
    ('Сколько стоит проект и из чего цена', 'факторы цены', 'Проектирование', 'plan'),
    ('5 бумажных причин простоя стройки', 'что срывает сроки', 'Сопровождение', 'plan'),
    ('Когда экспертизу законно можно не проходить', 'пять условий', 'Экспертиза', 'plan'),
    ('Как подключить здание к электричеству', 'мощность, сроки, цена', 'Технические условия', 'plan'),
    ('Здание построено, но оно ещё не ваше', 'про ввод в эксплуатацию', 'Ввод в эксплуатацию', 'plan'),
    ('Санитарно-защитная зона: кого это касается', 'что такое СЗЗ', 'Проектирование', 'plan'),
    ('10 вопросов проектировщику до договора', 'чек-лист заказчика', 'Проектирование магазина', 'plan'),
]

VC = [
    ('Как проверить участок до сделки', 'разбор, 6 шагов', 'Анализ участка', 'plan'),
    ('Из чего складывается бюджет магазина 700 м²', 'разбор с цифрами', 'Проектирование магазина', 'plan'),
    ('Кейс: магазин с проектом не по факту', 'кейс — Истра', 'Легализация самостроя', 'plan'),
    ('Почему сроки строительства срываются на бумагах', 'мнение', 'Сопровождение', 'plan'),
    ('Как выбрать проектировщика: 12 пунктов', 'практика', 'Проектирование', 'plan'),
    ('Что означает «проект под ключ»', 'мнение', 'Получение РНС', 'plan'),
    ('Экспертиза: государственная или негосударственная', 'разбор', 'Экспертиза', 'plan'),
    ('Почему электричество определяет экономику проекта', 'разбор', 'Технические условия', 'plan'),
    ('Легализация против РНС: деньги и сроки', 'разбор с цифрами', 'Легализация самостроя', 'plan'),
    ('Кейс: производственно-складское здание', 'кейс — Кашин', 'Проекты и кейсы', 'plan'),
    ('10 шагов до разрешения изнутри компании', 'практика', 'Как получить РНС', 'plan'),
    ('Инженерные изыскания как страховка', 'разбор', 'Инженерные изыскания', 'plan'),
    ('Кейс: три магазина в Подмосковье', 'кейс — Истра, Егорьевск, Колюбакино', 'Проекты и кейсы', 'plan'),
    ('Юнит-экономика небольшого торгового объекта', 'разбор с цифрами', 'Проектирование магазина', 'plan'),
    ('Что мы поменяли в работе после 1500 проектов', 'мнение', 'О компании', 'plan'),
]

# сайт: (что публикуем, тип, через сколько дней от старта, готовность)
SITE = [
    ('Проектирование магазина под ключ', 'посадочная страница', 0, 'ready'),
    ('Документы для разрешения на строительство', 'статья (черновик готов)', 4, 'draft'),
    ('Проектирование склада и логистики', 'посадочная страница', 7, 'plan'),
    ('Нужно ли разрешение и когда не требуется', 'статья (черновик готов)', 11, 'draft'),
    ('Проектирование производственного здания', 'посадочная страница', 14, 'plan'),
    ('Разрешение на строительство ОКС', 'статья (черновик готов)', 18, 'draft'),
    ('Проектирование автосервиса', 'посадочная страница', 21, 'plan'),
    ('Санитарно-защитная зона: как сокращают', 'статья', 25, 'plan'),
    ('Проектирование административного здания', 'посадочная страница', 28, 'plan'),
    ('Сколько стоит проектирование', 'статья', 32, 'plan'),
    ('Проектирование гостиницы и отеля', 'посадочная страница', 35, 'plan'),
    ('Авторский надзор: зачем он нужен заказчику', 'статья', 39, 'plan'),
]

STATUS = {
    'ready': ('Готово', 'st--ready'),
    'draft': ('Черновик', 'st--draft'),
    'plan': ('В плане', 'st--plan'),
}


def dz_date(i):
    """Дзен — каждый день подряд."""
    return START + datetime.timedelta(days=i)


def vc_date(i):
    """VC — только будни."""
    d, left = START, i
    while True:
        if d.weekday() < 5:
            if left == 0:
                return d
            left -= 1
        d += datetime.timedelta(days=1)


def fmt(d):
    return '%s <i>%s</i>' % (d.strftime('%d.%m'), DOW[d.weekday()])


# --------------------------------------------------------------------------- вёрстка

def data_uri(path, mime):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def font_uri():
    try:
        from fontTools.ttLib import TTFont
    except ImportError:
        return ''
    best, best_cyr = None, 0
    for f in glob.glob(os.path.join(ROOT, 'out', '_next', 'static', 'media', '*.woff2')):
        try:
            cmap = TTFont(f).getBestCmap()
        except Exception:
            continue
        cyr = sum(1 for c in cmap if 0x400 <= c <= 0x4FF)
        if cyr > best_cyr:
            best, best_cyr = f, cyr
    return data_uri(best, 'font/woff2') if best and best_cyr >= 60 else ''


E = lambda s: html.escape(str(s))


def rows(items, datefn):
    out = []
    for i, (title, kind, link, st) in enumerate(items):
        label, cls = STATUS[st]
        out.append(
            '<tr><td class="n">%d</td><td class="d">%s</td><td class="t">%s<span>%s</span></td>'
            '<td class="l">%s</td><td><span class="st %s">%s</span></td></tr>'
            % (i + 1, fmt(datefn(i)), E(title), E(kind), E(link), cls, label))
    return ''.join(out)


def site_rows():
    out = []
    for i, (title, kind, off, st) in enumerate(SITE):
        label, cls = STATUS[st]
        out.append(
            '<tr><td class="n">%d</td><td class="d">%s</td><td class="t">%s<span>%s</span></td>'
            '<td></td><td><span class="st %s">%s</span></td></tr>'
            % (i + 1, fmt(START + datetime.timedelta(days=off)), E(title), E(kind), cls, label))
    return ''.join(out)


def build():
    fu = font_uri()
    face = ("@font-face{font-family:'Manrope';src:url('%s') format('woff2');"
            "font-weight:200 800;font-display:block}" % fu) if fu else ''
    family = "'Manrope','DejaVu Sans',sans-serif" if fu else "'DejaVu Sans',sans-serif"
    logo = data_uri(LOGO, 'image/png')
    last_dz, last_vc = dz_date(len(DZEN) - 1), vc_date(len(VC) - 1)
    last_site = START + datetime.timedelta(days=SITE[-1][2])

    return """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
%(face)s
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:A4;margin:0}
body{font-family:%(family)s;color:#1c1e26;font-size:9.4pt;line-height:1.5}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;padding:18mm 16mm 22mm}
.page:last-child{page-break-after:auto}
h1,h2,h3{font-weight:800;color:#11163a;line-height:1.14}

.dark{background:#131c40;color:#fff;display:flex;flex-direction:column;justify-content:space-between}
.dark:before{content:'';position:absolute;inset:0;
  background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:26px 26px}
.dark:after{content:'';position:absolute;right:-60mm;top:-46mm;width:160mm;height:160mm;border-radius:50%%;
  background:radial-gradient(circle,rgba(255,90,31,.2),transparent 67%%)}
.dark > *{position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:11px;font-size:20pt;font-weight:800;color:#ff5a1f}
.brand img{width:26px;height:26px}
.badge{display:inline-block;border:1.6px solid #ff5a1f;color:#ff5a1f;border-radius:99px;padding:7px 18px;
  font-size:8.4pt;font-weight:800;letter-spacing:.14em;text-transform:uppercase;margin-bottom:9mm}
.cover h1{font-size:30pt;color:#fff;letter-spacing:-.015em}
.cover h1 .acc{color:#ff5a1f;display:block}
.cover__lead{margin-top:7mm;font-size:11pt;color:#c3cadf;max-width:130mm;line-height:1.55}
.nums{display:flex;gap:10mm;margin-top:11mm}
.num b{display:block;font-size:26pt;color:#ff5a1f;font-weight:800;line-height:1}
.num span{font-size:9pt;color:#aab3d1}
.cover__foot{border-top:1px solid rgba(255,255,255,.16);padding-top:11px;display:flex;
  justify-content:space-between;font-size:8.6pt;color:#9aa3c4}

.eyebrow{font-size:8.2pt;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#ff5a1f;margin-bottom:6px}
h2.h-page{font-size:18pt;margin-bottom:2.5mm}
.lead{color:#5c6374;font-size:9.2pt;margin-bottom:4mm;max-width:165mm;line-height:1.45}
table{width:100%%;border-collapse:collapse}
thead th{background:#11163a;color:#fff;text-align:left;padding:6px 9px;font-size:8pt;font-weight:800;
  letter-spacing:.06em;text-transform:uppercase}
thead th:first-child{border-radius:9px 0 0 0}
thead th:last-child{border-radius:0 9px 0 0}
tbody td{padding:4.6px 9px;border-bottom:1px solid #e6e9f2;vertical-align:top}
tbody tr:nth-child(even){background:#f7f8fb}
td.n{color:#ff5a1f;font-weight:800;width:8mm}
td.d{white-space:nowrap;width:20mm;font-weight:700;color:#11163a;font-size:8.8pt}
td.d i{font-style:normal;color:#9aa1b4;font-weight:600}
td.t{font-weight:700;color:#11163a;font-size:9pt;line-height:1.28}
td.t span{display:block;font-weight:500;color:#6b7280;font-size:7.9pt;margin-top:0;line-height:1.25}
td.l{color:#5c6374;width:34mm;font-size:8.2pt;line-height:1.25}
.st{display:inline-block;border-radius:99px;padding:2px 9px;font-size:7.6pt;font-weight:800;white-space:nowrap}
.st--ready{background:#e7f7ee;color:#177245}
.st--draft{background:#fff3e6;color:#b45309}
.st--plan{background:#eef0f7;color:#4b5563}
.foot{position:absolute;left:16mm;right:16mm;bottom:12mm;display:flex;justify-content:space-between;
  border-top:1px solid #e9ebf2;padding-top:9px;font-size:8pt;color:#9aa1b4}
.note{margin-top:4mm;background:#f6f7fb;border-left:3px solid #ff5a1f;border-radius:0 9px 9px 0;
  padding:9px 13px;font-size:8.4pt;color:#3d4356;line-height:1.45}
.note b{color:#11163a}
</style></head><body>

<div class="page dark cover">
  <div class="brand"><img src="%(logo)s" alt=""><span>сфера</span></div>
  <div>
    <span class="badge">Контент-план · %(period)s</span>
    <h1>План публикаций<span class="acc">сайт · Дзен · VC</span></h1>
    <p class="cover__lead">42 материала с датами публикации и статусом готовности.
      Темы между площадками не дублируются: совпадающие сюжеты разнесены по времени
      и подаются в разных форматах.</p>
    <div class="nums">
      <div class="num"><b>12</b><span>материалов на сайт</span></div>
      <div class="num"><b>15</b><span>статей в Дзен</span></div>
      <div class="num"><b>15</b><span>статей на VC</span></div>
      <div class="num"><b>5</b><span>уже готовы</span></div>
    </div>
  </div>
  <div class="cover__foot"><span>Проектная компания «Сфера»</span><span>проектирование-под-ключ.рф</span></div>
</div>

<div class="page">
  <p class="eyebrow">Направление 1 · сайт</p>
  <h2 class="h-page">Публикации на сайте</h2>
  <p class="lead">Посадочные страницы по направлениям проектирования и статьи,
    закрывающие незанятые запросы. Темп — 2–3 материала в неделю: каждая страница
    требует текста, разметки и перелинковки. Завершение — %(last_site)s.</p>
  <table>
    <thead><tr><th>№</th><th>Дата</th><th>Материал</th><th></th><th>Статус</th></tr></thead>
    <tbody>%(site)s</tbody>
  </table>
  <div class="note"><b>Почему так.</b> Сейчас запросы вида «проектирование склада»
    ведут на обзорную статью, а не на коммерческую страницу. Посадочные закрывают
    этот пробел и дают место под кейсы с реальными объектами.</div>
  <div class="foot"><span>Контент-план · проектная компания «Сфера»</span><span>Сайт</span></div>
</div>

<div class="page">
  <p class="eyebrow">Направление 2 · Дзен</p>
  <h2 class="h-page">15 статей для Дзена</h2>
  <p class="lead">По статье в день, включая выходные — в Дзене они работают не хуже будней.
    Объём 3 000–5 000 знаков, разговорный язык, истории и примеры.
    Период: %(dz_from)s — %(dz_to)s.</p>
  <table>
    <thead><tr><th>№</th><th>Дата</th><th>Тема</th><th>Ведёт на страницу</th><th>Статус</th></tr></thead>
    <tbody>%(dzen)s</tbody>
  </table>
  <div class="note"><b>Первые пять статей готовы полностью:</b> текст в Word и txt,
    обложка 1280×720 и по две иллюстрации внутрь. Остальные расписаны по углу подачи
    и составу креативов.</div>
  <div class="foot"><span>Контент-план · проектная компания «Сфера»</span><span>Дзен</span></div>
</div>

<div class="page">
  <p class="eyebrow">Направление 3 · VC.ru</p>
  <h2 class="h-page">15 статей для VC</h2>
  <p class="lead">Только будни: аудитория читает с работы. Объём 6 000–10 000 знаков,
    формат — разбор с цифрами, кейс или мнение. Период: %(vc_from)s — %(vc_to)s.</p>
  <table>
    <thead><tr><th>№</th><th>Дата</th><th>Тема</th><th>Ведёт на страницу</th><th>Статус</th></tr></thead>
    <tbody>%(vc)s</tbody>
  </table>
  <div class="note"><b>Пересечения с Дзеном разнесены.</b> Стоимость проектирования,
    экспертиза, техприсоединение и легализация идут на обеих площадках, но с разрывом
    4–7 дней и в разных жанрах: в Дзене — объяснение, на VC — экономика и кейс.</div>
  <div class="foot"><span>Контент-план · проектная компания «Сфера»</span><span>VC.ru</span></div>
</div>

</body></html>""" % {
        'face': face, 'family': family, 'logo': logo,
        'period': START.strftime('%d.%m.%Y') + ' — ' + max(last_dz, last_vc, last_site).strftime('%d.%m.%Y'),
        'site': site_rows(), 'dzen': rows(DZEN, dz_date), 'vc': rows(VC, vc_date),
        'dz_from': START.strftime('%d.%m'), 'dz_to': last_dz.strftime('%d.%m.%Y'),
        'vc_from': vc_date(0).strftime('%d.%m'), 'vc_to': last_vc.strftime('%d.%m.%Y'),
        'last_site': last_site.strftime('%d.%m.%Y'),
    }


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    html_path = os.path.join(OUT_DIR, 'content-plan.html')
    pdf_path = os.path.join(OUT_DIR, 'content-plan.pdf')
    with open(html_path, 'w', encoding='utf-8') as fh:
        fh.write(build())
    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox',
                    '--no-pdf-header-footer', '--print-to-pdf=' + pdf_path,
                    '--virtual-time-budget=8000', 'file://' + html_path],
                   check=True, capture_output=True)
    print('PDF: %s (%.0f КБ)' % (pdf_path, os.path.getsize(pdf_path) / 1024))


if __name__ == '__main__':
    main()
