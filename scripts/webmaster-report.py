#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Выгрузки Яндекс.Вебмастера → накопительный отчёт в фирменном стиле.

Вебмастер отдаёт статистику файлами: страницы — .xlsx, запросы — .csv.gz.
Каждая новая выгрузка добавляется в историю (reports/webmaster/history.json),
старые недели сохраняются. Отчёт собирается по всей истории: сводка последней
недели с динамикой к предыдущей, графики по неделям, что выросло и что упало,
новые и выпавшие страницы и запросы, выводы по цифрам.
Ничего не досчитывает и не додумывает — только то, что есть в выгрузках.
Пустые выгрузки (Вебмастер отдаёт их заглушкой empty.tsv) пропускаются молча,
о них сообщается только в консоли.

Использование:
    python3 scripts/webmaster-report.py <файлы…> [-o reports/webmaster/otchet.html] [--plan]

Ключ --plan добавляет в конец разделы «Точки роста» и «Что делаем дальше»
(посчитанные из той же выгрузки). Без него отчёт заканчивается выводами.

Понимает .xlsx, .csv, .tsv и .csv.gz, выгрузки и по страницам, и по запросам,
с русскими и английскими заголовками.
"""

import sys
import os
import re
import io
import json
import gzip
import csv
import base64
import zipfile
import html
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ── чтение файлов ───────────────────────────────────────────────────────────

def read_xlsx(path):
    z = zipfile.ZipFile(path)
    shared = []
    if 'xl/sharedStrings.xml' in z.namelist():
        ss = z.read('xl/sharedStrings.xml').decode('utf-8')
        shared = [re.sub(r'<[^>]+>', '', m) for m in re.findall(r'<si>(.*?)</si>', ss, re.S)]
    sheet = z.read('xl/worksheets/sheet1.xml').decode('utf-8')
    rows = []
    for r in re.findall(r'<row[^>]*>(.*?)</row>', sheet, re.S):
        cells = []
        for c in re.findall(r'<c[^>]*>.*?</c>|<c[^>]*/>', r, re.S):
            t = re.search(r't="([^"]+)"', c)
            v = re.search(r'<v>(.*?)</v>', c, re.S)
            if v is None:
                inline = re.search(r'<is>.*?<t[^>]*>(.*?)</t>', c, re.S)
                cells.append(html.unescape(inline.group(1)) if inline else '')
                continue
            val = v.group(1)
            if t and t.group(1) == 's':
                idx = int(val)
                val = shared[idx] if idx < len(shared) else ''
            cells.append(html.unescape(val))
        rows.append(cells)
    return rows


def read_table(path):
    """Возвращает список строк (list[list[str]]) для csv/tsv/csv.gz."""
    raw = gzip.open(path, 'rb').read() if path.endswith('.gz') else open(path, 'rb').read()
    if not raw.strip():
        return []
    for enc in ('utf-8-sig', 'utf-8', 'cp1251'):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        return []
    sample = text[:4000]
    delim = '\t' if sample.count('\t') > sample.count(';') and sample.count('\t') > sample.count(',') \
        else (';' if sample.count(';') >= sample.count(',') else ',')
    return [r for r in csv.reader(io.StringIO(text), delimiter=delim) if any(x.strip() for x in r)]


def load(path):
    return read_xlsx(path) if path.lower().endswith(('.xlsx', '.xlsm')) else read_table(path)

# ── разбор выгрузки ─────────────────────────────────────────────────────────

COLS = {
    'path':      ['path', 'страница', 'url', 'адрес страницы'],
    'query':     ['query', 'запрос', 'поисковый запрос'],
    'range':     ['dates range', 'период', 'диапазон дат'],
    'shows':     ['impressions', 'показы', 'показов'],
    'clicks':    ['clicks', 'клики', 'кликов'],
    'ctr':       ['ctr %', 'ctr', 'ctr, %'],
    'pos':       ['avg. position', 'средняя позиция', 'ср. позиция'],
    'clickpos':  ['avg. click position', 'средняя позиция клика'],
    'shows_1':   ['impressions for 1st position'],
    'shows_23':  ['impressions for pos. 2-3'],
    'shows_410': ['impressions for pos. 4-10'],
    'shows_1150': ['impressions for pos. 11-50'],
    'clicks_1':  ['clicks from pos. 1'],
    'clicks_23': ['clicks from pos. 2-3'],
    'clicks_410': ['clicks from pos. 4-10'],
    'clicks_1150': ['clicks from pos. 11-50'],
}


def num(s):
    if s is None:
        return None
    s = str(s).strip().replace('\xa0', '').replace(' ', '').replace(',', '.').replace('%', '')
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def parse(rows):
    """Строки выгрузки → (тип, записи). Тип: 'pages' | 'queries' | None."""
    if not rows:
        return None, []
    head = [h.strip().lower() for h in rows[0]]
    idx = {}
    for key, names in COLS.items():
        for n in names:
            if n in head:
                idx[key] = head.index(n)
                break
    kind = 'pages' if 'path' in idx else ('queries' if 'query' in idx else None)
    if not kind:
        return None, []
    key = 'path' if kind == 'pages' else 'query'
    out = []
    for r in rows[1:]:
        if len(r) <= idx[key] or not r[idx[key]].strip():
            continue
        rec = {'name': r[idx[key]].strip()}
        for f in ('range', 'shows', 'clicks', 'ctr', 'pos', 'clickpos',
                  'shows_1', 'shows_23', 'shows_410', 'shows_1150',
                  'clicks_1', 'clicks_23', 'clicks_410', 'clicks_1150'):
            if f in idx and len(r) > idx[f]:
                rec[f] = r[idx[f]].strip() if f == 'range' else num(r[idx[f]])
        out.append(rec)
    return kind, out


# ── история недель ──────────────────────────────────────────────────────────

HISTORY = os.path.join(ROOT, 'reports', 'webmaster', 'history.json')


def history_load():
    if not os.path.exists(HISTORY):
        return []
    with open(HISTORY, encoding='utf-8') as fh:
        return json.load(fh)


def history_save(weeks):
    os.makedirs(os.path.dirname(HISTORY), exist_ok=True)
    with open(HISTORY, 'w', encoding='utf-8') as fh:
        json.dump(weeks, fh, ensure_ascii=False, indent=1)


def history_add(weeks, period, pages, queries):
    """Добавляет неделю в историю. Повторная выгрузка того же периода заменяет
    прежнюю: свежие данные Вебмастера точнее, дублей быть не должно."""
    week = {'period': period, 'pages': pages, 'queries': queries}
    weeks = [w for w in weeks if w['period'] != period] + [week]
    weeks.sort(key=lambda w: w['period'])
    return weeks


def totals(recs):
    shows = sum(r.get('shows') or 0 for r in recs)
    clicks = sum(r.get('clicks') or 0 for r in recs)
    pos = (sum((r.get('pos') or 0) * (r.get('shows') or 0) for r in recs) / shows) if shows else None
    top10 = sum((r.get('shows_1') or 0) + (r.get('shows_23') or 0) + (r.get('shows_410') or 0) for r in recs)
    return {'shows': shows, 'clicks': clicks, 'ctr': (100.0 * clicks / shows) if shows else None,
            'pos': pos, 'top10': top10, 'n': len(recs)}


def by_name(recs):
    return {r['name']: r for r in recs}


def delta_html(now, was, digits=0, invert=False, suffix=''):
    """Стрелка изменения. invert=True — когда рост это плохо (позиция)."""
    if now is None or was is None:
        return '<span class="d d--new">новое</span>' if was is None and now is not None else ''
    d = now - was
    if abs(d) < (0.05 if digits else 0.5):
        return '<span class="d d--0">=</span>'
    good = (d < 0) if invert else (d > 0)
    sign = '+' if d > 0 else '−'
    val = ('%.*f' % (digits, abs(d))) if digits else fmt(abs(d))
    return '<span class="d d--%s">%s%s%s</span>' % ('up' if good else 'down', sign, val, suffix)


def spark_weeks(weeks, key, label, color='#2b36ff', digits=0, invert=False):
    """График по неделям: значение key из сводки каждой недели.
    Поля по краям — иначе крайние подписи упираются в границу картинки."""
    vals = []
    for w in weeks:
        t = totals(w['pages'] or w['queries'])
        v = t.get(key)
        vals.append(0 if v is None else v)
    if len(vals) < 2:
        return ''
    W, H, PAD_X, TOP, BOT = 640, 132, 46, 30, 26
    lo, hi = min(vals), max(vals)
    if invert:
        lo, hi = hi, lo
    span = (hi - lo) or 1
    inner = W - PAD_X * 2
    step = inner / (len(vals) - 1)
    y = lambda v: TOP + (1 - (v - lo) / span) * (H - TOP - BOT)
    pts = [(PAD_X + i * step, y(v)) for i, v in enumerate(vals)]
    d = ' '.join(('%s %.1f %.1f' % ('M' if i == 0 else 'L', x, yy)) for i, (x, yy) in enumerate(pts))
    dots = ''.join('<circle cx="%.1f" cy="%.1f" r="4" fill="%s"/>' % (x, yy, color) for x, yy in pts)
    labels = ''
    for i, (x, yy) in enumerate(pts):
        anchor = 'start' if i == 0 else ('end' if i == len(pts) - 1 else 'middle')
        val = ('%.*f' % (digits, vals[i])) if digits else fmt(vals[i])
        labels += ('<text x="%.1f" y="%.1f" text-anchor="%s" font-size="12" font-weight="700" fill="%s">%s</text>'
                   % (x, max(14, yy - 11), anchor, color, E(val)))
    axis = ''
    for i, (x, _) in enumerate(pts):
        anchor = 'start' if i == 0 else ('end' if i == len(pts) - 1 else 'middle')
        axis += ('<text x="%.1f" y="%d" text-anchor="%s" font-size="10.5" fill="#8f99bd">%s</text>'
                 % (x, H - 6, anchor, E(human_period(weeks[i]['period']).replace(' 2026', ''))))
    return ('<div class="chart"><div class="chart__t">%s</div>'
            '<svg viewBox="0 0 %d %d" role="img" aria-label="%s">'
            '<path d="%s" fill="none" stroke="%s" stroke-width="2.5" stroke-linejoin="round"/>%s%s%s</svg></div>'
            % (E(label), W, H, E(label), d, color, dots, labels, axis))


# ── отрисовка ───────────────────────────────────────────────────────────────

E = lambda s: html.escape(str(s if s is not None else ''))

MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
          'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']


def human_period(rng):
    """«2026-08-10 - 2026-08-16» → «10–16 августа 2026»."""
    m = re.findall(r'(\d{4})-(\d{2})-(\d{2})', rng or '')
    if len(m) != 2:
        return rng or ''
    (y1, m1, d1), (y2, m2, d2) = m
    a, b = int(d1), int(d2)
    if y1 == y2 and m1 == m2:
        return '%d–%d %s %s' % (a, b, MONTHS[int(m1) - 1], y1)
    if y1 == y2:
        return '%d %s – %d %s %s' % (a, MONTHS[int(m1) - 1], b, MONTHS[int(m2) - 1], y1)
    return '%d %s %s – %d %s %s' % (a, MONTHS[int(m1) - 1], y1, b, MONTHS[int(m2) - 1], y2)


def fmt(v, digits=0, dash='—'):
    if v is None:
        return dash
    if digits:
        return ('%.' + str(digits) + 'f') % v
    return format(int(round(v)), ',d').replace(',', ' ')


def logo_data_uri():
    p = os.path.join(ROOT, 'public/assets/logo.png')
    if not os.path.exists(p):
        return ''
    try:
        from PIL import Image
        im = Image.open(p).convert('RGBA')
        im.thumbnail((360, 90))
        buf = io.BytesIO()
        im.save(buf, 'PNG', optimize=True)
        data = buf.getvalue()
    except Exception:
        data = open(p, 'rb').read()
    return 'data:image/png;base64,' + base64.b64encode(data).decode()


def bar(rec):
    """Полоса распределения показов по позициям: топ-3 / 4-10 / 11-50."""
    a = (rec.get('shows_1') or 0) + (rec.get('shows_23') or 0)
    b = rec.get('shows_410') or 0
    c = rec.get('shows_1150') or 0
    total = a + b + c
    if not total:
        return '<span class="muted">—</span>'
    seg = lambda cls, v: ('<i class="%s" style="width:%.1f%%"></i>' % (cls, 100.0 * v / total)) if v else ''
    return ('<span class="bar" title="топ-3: %d · 4–10: %d · 11–50: %d">%s%s%s</span>'
            % (a, b, c, seg('bar--t3', a), seg('bar--t10', b), seg('bar--t50', c)))


def pages_section(recs):
    recs = sorted(recs, key=lambda r: (r.get('shows') or 0), reverse=True)
    shows = sum(r.get('shows') or 0 for r in recs)
    clicks = sum(r.get('clicks') or 0 for r in recs)
    ctr = 100.0 * clicks / shows if shows else None
    pos_w = sum((r.get('pos') or 0) * (r.get('shows') or 0) for r in recs)
    pos = pos_w / shows if shows else None
    top10 = sum((r.get('shows_1') or 0) + (r.get('shows_23') or 0) + (r.get('shows_410') or 0) for r in recs)

    cards = ''.join([
        card('Показов в выдаче', fmt(shows)),
        card('Кликов', fmt(clicks)),
        card('CTR', fmt(ctr, 2) + ' %' if ctr is not None else '—'),
        card('Средняя позиция', fmt(pos, 1)),
        card('Страниц показывалось', fmt(len(recs))),
        card('Показов в топ-10', fmt(top10), '%.0f%% от всех' % (100.0 * top10 / shows) if shows else ''),
    ])

    rows = ''
    for r in recs:
        rows += ('<tr><td class="p"><span>%s</span></td><td class="r">%s</td><td class="r">%s</td>'
                 '<td class="r">%s</td><td class="r">%s</td><td class="b">%s</td></tr>'
                 % (E(r['name']), fmt(r.get('shows')), fmt(r.get('clicks')),
                    fmt(r.get('ctr'), 1) + ' %' if r.get('ctr') is not None else '—',
                    fmt(r.get('pos'), 1), bar(r)))

    # списки «на что смотреть» — считаются из выгрузки, без домыслов
    работают = [r for r in recs if (r.get('clicks') or 0) > 0]
    близко = [r for r in recs if not (r.get('clicks') or 0) and (r.get('shows_410') or 0) > 0]
    далеко = [r for r in recs if not (r.get('clicks') or 0) and not (r.get('shows_410') or 0)
              and (r.get('shows_1150') or 0) > 0]

    def lst(items, empty):
        if not items:
            return '<p class="muted">%s</p>' % empty
        return '<ul class="lst">' + ''.join(
            '<li><span class="lst__p">%s</span><span class="lst__n">%s показов · поз. %s</span></li>'
            % (E(i['name']), fmt(i.get('shows')), fmt(i.get('pos'), 1)) for i in items) + '</ul>'

    return f"""
