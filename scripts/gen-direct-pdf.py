#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF с планом запуска Яндекс.Директа: анализ посадочных, семантика по маскам,
структура кампаний, минус-слова, настройки, объявления и порядок работ.

Данные берутся из scripts/gen-direct-plan.py — тот же источник, что и у xlsx,
чтобы файлы не разъезжались.

Запуск:  python3 scripts/gen-direct-pdf.py
Зависимости: Chromium; шрифт Manrope из сборки Next.js (нужен `npm run build`).
"""

import base64
import datetime
import glob
import html as H
import importlib.util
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
OUT_DIR = os.path.join(ROOT, 'reports', 'direct')
CHROME = _chrome()
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')
SITE = 'проектирование-под-ключ.рф'

spec = importlib.util.spec_from_file_location('plan', os.path.join(ROOT, 'scripts', 'gen-direct-plan.py'))
plan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plan)

E = lambda s: H.escape(str(s))

# ── что уже есть на сайте ───────────────────────────────────────────────────
LANDINGS = [
    ('/proektirovanie/&lt;тип&gt;/', '6', 'Основные посадочные под «проектирование склада/магазина/…». '
     'Форма в первом экране, шесть форм на странице, квиз, состав документации, этапы, цены — нет'),
    ('/razreshenie-na-stroitelstvo/&lt;тип&gt;/', '6', 'Под «разрешение на строительство склада/…». '
     'Семь форм, комплект документов, причины отказа, сроки'),
    ('/razreshenie-na-stroitelstvo/v-&lt;город&gt;/', '8', 'Гео-кампании: Клин, Истра, Солнечногорск, Люберцы, '
     'Егорьевск, Чехов, Колюбакино, Кашин. С кейсом и фотографиями объекта'),
    ('/ (главная)', '1', 'Общие запросы: проектная организация, проектирование зданий и сооружений'),
    ('/razreshenie-na-stroitelstvo/ (хаб)', '1', 'Города, под которые своей страницы пока нет'),
    ('Статьи', '17', 'Смежные и проблемные запросы, ретаргетинг. Это чтение, а не заявка — конверсия ниже'),
    ('/voprosy/, /proekty/, /kontakty/', '3', 'Поддержка: быстрые ссылки в объявлениях, снятие возражений'),
]

BLOCKERS = [
    ('Нет ни одной цены', 'Проверено по всем 44 индексируемым страницам: ни «от … ₽», ни вилок. '
     'В объявлении нечего написать, а на странице человеку не за что зацепиться и он уходит сравнивать. '
     'Нужны вилки по типам объектов — цифры даёт клиент.'),
    ('В Метрике нет целей под заявку', 'Счётчик 110089691 стоит, целей нет. Без них «оплата за конверсию» '
     'не включится, а автостратегиям не на чем учиться. Список целей — в конце документа.'),
    ('Гео-страницы только под восемь городов', 'Реклама по Москве, Твери, Подольску, Дмитрову ведёт на общий '
     'хаб, конверсия там ниже, чем на странице с кейсом в этом же городе. Новая страница — это конфиг по '
     'готовому шаблону, а не вёрстка.'),
    ('Нет социальных доказательств кроме кейсов', 'Отзывов, сканов договора, списка заказчиков на сайте нет. '
     'Для B2B с чеком в сотни тысяч кейсы отвечают «умеют», но не отвечают «не подведут».'),
    ('Информационные страницы конкурируют за клик', 'Статьи хорошо собирают трафик, но в конверсионных '
     'кампаниях их использовать нельзя — только в смежных и проблемных, с отдельным бюджетом.'),
]

MASKS = [
    ('услуга + объект + модификатор', 'проектирование склада под ключ', '/proektirovanie/sklada/', 126),
    ('РНС + гео', 'получить разрешение на строительство в Клину', 'гео-страница или хаб', 88),
    ('услуга + гео', 'проектная компания в Твери', 'хаб / главная', 66),
    ('РНС + объект (+ модификатор)', 'разрешение на строительство склада сроки', '/razreshenie-na-stroitelstvo/sklada/', 54),
    ('услуга + синоним объекта', 'проектирование складского комплекса', '/proektirovanie/sklada/', 24),
    ('смежная услуга', 'получить ГПЗУ, экспертиза проектной документации', 'статья по теме', 22),
    ('общая услуга', 'проектная организация полного цикла', 'главная', 21),
    ('широкая для РСЯ', 'строительство склада', 'посадочная типа', 15),
    ('проблема клиента', 'отказали в разрешении на строительство что делать', 'статья + форма', 8),
    ('вопрос о цене', 'сколько стоит проект склада', '/proektirovanie/sklada/', 6),
    ('исполнитель', 'кто проектирует склады', '/proektirovanie/sklada/', 6),
    ('помощь', 'помощь в получении разрешения на строительство склада', '/razreshenie-na-stroitelstvo/sklada/', 6),
]

STEPS = [
    ('Создать цели в Метрике', 'Заявка с формы, заявка из квиза, клик по телефону, переходы в мессенджеры. '
     'Проверить, что события реально пишутся.'),
    ('Получить вилки цен и выложить на посадочные', 'Без этого объявления идут без цены, а страница не отвечает '
     'на главный вопрос.'),
    ('Снять частотности по листу «Семантика»', 'Убрать нулёвки, проставить операторы «» и + там, где нужна точность.'),
    ('Загрузить минус-слова', 'Общий пакет — на аккаунт, «не наш объект» и «информационный интент» — на конверсионные '
     'кампании.'),
    ('Запустить на «Максимум кликов» с ограничением ставки', 'Пока нет 10 конверсий в неделю на кампанию, '
     'оплата за конверсию не обучится.'),
    ('После 10 конверсий в неделю — оплата за конверсию', 'Цену конверсии считать от маржи проекта, а не от цены клика.'),
    ('Через две недели — первая чистка', 'Отчёт по поисковым запросам, минус-слова, площадки РСЯ, отключение '
     'групп без показов.'),
]


def data_uri(path, mime):
    with open(path, 'rb') as fh:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode())


def fonts():
    """Manrope из сборки: подключаем каждый woff2 отдельным семейством —
    какой из них с кириллицей, браузер разберётся сам."""
    faces, names = '', []
    for i, f in enumerate(sorted(glob.glob(os.path.join(ROOT, 'out/_next/static/media/*.woff2')))):
        faces += "@font-face{font-family:'f%d';src:url('%s') format('woff2');font-weight:200 800;font-display:block}" % (
            i, data_uri(f, 'font/woff2'))
        names.append("'f%d'" % i)
    return faces, ','.join(names) + (',' if names else '') + "'DejaVu Sans',sans-serif"


def table(headers, rows, cls=''):
    h = ''.join('<th>%s</th>' % x for x in headers)
    body = ''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % c for c in r) for r in rows)
    return '<table class="%s"><thead><tr>%s</tr></thead><tbody>%s</tbody></table>' % (cls, h, body)


def build():
    faces, family = fonts()
    today = datetime.date.today().strftime('%d.%m.%Y')
    logo = data_uri(LOGO, 'image/png')

    # семантика по кампаниям и группам
    sem = ''
    seen_camp = []
    for camp, group, mask, phrase, url, note in plan.rows:
        if camp not in seen_camp:
            seen_camp.append(camp)
    for camp in seen_camp:
        groups = []
        for r in plan.rows:
            if r[0] == camp and r[1] not in groups:
                groups.append(r[1])
        blocks = ''
        for g in groups:
            items = [r for r in plan.rows if r[0] == camp and r[1] == g]
            url = items[0][4].replace('https://проектирование-под-ключ.рф', '')
            note = items[0][5]
            phrases = ' · '.join(E(i[3]) for i in items)
            blocks += ('<div class="grp"><div class="grp__h"><b>%s</b><span>%s</span></div>'
                       '<div class="grp__p">%s</div>%s</div>'
                       % (E(g), E(url), phrases,
                          '<div class="grp__n">%s</div>' % E(note) if note else ''))
        sem += '<h3 class="camp">%s <i>%d фраз · %d групп</i></h3>%s' % (
            E(camp), sum(1 for r in plan.rows if r[0] == camp), len(groups), blocks)

    minus = ''
    for pack, words in plan.MINUS:
        minus += ('<div class="pack"><b>%s</b><span>%s</span></div>'
                  % (E(pack), ' · '.join(E(w) for w in words)))

    return """<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Яндекс.Директ — план запуска</title>