<section><h2>Страницы: сводка за период</h2><div class="cards">{cards}</div></section>

<section><h2>Все страницы, что показывались в выдаче</h2>
<div class="scroll"><table>
<thead><tr><th>Страница</th><th class="r">Показы</th><th class="r">Клики</th><th class="r">CTR</th><th class="r">Ср. позиция</th><th>Позиции</th></tr></thead>
<tbody>{rows}</tbody></table></div>
<div class="legend"><span><i class="bar--t3"></i>топ-3</span><span><i class="bar--t10"></i>4–10</span><span><i class="bar--t50"></i>11–50</span></div>
</section>

<section><h2>На что смотреть</h2>
<div class="two">
<div><h3>Уже приносят клики</h3>{lst(работают, 'кликов за период нет')}</div>
<div><h3>Показы в топ-10, но без кликов</h3>{lst(близко, 'таких страниц нет')}</div>
<div><h3>Показы за пределами топ-10</h3>{lst(далеко, 'таких страниц нет')}</div>
</div></section>"""


QGROUPS = [
    ('Брендовые', ['сфера', 'проектирование-под-ключ', 'под-ключ.рф']),
    ('С городом или регионом', ['клин', 'истр', 'солнечногорск', 'люберц', 'егорьевск', 'колюбакино',
                                'кашин', 'чехов', 'москв', 'подмосков', 'тверск', 'область']),
    ('Что такое РНС (справочные)', ['что такое', 'расшифров', 'это ', ' это', 'аббревиатур', 'значит']),
    ('Разрешение на строительство', ['разрешен', 'рнс', 'гпзу', 'градостроительн', 'уведомлен']),
    ('Проектирование и документация', ['проект', 'документац', 'изыскан', 'экспертиз', 'смет']),
]


def qgroup(text):
    t = ' ' + text.lower() + ' '
    for name, keys in QGROUPS:
        if any(k in t for k in keys):
            return name
    return 'Прочее'


def queries_section(recs, title='Поисковые запросы'):
    recs = sorted(recs, key=lambda r: (r.get('shows') or 0), reverse=True)
    shows = sum(r.get('shows') or 0 for r in recs)
    clicks = sum(r.get('clicks') or 0 for r in recs)
    ctr = 100.0 * clicks / shows if shows else None
    pos = (sum((r.get('pos') or 0) * (r.get('shows') or 0) for r in recs) / shows) if shows else None
    top10 = sum((r.get('shows_1') or 0) + (r.get('shows_23') or 0) + (r.get('shows_410') or 0) for r in recs)

    cards = ''.join([
        card('Запросов показывалось', fmt(len(recs))),
        card('Показов', fmt(shows)),
        card('Кликов', fmt(clicks)),
        card('CTR', fmt(ctr, 2) + ' %' if ctr is not None else '—'),
        card('Средняя позиция', fmt(pos, 1)),
        card('Показов в топ-10', fmt(top10), '%.0f%% от всех' % (100.0 * top10 / shows) if shows else ''),
    ])

    # группировка по вхождению слов — простая разбивка, чтобы видеть структуру спроса
    groups = {}
    for r in recs:
        g = groups.setdefault(qgroup(r['name']), {'n': 0, 'shows': 0, 'clicks': 0})
        g['n'] += 1
        g['shows'] += r.get('shows') or 0
        g['clicks'] += r.get('clicks') or 0
    grows = ''.join(
        '<tr><td>%s</td><td class="r">%s</td><td class="r">%s</td><td class="r">%s</td><td class="r">%s</td></tr>'
        % (E(name), fmt(g['n']), fmt(g['shows']),
           '%.0f %%' % (100.0 * g['shows'] / shows) if shows else '—', fmt(g['clicks']))
        for name, g in sorted(groups.items(), key=lambda kv: kv[1]['shows'], reverse=True))

    main = [r for r in recs if (r.get('shows') or 0) >= 2]
    tail = [r for r in recs if (r.get('shows') or 0) < 2]
    rows = ''.join(
        '<tr><td class="p"><span>%s</span></td><td class="r">%s</td><td class="r">%s</td>'
        '<td class="r">%s</td><td class="r">%s</td><td class="b">%s</td></tr>'
        % (E(r['name']), fmt(r.get('shows')), fmt(r.get('clicks')),
           fmt(r.get('ctr'), 1) + ' %' if r.get('ctr') is not None else '—',
           fmt(r.get('pos'), 1), bar(r))
        for r in main)
    if tail:
        rows += ('<tr class="tail"><td colspan="6">ещё %d запросов с одним показом — суммарно %s показов, %s кликов</td></tr>'
                 % (len(tail), fmt(sum(r.get('shows') or 0 for r in tail)),
                    fmt(sum(r.get('clicks') or 0 for r in tail))))

    сработали = [r for r in recs if (r.get('clicks') or 0) > 0]
    близко = [r for r in recs if not (r.get('clicks') or 0) and (r.get('shows_410') or 0) >= 2]

    def lst(items, empty):
        if not items:
            return '<p class="muted">%s</p>' % empty
        return '<ul class="lst">' + ''.join(
            '<li><span class="lst__p">%s</span><span class="lst__n">%s показов · поз. %s</span></li>'
            % (E(i['name']), fmt(i.get('shows')), fmt(i.get('pos'), 1)) for i in items[:12]) + '</ul>'

    return f"""
<section><h2>{E(title)}: сводка за период</h2><div class="cards">{cards}</div></section>

<section><h2>Структура спроса</h2>
<div class="scroll"><table>
<thead><tr><th>Группа запросов</th><th class="r">Запросов</th><th class="r">Показы</th><th class="r">Доля показов</th><th class="r">Клики</th></tr></thead>
<tbody>{grows}</tbody></table></div>
<p class="muted note-s">Разбивка простая — по вхождению слов в текст запроса. Нужна, чтобы видеть, за чем именно приходят.</p>
</section>

<section><h2>Запросы: от двух показов и выше</h2>
<div class="scroll"><table>
<thead><tr><th>Запрос</th><th class="r">Показы</th><th class="r">Клики</th><th class="r">CTR</th><th class="r">Ср. позиция</th><th>Позиции</th></tr></thead>
<tbody>{rows}</tbody></table></div>
<div class="legend"><span><i class="bar--t3"></i>топ-3</span><span><i class="bar--t10"></i>4–10</span><span><i class="bar--t50"></i>11–50</span></div>
</section>

<section><h2>Запросы: на что смотреть</h2>
<div class="two">
<div><h3>Дали клики</h3>{lst(сработали, 'кликов за период нет')}</div>
<div><h3>Показы в топ-10, но без кликов</h3>{lst(близко, 'таких запросов нет')}</div>
</div></section>"""


# ── выводы, точки роста и план ──────────────────────────────────────────────

def plural(n, one, few, many):
    """«1 запрос, 2 запроса, 23 запроса, 5 запросов» — чтобы выводы читались."""
    n = int(round(n or 0))
    if 11 <= n % 100 <= 14:
        w = many
    elif n % 10 == 1:
        w = one
    elif 2 <= n % 10 <= 4:
        w = few
    else:
        w = many
    return '%s %s' % (fmt(n), w)


def sitemap_paths():
    """Пути из собранного sitemap — чтобы увидеть страницы, которых нет в выдаче."""
    f = os.path.join(ROOT, 'out', 'sitemap.xml')
    if not os.path.exists(f):
        return []
    xml = open(f, encoding='utf-8').read()
    out = []
    for loc in re.findall(r'<loc>([^<]+)</loc>', xml):
        m = re.match(r'https?://[^/]+(/.*)$', loc.strip())
        out.append(m.group(1) if m else '/')
    return out


def conclusions(pages, queries, with_plan=False):
    """Разбор выгрузки: только то, что считается из цифр этого же периода.

    По умолчанию в отчёт идут одни выводы. Точки роста и план — по ключу --plan:
    они живут в docs/seo-tochki-rosta.md и в отчёте для клиента обычно лишние.
    """
    facts, growth, plan = [], [], []

    shows = sum(r.get('shows') or 0 for r in pages) or sum(r.get('shows') or 0 for r in queries)
    clicks = sum(r.get('clicks') or 0 for r in pages) or sum(r.get('clicks') or 0 for r in queries)
    ctr = 100.0 * clicks / shows if shows else 0
    pos = (sum((r.get('pos') or 0) * (r.get('shows') or 0) for r in pages) / shows) if (pages and shows) else None
    top10 = sum((r.get('shows_1') or 0) + (r.get('shows_23') or 0) + (r.get('shows_410') or 0) for r in pages)

    if shows:
        facts.append('%s, %s — CTR %.2f %%%s. Видимость есть, но объём поиска пока небольшой: '
                     'выводы по конверсии на таких числах делать рано.'
                     % (plural(shows, 'показ', 'показа', 'показов'),
                        plural(clicks, 'клик', 'клика', 'кликов'),
                        ctr, (', средняя позиция %s' % fmt(pos, 1)) if pos else ''))
    if pages and shows:
        facts.append('В топ-10 попадает %s из %s показов (%.0f %%) — сайт уже виден, вопрос не в индексации, '
                     'а в том, по каким запросам эта видимость.' % (fmt(top10), fmt(shows), 100.0 * top10 / shows))

    # структура спроса
    if queries:
        qshows = sum(r.get('shows') or 0 for r in queries)
        g = {}
        for r in queries:
            d = g.setdefault(qgroup(r['name']), [0, 0, 0])
            d[0] += 1
            d[1] += r.get('shows') or 0
            d[2] += r.get('clicks') or 0
        for name, (n, sh, cl) in sorted(g.items(), key=lambda kv: -kv[1][1])[:2]:
            share = 100.0 * sh / qshows if qshows else 0
            if share >= 20:
                facts.append('Группа «%s» — %.0f %% всех показов (%s, %s, %s).'
                             % (name, share, plural(n, 'запрос', 'запроса', 'запросов'),
                                plural(sh, 'показ', 'показа', 'показов'),
                                plural(cl, 'клик', 'клика', 'кликов')))
        spr = g.get('Что такое РНС (справочные)')
        if spr and qshows and 100.0 * spr[1] / qshows >= 20 and spr[2] == 0:
            facts.append('Справочные запросы дают показы, но не дают кликов: человек выясняет значение аббревиатуры, '
                         'подрядчика он не ищет. Такой трафик не превращается в заявки, даже если поднять позиции.')
            growth.append('Развести интенты: в статье о разрешении на строительство дать короткий ответ в первом экране '
                          '(люди ищут определение) и рядом — переход на страницу услуги для тех, кто пришёл за работой.')
        ком = [r for r in queries if qgroup(r['name']) in ('Разрешение на строительство', 'Проектирование и документация')]
        ком_sh = sum(r.get('shows') or 0 for r in ком)
        ком_cl = sum(r.get('clicks') or 0 for r in ком)
        if ком:
            facts.append('Коммерческие запросы (проектирование и получение РНС) — %s и %s: '
                         'именно этот срез стоит растить, остальное фон.'
                         % (plural(ком_sh, 'показ', 'показа', 'показов'),
                            plural(ком_cl, 'клик', 'клика', 'кликов')))

    # страницы: где потенциал
    if pages:
        нет_кликов_топ = sorted([r for r in pages if not (r.get('clicks') or 0) and (r.get('shows_410') or 0) >= 2],
                                key=lambda r: -(r.get('shows') or 0))[:5]
        граница = sorted([r for r in pages if (r.get('shows_1150') or 0) >= 2 and not (r.get('clicks') or 0)],
                         key=lambda r: -(r.get('shows_1150') or 0))[:5]
        if нет_кликов_топ:
            growth.append('Показы в первой десятке без единого клика: %s. Позиции есть — не срабатывает сниппет: '
                          'заголовок и описание не отвечают на запрос.'
                          % ', '.join('<code>%s</code>' % E(r['name']) for r in нет_кликов_топ))
        if граница:
            growth.append('На границе первой страницы (показы в зоне 11–50): %s. Это ближайший резерв: '
                          'дополнить текст, усилить перелинковку и внутренние ссылки на них.'
                          % ', '.join('<code>%s</code>' % E(r['name']) for r in граница))

        sm = sitemap_paths()
        if sm:
            seen = {r['name'].rstrip('/') + '/' for r in pages}
            missing = [u for u in sm if u.rstrip('/') + '/' not in seen]
            if missing:
                growth.append('Ни разу не показывались за период %s из %s страниц карты сайта — среди них %s. '
                              'Часть просто моложе периода выгрузки, остальные стоит отправить на переобход.'
                              % (fmt(len(missing)), fmt(len(sm)),
                                 ', '.join('<code>%s</code>' % E(u) for u in missing[:6]) + ('…' if len(missing) > 6 else '')))

    # план — привязан к тому, что выше
    plan = [
        'Перевыгрузить статистику через две недели тем же составом отчётов и сравнить: '
        'страницы кластеров выложены недавно, позиции ещё набираются.',
        'Переписать title и description у страниц с показами в топ-10 без кликов — по одному запросу, '
        'который их приводит, а не «под всё сразу».',
        'Отправить на переобход страницы, которых нет в выдаче: <code>node scripts/indexnow.mjs &lt;пути&gt;</code> '
        'плюс переобход в Вебмастере.',
        'Держать в фокусе коммерческий срез: страницы направлений и получения РНС по типам объектов. '
        'Справочный трафик наращивать только как источник переходов на услуги.',
        'Следующие статьи брать из очереди <code>docs/content-plan/04-sait.md</code> — под запросы, '
        'которые уже дают показы, а не под новые темы «с нуля».',
    ]

    def ul(items):
        return '<ol class="concl">' + ''.join('<li>%s</li>' % i for i in items) + '</ol>'

    out = ('<section><h2>Выводы</h2>' + ul(facts) +
           '<p class="muted note-s">Посчитано по этой выгрузке — при следующей пересобирается заново.</p></section>')
    if with_plan:
        if growth:
            out += '<section><h2>Точки роста</h2>' + ul(growth) + '</section>'
        out += '<section><h2>Что делаем дальше</h2>' + ul(plan) + '</section>'
    return out



def dynamics_section(weeks):
    """Как менялись цифры от недели к неделе."""
    cur = totals(weeks[-1]['pages'] or weeks[-1]['queries'])
    prev = totals(weeks[-2]['pages'] or weeks[-2]['queries']) if len(weeks) > 1 else None

    def c(label, value, was, digits=0, invert=False, suffix=''):
        v = '—' if value is None else (('%.*f' % (digits, value)) if digits else fmt(value))
        return ('<div class="card"><div class="card__l">%s</div><div class="card__v">%s%s</div>'
                '<div class="card__n">%s</div></div>'
                % (E(label), E(v), E(suffix),
                   delta_html(value, was.get(label_key(label)) if was else None, digits, invert)))

    keys = [('Показов', 'shows', 0, False, ''), ('Кликов', 'clicks', 0, False, ''),
            ('CTR', 'ctr', 2, False, ' %'), ('Средняя позиция', 'pos', 1, True, ''),
            ('Страниц в выдаче', 'n', 0, False, '')]
    cards = ''
    for label, key, digits, invert, suffix in keys:
        v = cur.get(key)
        w = prev.get(key) if prev else None
        vs = '—' if v is None else (('%.*f' % (digits, v)) if digits else fmt(v))
        cards += ('<div class="card"><div class="card__l">%s</div><div class="card__v">%s%s</div>'
                  '<div class="card__n">%s</div></div>'
                  % (E(label), E(vs), E(suffix), delta_html(v, w, digits, invert)))

    rows = ''
    for i, wk in enumerate(weeks):
        t = totals(wk['pages'] or wk['queries'])
        tq = totals(wk['queries']) if wk['queries'] else None
        prevt = totals(weeks[i - 1]['pages'] or weeks[i - 1]['queries']) if i else None
        rows += ('<tr><td>%s</td><td class="r">%s %s</td><td class="r">%s %s</td><td class="r">%s</td>'
                 '<td class="r">%s %s</td><td class="r">%s</td><td class="r">%s</td></tr>'
                 % (E(human_period(wk['period'])),
                    fmt(t['shows']), delta_html(t['shows'], prevt['shows'] if prevt else None),
                    fmt(t['clicks']), delta_html(t['clicks'], prevt['clicks'] if prevt else None),
                    (fmt(t['ctr'], 2) + ' %') if t['ctr'] is not None else '—',
                    fmt(t['pos'], 1), delta_html(t['pos'], prevt['pos'] if prevt else None, 1, True),
                    fmt(t['n']), fmt(tq['n']) if tq else '—'))

    charts = (spark_weeks(weeks, 'shows', 'Показы по неделям')
              + spark_weeks(weeks, 'clicks', 'Клики по неделям', color='#ff5a1f')
              + spark_weeks(weeks, 'pos', 'Средняя позиция (линия вверх — позиции лучше)', color='#5b6cff', digits=1, invert=True))

    return f"""