<style>
%s
@page { size: A4; margin: 14mm 13mm 16mm; }
@page:first { margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: %s; font-size: 9.4pt; line-height: 1.5; color: #15171f; }
h1, h2, h3 { margin: 0; font-weight: 800; color: #0a0b12; letter-spacing: -.01em; }
p { margin: 0 0 6px; }
a { color: #2b36ff; text-decoration: none; }
.cover { height: 297mm; padding: 26mm 22mm; color: #fff; page-break-after: always;
  background: linear-gradient(135deg, #0a0b12 0%%, #171c3f 100%%); position: relative; }
.cover::after { content: ''; position: absolute; inset: 0;
  background-image: linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px);
  background-size: 18mm 18mm; }
.cover > * { position: relative; z-index: 1; }
.cover__logo { display: flex; align-items: center; gap: 10px; }
.cover__logo img { width: 13mm; }
.cover__logo b { font-size: 20pt; font-weight: 800; }
.cover h1 { color: #fff; font-size: 30pt; line-height: 1.1; margin-top: 30mm; }
.cover__lead { margin-top: 8mm; font-size: 11pt; line-height: 1.6; color: #c3cadf; max-width: 120mm; }
.cover__meta { position: absolute; left: 22mm; right: 22mm; bottom: 24mm; display: flex;
  justify-content: space-between; font-size: 9pt; color: #8f99bd;
  border-top: 1px solid rgba(255,255,255,.16); padding-top: 5mm; }
.cover__nums { margin-top: 14mm; display: flex; gap: 8mm; }
.cover__nums div { background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14);
  border-radius: 10px; padding: 5mm 6mm; }
.cover__nums b { display: block; font-size: 19pt; color: #ff5a1f; }
.cover__nums span { font-size: 8.4pt; color: #c3cadf; }
section { page-break-inside: auto; }
h2 { font-size: 15pt; margin: 0 0 4mm; padding-bottom: 2mm; border-bottom: 2px solid #ff5a1f; }
h2 + .lead { color: #5c6374; margin-bottom: 5mm; }
h3.camp { font-size: 11pt; margin: 6mm 0 3mm; color: #2b36ff; page-break-after: avoid; }
h3.camp i { font-style: normal; font-weight: 600; font-size: 8.4pt; color: #8f99bd; margin-left: 6px; }
table { width: 100%%; border-collapse: collapse; font-size: 8.6pt; margin-bottom: 4mm; }
th { text-align: left; background: #f4f5f9; color: #5c6374; font-weight: 700; font-size: 7.6pt;
  text-transform: uppercase; letter-spacing: .04em; padding: 2.4mm 2.6mm; border-bottom: 1px solid #e3e6ef; }
td { padding: 2.2mm 2.6mm; border-bottom: 1px solid #eef0f6; vertical-align: top; }
tr { page-break-inside: avoid; }
td.num { text-align: right; white-space: nowrap; font-weight: 700; }
.block { border: 1px solid #e3e6ef; border-left: 3px solid #ff5a1f; border-radius: 8px;
  padding: 3mm 4mm; margin-bottom: 3mm; page-break-inside: avoid; }
.block b { display: block; font-size: 10pt; margin-bottom: 1mm; }
.block span { color: #3d4356; }
.grp { page-break-inside: avoid; margin-bottom: 3mm; border: 1px solid #eef0f6; border-radius: 8px; padding: 2.6mm 3mm; }
.grp__h { display: flex; justify-content: space-between; gap: 6mm; font-size: 9pt; margin-bottom: 1.4mm; }
.grp__h span { color: #8f99bd; font-size: 7.8pt; white-space: nowrap; }
.grp__p { font-size: 8.2pt; line-height: 1.55; color: #3d4356; }
.grp__n { font-size: 7.6pt; color: #e8480f; margin-top: 1.2mm; }
.pack { page-break-inside: avoid; margin-bottom: 3mm; }
.pack b { display: block; font-size: 9.4pt; margin-bottom: 1mm; }
.pack span { font-size: 8.2pt; color: #3d4356; line-height: 1.55; }
ol.steps { margin: 0; padding-left: 5mm; }
ol.steps li { margin-bottom: 2.6mm; page-break-inside: avoid; }
ol.steps b { display: block; }
ol.steps span { color: #5c6374; font-size: 8.8pt; }
.note { background: #f4f5f9; border-radius: 8px; padding: 3mm 4mm; font-size: 8.6pt; color: #5c6374; }
.page { page-break-before: always; }
</style></head><body>

<div class="cover">
  <div class="cover__logo"><img src="%s"><b>сфера</b></div>
  <h1>Яндекс.Директ:<br>план запуска</h1>
  <div class="cover__lead">Анализ посадочных, семантика по маскам с разгруппировкой,
    структура кампаний, минус-слова и настройки. Всё — под проектирование коммерческой
    недвижимости и получение разрешения на строительство.</div>
  <div class="cover__nums">
    <div><b>442</b><span>ключевые фразы</span></div>
    <div><b>57</b><span>групп объявлений</span></div>
    <div><b>7</b><span>кампаний</span></div>
    <div><b>94</b><span>минус-слова</span></div>
  </div>
  <div class="cover__meta"><span>Проектная компания «Сфера» · %s</span><span>%s</span></div>
</div>

<section>
  <h2>1. Что уже есть на сайте</h2>
  <p class="lead">44 индексируемые страницы. Технически к рекламе всё готово: статика,
     нулевой сдвиг вёрстки, мобильная версия без горизонтального скролла, формы на каждой
     странице, мессенджеры и коллтрекинг.</p>
  %s
</section>

<section class="page">
  <h2>2. Что мешает — по важности</h2>
  <p class="lead">Пять пунктов, которые прямо влияют на цену заявки. Первые два стоит
     закрыть до запуска, остальные — в первые недели.</p>
  %s
</section>

<section class="page">
  <h2>3. Логика семантики</h2>
  <p class="lead">Фразы собраны масками, а не выгрузкой «всё подряд»: под каждую маску — своя
     группа и своя посадочная, чтобы объявление повторяло запрос. Информационные запросы
     («что такое РНС») в конверсионные кампании не берутся: по данным Вебмастера они дают
     38 %% показов и ноль кликов.</p>
  %s
</section>

<section class="page">
  <h2>4. Структура кампаний</h2>
  <p class="lead">Деление по интенту и температуре спроса, чтобы бюджет не перетекал из
     горячего в тёплое. Склад и отель разведены намеренно: разный чек и разная цена клика.</p>
  %s
</section>

<section class="page">
  <h2>5. Семантика по группам</h2>
  <p class="lead">Полный список фраз. Частотности не проставлены — снимаются в Вордстате;
     нулёвки убираются перед загрузкой. Рабочая версия для правки — в файле direct-plan.xlsx.</p>
  %s
</section>

<section class="page">
  <h2>6. Минус-слова</h2>
  <p class="lead">Общий пакет ставится на аккаунт, остальные — по кампаниям. «Информационный
     интент» — только на конверсионные кампании, в смежных и проблемных эти слова нужны.</p>
  %s
</section>

<section class="page">
  <h2>7. Настройки кампаний</h2>
  %s
</section>

<section class="page">
  <h2>8. Объявления</h2>
  <p class="lead">Заготовки: тип объекта подставляется под каждую группу, чтобы заголовок
     повторял запрос.</p>
  %s
  <h2 style="margin-top:8mm">9. Цели в Метрике</h2>
  <p class="lead">Счётчик 110089691. Целей под заявку сейчас нет — их нужно создать до запуска.</p>
  %s
</section>

<section class="page">
  <h2>10. Порядок запуска</h2>
  <ol class="steps">%s</ol>
  <div class="note">Чего в документе нет и почему: частотности и прогноз бюджета — Вордстат и
     прогнозатор недоступны из рабочего окружения, снимаются в интерфейсе Директа. Цены в
     объявлениях — на сайте нет ни одной цены, нужны цифры от клиента.</div>
</section>

</body></html>""" % (
        faces, family, logo, SITE, today,
        table(['Группа страниц', 'Стр.', 'Годность под Директ'],
              [(u, '<span class="num">%s</span>' % n, d) for u, n, d in LANDINGS]),
        ''.join('<div class="block"><b>%d. %s</b><span>%s</span></div>' % (i, E(t), E(d))
                for i, (t, d) in enumerate(BLOCKERS, 1)),
        table(['Маска', 'Пример фразы', 'Куда ведёт', 'Фраз'],
              [(E(m), E(ex), E(u), '<span class="num">%d</span>' % n) for m, ex, u, n in MASKS]),
        table(['Кампания', 'Тип', 'Регион', 'Стратегия', 'Зачем нужна'],
              [(E(c[0]), E(c[1]), E(c[2]), E(c[3]), E(c[5])) for c in plan.CAMPAIGNS]),
        sem, minus,
        table(['Параметр', 'Значение', 'Почему так'],
              [(E(a), E(b), E(c)) for a, b, c in plan.SETTINGS]),
        table(['Элемент', 'Заготовка', 'Примечание'],
              [(E(a), E(b), E(c)) for a, b, c in plan.ADS]),
        table(['Цель', 'Как ставится', 'Зачем'],
              [(E(a), E(b), E(c)) for a, b, c in plan.GOALS]),
        ''.join('<li><b>%s</b><span>%s</span></li>' % (E(t), E(d)) for t, d in STEPS),
    )


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    html_path = os.path.join(OUT_DIR, 'direct-plan.html')
    pdf_path = os.path.join(OUT_DIR, 'direct-plan.pdf')
    with open(html_path, 'w', encoding='utf-8') as fh:
        fh.write(build())
    subprocess.run([CHROME, '--headless', '--disable-gpu', '--no-sandbox',
                    '--no-pdf-header-footer', '--print-to-pdf=' + pdf_path,
                    '--virtual-time-budget=10000', 'file://' + html_path],
                   check=True, capture_output=True)
    os.remove(html_path)
    print('PDF: %s (%.0f КБ)' % (os.path.relpath(pdf_path, ROOT), os.path.getsize(pdf_path) / 1024))


if __name__ == '__main__':
    main()