<section><h2>Неделя {E(human_period(weeks[-1]['period']))}</h2>
<p class="lead">Цифры последней выгрузки и изменение к предыдущей неделе.</p>
<div class="cards">{cards}</div></section>

<section><h2>Динамика по неделям</h2>
{charts}
<div class="scroll"><table>
<thead><tr><th>Неделя</th><th class="r">Показы</th><th class="r">Клики</th><th class="r">CTR</th>
<th class="r">Ср. позиция</th><th class="r">Страниц</th><th class="r">Запросов</th></tr></thead>
<tbody>{rows}</tbody></table></div>
</section>"""


def label_key(label):
    return {'Показов': 'shows', 'Кликов': 'clicks', 'CTR': 'ctr',
            'Средняя позиция': 'pos', 'Страниц в выдаче': 'n'}.get(label, label)


def movers_section(weeks, field, title, limit=10):
    """Что выросло, что упало, что появилось и что пропало."""
    cur = by_name(weeks[-1][field])
    prev = by_name(weeks[-2][field]) if len(weeks) > 1 else {}
    grew, fell, new, gone = [], [], [], []
    for name, r in cur.items():
        p = prev.get(name)
        if not p:
            new.append(r)
            continue
        d = (r.get('shows') or 0) - (p.get('shows') or 0)
        if d > 0: grew.append((d, r, p))
        elif d < 0: fell.append((d, r, p))
    for name, p in prev.items():
        if name not in cur:
            gone.append(p)
    grew.sort(key=lambda x: -x[0]); fell.sort(key=lambda x: x[0])
    new.sort(key=lambda r: -(r.get('shows') or 0)); gone.sort(key=lambda r: -(r.get('shows') or 0))

    def rows(items, with_delta=True):
        if not items:
            return '<tr><td colspan="4" class="muted">нет</td></tr>'
        out = ''
        for it in items[:limit]:
            if with_delta:
                d, r, p = it
                out += ('<tr><td class="p"><span>%s</span></td><td class="r">%s %s</td>'
                        '<td class="r">%s</td><td class="r">%s %s</td></tr>'
                        % (E(r['name']), fmt(r.get('shows')), delta_html(r.get('shows'), p.get('shows')),
                           fmt(r.get('clicks')), fmt(r.get('pos'), 1),
                           delta_html(r.get('pos'), p.get('pos'), 1, True)))
            else:
                r = it
                out += ('<tr><td class="p"><span>%s</span></td><td class="r">%s</td>'
                        '<td class="r">%s</td><td class="r">%s</td></tr>'
                        % (E(r['name']), fmt(r.get('shows')), fmt(r.get('clicks')), fmt(r.get('pos'), 1)))
        return out

    head = '<thead><tr><th>%s</th><th class="r">Показы</th><th class="r">Клики</th><th class="r">Ср. позиция</th></tr></thead>' % E(title)
    return f"""
<section><h2>{E(title)}: что изменилось за неделю</h2>
<div class="two two--wide">
  <div><h3>Выросли по показам</h3><div class="scroll"><table>{head}<tbody>{rows(grew)}</tbody></table></div></div>
  <div><h3>Просели</h3><div class="scroll"><table>{head}<tbody>{rows(fell)}</tbody></table></div></div>
</div>
<div class="two two--wide" style="margin-top:18px">
  <div><h3>Появились впервые</h3><div class="scroll"><table>{head}<tbody>{rows(new, False)}</tbody></table></div></div>
  <div><h3>Пропали из выдачи</h3><div class="scroll"><table>{head}<tbody>{rows(gone, False)}</tbody></table></div></div>
</div></section>"""


def week_conclusions(weeks):
    """Выводы по динамике — считаются, а не пишутся руками."""
    facts = []
    cur, prev = weeks[-1], (weeks[-2] if len(weeks) > 1 else None)
    t = totals(cur['pages'] or cur['queries'])
    p = totals(prev['pages'] or prev['queries']) if prev else None

    facts.append('Неделя %s: %s, %s, CTR %s, средняя позиция %s.'
                 % (human_period(cur['period']),
                    plural(t['shows'], 'показ', 'показа', 'показов'),
                    plural(t['clicks'], 'клик', 'клика', 'кликов'),
                    (fmt(t['ctr'], 2) + ' %') if t['ctr'] is not None else '—', fmt(t['pos'], 1)))

    if p:
        ds = t['shows'] - p['shows']
        dc = t['clicks'] - p['clicks']
        facts.append('К прошлой неделе показы %s на %s, клики %s на %s.'
                     % ('выросли' if ds > 0 else ('упали' if ds < 0 else 'не изменились'),
                        plural(abs(ds), 'показ', 'показа', 'показов'),
                        'выросли' if dc > 0 else ('упали' if dc < 0 else 'не изменились'),
                        plural(abs(dc), 'клик', 'клика', 'кликов')))
        if t['pos'] and p['pos']:
            dp = t['pos'] - p['pos']
            if abs(dp) >= 0.3:
                facts.append('Средняя позиция %s с %s до %s — %s.'
                             % ('улучшилась' if dp < 0 else 'ухудшилась', fmt(p['pos'], 1), fmt(t['pos'], 1),
                                'сайт показывается выше' if dp < 0 else 'сайт показывается ниже'))

        curn, prevn = by_name(cur['pages']), by_name(prev['pages'])
        new = [n for n in curn if n not in prevn]
        gone = [n for n in prevn if n not in curn]
        if new:
            facts.append('Впервые показались %s: %s.'
                         % (plural(len(new), 'страница', 'страницы', 'страниц'),
                            ', '.join(sorted(new, key=lambda n: -(curn[n].get('shows') or 0))[:4])))
        if gone:
            facts.append('Перестали показываться %s: %s. На таких объёмах это чаще колебание выдачи, чем потеря позиций.'
                         % (plural(len(gone), 'страница', 'страницы', 'страниц'),
                            ', '.join(sorted(gone, key=lambda n: -(prevn[n].get('shows') or 0))[:4])))

    if cur['queries']:
        qt = totals(cur['queries'])
        g = {}
        for r in cur['queries']:
            d = g.setdefault(qgroup(r['name']), [0, 0])
            d[0] += r.get('shows') or 0
            d[1] += r.get('clicks') or 0
        top = sorted(g.items(), key=lambda kv: -kv[1][0])[:1]
        if top and qt['shows']:
            name, (sh, cl) = top[0]
            facts.append('Больше всего показов даёт группа «%s» — %.0f %% (%s, %s).'
                         % (name, 100.0 * sh / qt['shows'],
                            plural(sh, 'показ', 'показа', 'показов'),
                            plural(cl, 'клик', 'клика', 'кликов')))

    total_weeks = len(weeks)
    if total_weeks >= 2:
        first, last = totals(weeks[0]['pages']), totals(weeks[-1]['pages'])
        if first['shows']:
            facts.append('За %s наблюдений показы изменились с %s до %s.'
                         % (plural(total_weeks, 'неделю', 'недели', 'недель'),
                            fmt(first['shows']), fmt(last['shows'])))

    items = ''.join('<li>%s</li>' % E(f) for f in facts)
    return ('<section><h2>Выводы</h2><ol class="concl">%s</ol>'
            '<p class="muted note-s">Посчитано по истории выгрузок: %s. '
            'Каждая новая выгрузка добавляется к предыдущим, старые данные сохраняются.</p></section>'
            % (items, ', '.join(human_period(w['period']) for w in weeks)))


def card(label, value, note=''):
    return ('<div class="card"><div class="card__l">%s</div><div class="card__v">%s</div>'
            '<div class="card__n">%s</div></div>' % (E(label), E(value), E(note)))


CSS = """
:root{--ink:#0a0b12;--indigo:#2b36ff;--indigo2:#5b6cff;--orange:#ff5a1f;--line:#e3e6ef;--mist:#f4f5f9;--muted:#5c6374;--paper:#fff}
*{box-sizing:border-box}
body{margin:0;padding:34px 20px 64px;background:var(--mist);color:#15171f;
 font:400 15px/1.55 'Manrope',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif}
.wrap{max-width:1000px;margin:0 auto}
.head{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:22px;flex-wrap:wrap}
.head img{height:38px;width:auto}
h1{font-size:27px;line-height:1.2;letter-spacing:-.02em;margin:0 0 4px}
.sub{color:var(--muted);font-size:14px}
section{background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:24px 26px;margin-bottom:18px}
h2{font-size:18px;margin:0 0 16px;letter-spacing:-.01em}
h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:0 0 10px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.card{background:var(--mist);border-radius:14px;padding:14px 16px}
.card__l{font-size:12.5px;color:var(--muted)}
.card__v{font-size:27px;font-weight:800;letter-spacing:-.03em;margin:3px 0 2px}
.card__n{font-size:12px;color:var(--muted)}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
th{font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);font-weight:700}
td.r,th.r{text-align:right}
td.p span{display:inline-block;max-width:360px;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom;white-space:nowrap}
tbody tr:hover{background:#fafbff}
.bar{display:inline-flex;width:120px;height:8px;border-radius:99px;overflow:hidden;background:var(--mist)}
.bar i{display:block;height:100%}
.bar--t3{background:var(--indigo)}.bar--t10{background:var(--indigo2)}.bar--t50{background:#c9cee6}
.legend{display:flex;gap:18px;margin-top:12px;font-size:12.5px;color:var(--muted)}
.legend i{display:inline-block;width:14px;height:8px;border-radius:99px;margin-right:6px;vertical-align:middle}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px}
.two--wide{grid-template-columns:repeat(auto-fit,minmax(340px,1fr))}
.d{font-size:12px;font-weight:700}
.d--up{color:#0a8f4c}.d--down{color:#c02626}.d--0{color:var(--muted);font-weight:600}
.d--new{color:var(--indigo)}
.chart{margin-bottom:14px;background:var(--mist);border-radius:12px;padding:12px 14px 6px}
.chart__t{font-size:12.5px;color:var(--muted);margin-bottom:4px}
.chart svg{width:100%;height:auto;display:block;overflow:visible}
.lst{list-style:none;margin:0;padding:0;font-size:14px}
.lst li{padding:7px 0;border-bottom:1px solid var(--line)}
.lst__p{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lst__n{font-size:12px;color:var(--muted)}
.muted{color:var(--muted)}
.note-s{font-size:12.5px;margin:12px 0 0}
.concl{margin:0;padding-left:22px;font-size:14.5px}
.concl li{padding:7px 0;line-height:1.55}
.concl li::marker{color:var(--indigo);font-weight:800}
.concl code{background:var(--mist);border-radius:6px;padding:1px 6px;font-size:13px;font-family:ui-monospace,Menlo,Consolas,monospace}
tr.tail td{color:var(--muted);font-size:13px;background:var(--mist)}
footer{text-align:center;color:var(--muted);font-size:12.5px;margin-top:22px}
@media print{body{background:#fff;padding:0}section{break-inside:avoid}td.p span{max-width:none}}
"""


def main():
    argv = sys.argv[1:]
    out = None
    if '-o' in argv:
        i = argv.index('-o')
        out = argv[i + 1] if len(argv) > i + 1 else None
        del argv[i:i + 2]
    args = [a for a in argv if not a.startswith('-')]

    weeks = history_load()

    pages, queries, empty = [], [], []
    period = ''
    for p in args:
        rows = load(p)
        kind, recs = parse(rows)
        base = os.path.basename(p)
        if not recs:
            empty.append(base)
            continue
        for r in recs:
            if r.get('range'):
                period = r['range']
        (pages if kind == 'pages' else queries).extend(recs)
        print('%-28s %s, записей: %d' % (base[:28], 'страницы' if kind == 'pages' else 'запросы', len(recs)))

    if empty:
        # Пустые файлы Вебмастера (заглушка empty.tsv) в отчёт не выносим —
        # это техническая деталь выгрузки, читателю отчёта она не нужна.
        print('Пропущено пустых файлов: %d' % len(empty))

    if args:
        if not period:
            print('В выгрузках нет периода — не могу понять, за какую неделю данные.')
            sys.exit(1)
        known = [w['period'] for w in weeks]
        weeks = history_add(weeks, period, pages, queries)
        history_save(weeks)
        print('%s неделя %s. Всего недель в истории: %d'
              % ('Обновлена' if period in known else 'Добавлена', human_period(period), len(weeks)))
    elif not weeks:
        print(__doc__)
        sys.exit(1)

    if not out:
        out = os.path.join(ROOT, 'reports', 'webmaster', 'otchet-poiskovaya-statistika.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)

    last = weeks[-1]
    body = dynamics_section(weeks)
    if last['pages']:
        body += pages_section(last['pages'])
        if len(weeks) > 1:
            body += movers_section(weeks, 'pages', 'Страницы')
    if last['queries']:
        body += queries_section(last['queries'])
        if len(weeks) > 1:
            body += movers_section(weeks, 'queries', 'Запросы')
    body += week_conclusions(weeks)
    if '--plan' in sys.argv:
        body += conclusions(last['pages'], last['queries'], with_plan=True)

    logo = logo_data_uri()
    doc = f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Поисковая статистика — {E(human_period(last['period']))}</title>
<style>{CSS}</style></head><body><div class="wrap">
<div class="head">
  <div><h1>Поисковая статистика</h1>
  <div class="sub">проектирование-под-ключ.рф · {E(human_period(last['period']))} · {E(plural(len(weeks), 'неделя', 'недели', 'недель'))} в истории · обновлено {datetime.now().strftime('%d.%m.%Y')}</div></div>
  {'<img src="' + logo + '" alt="Сфера">' if logo else ''}
</div>
{body}
<footer>Источник — выгрузки Яндекс.Вебмастера. Собрано скриптом scripts/webmaster-report.py</footer>
</div></body></html>"""

    open(out, 'w', encoding='utf-8').write(doc)
    print('Отчёт: %s (%.0f КБ)' % (os.path.relpath(out, ROOT), os.path.getsize(out) / 1024))


if __name__ == '__main__':
    main()
