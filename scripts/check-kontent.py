#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ревизия всего контента разом: что не пройдёт выкладку и что надо посмотреть.

Машинная часть проверки, которую бессмысленно делать глазами: длины,
комплектность полей, метки, запреты по рубрикам, битые внутренние ссылки.
Смысл, интонацию и правду фактов она не проверяет — это работа агента
`redaktor` (.claude/agents/redaktor.md), который её и запускает.

    python3 scripts/check-kontent.py              # всё
    python3 scripts/check-kontent.py kanaly       # только посты каналов
    python3 scripts/check-kontent.py sait dzen vc geo
    python3 scripts/check-kontent.py --only-errors

Выход: 1, если есть ошибки — так проверку можно вешать на выкладку.

Почему именно эти проверки. Каждая стоит за случаем, который уже был:
пост на 1001 знак Telegram разорвал надвое; дайджест без меток не попал
в отчёт по площадкам; статья без обложки собралась, но в ленте выглядела
пустой; рисованная картинка на посте «из практики» выдавала себя за
объект клиента.
"""

import glob
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Подпись компании добавляется очередью при публикации, в тексте её нет.
SIGN = 130
POST_LIMIT = 1000          # больше — Telegram рвёт пост с картинкой надвое
POST_TEXT = 820            # столько остаётся на текст

# Рубрики, где рисованная картинка запрещена по смыслу: она выдаёт себя
# за объект или документ клиента.
NO_DRAWN = {'keis', 'dokument', 'praktika', 'takne'}
SLOTS = {0: 'statya', 2: 'tema', 4: 'digest'}   # пн / ср / пт

ERR, WARN = 'ОШИБКА', 'смотреть'
found = []


def say(level, area, name, text):
    found.append((level, area, name, text))


def fm(path):
    """Фронтматтер и тело. Намеренно простой разбор: все наши файлы
    плоские, а тащить yaml ради шести полей незачем."""
    t = io.open(path, encoding='utf-8').read()
    m = re.match(r'^---\n(.*?)\n---\n?(.*)$', t, re.S)
    if not m:
        return {}, t.strip(), t
    meta, body = {}, m.group(2).strip()
    key = None
    for line in m.group(1).split('\n'):
        if re.match(r'^\s*-\s', line) and key:
            meta.setdefault(key + '[]', []).append(line.strip()[2:].strip())
            continue
        i = line.find(':')
        if i < 1:
            continue
        key = line[:i].strip()
        meta[key] = line[i + 1:].strip().strip('"\'')
    return meta, body, t


def dow(d, m, y):
    """День недели без календарных модулей: нужен только номер."""
    import datetime
    return datetime.date(y, m, d).weekday()


# ── посты каналов ─────────────────────────────────────────────────────
CTA = r'пришлите|напишите|обращайтесь|позвоните|звоните|приходите'


def check_kanaly():
    dates = {}
    for p in sorted(glob.glob(os.path.join(ROOT, 'content/max/posts/*.md'))):
        n = os.path.basename(p)
        meta, body, _ = fm(p)
        at = meta.get('at', '')
        rub = meta.get('rubric', '')

        # Заказчик 20.11.2026: каждый пост канала подводит к обращению.
        # Дайджест — список ссылок, к нему правило не относится.
        # Вышедшие посты не переписываем — правило для тех, что впереди.
        _d = re.match(r'(\d{2})\.(\d{2})\.(\d{4})', at)
        _ahead = bool(_d) and (int(_d.group(3)), int(_d.group(2)), int(_d.group(1))) >= \
            tuple(int(x) for x in __import__('datetime').date.today().isoformat().split('-'))
        if _ahead and rub != 'digest' and 'ЗАГОТОВКА' not in body:
            tail = [x for x in body.strip().split('\n\n') if x.strip()][-1:] or ['']
            if not re.search(CTA, tail[0].lower()):
                say(ERR, 'каналы', n, 'нет призыва в конце: «пришлите кадастровый номер…» или «напишите нам…»')

        if not at:
            say(ERR, 'каналы', n, 'нет времени выхода (поле at)')
        else:
            dm = re.match(r'(\d{2})\.(\d{2})\.(\d{4})', at)
            if not dm:
                say(ERR, 'каналы', n, 'время выхода не читается: %s' % at)
            else:
                d, mo, y = int(dm.group(1)), int(dm.group(2)), int(dm.group(3))
                dates.setdefault(at[:10], []).append(n)
                w = dow(d, mo, y)
                if w not in SLOTS:
                    say(WARN, 'каналы', n, 'день не из сетки пн/ср/пт')
                elif rub and rub != SLOTS[w] and not (w == 2 and rub != 'digest'):
                    say(WARN, 'каналы', n,
                        'слот %s ждёт рубрику «%s», стоит «%s»'
                        % (at[:10], SLOTS[w], rub))

        total = len(body) + SIGN
        if len(body) > POST_TEXT:
            lvl = ERR if total > POST_LIMIT else WARN
            say(lvl, 'каналы', n,
                'текст %d знаков, с подписью %d — предел %d'
                % (len(body), total, POST_LIMIT))

        if not meta.get('visual') and not meta.get('bg'):
            say(WARN, 'каналы', n, 'не сказано, какая нужна картинка (visual/bg)')
        vis = meta.get('visual', '')
        if meta.get('bg') and rub in NO_DRAWN:
            say(ERR, 'каналы', n,
                'рубрика «%s» — рисованная карточка запрещена, нужен снимок' % rub)
        if meta.get('bg') and 'не генерировать' in vis:
            say(ERR, 'каналы', n,
                'в visual сказано не генерировать, а карточка рисуется (поле bg)')
        if meta.get('bg'):
            bgf = os.path.join(ROOT, 'content/max/bg', meta['bg'] + '.jpg')
            if not os.path.exists(bgf):
                say(ERR, 'каналы', n, 'фона %s.jpg нет в content/max/bg' % meta['bg'])

        if rub == 'digest':
            if 'ЗАГОТОВКА' in body:
                say(WARN, 'каналы', n, 'дайджест ещё заготовка — заполнить перед выходом')
            links = re.findall(r'https?://\S+', body)
            noutm = [l for l in links if '{utm}' not in l and 'vc.ru' not in l]
            if noutm:
                say(ERR, 'каналы', n,
                    'ссылка без метки {utm}: %s' % noutm[0][:60])

    for d, names in dates.items():
        if len(names) > 1:
            say(ERR, 'каналы', d, 'на один день два поста: %s' % ', '.join(names))


# ── статьи сайта ──────────────────────────────────────────────────────
NEED = ['title', 'metaTitle', 'description', 'keywords', 'category',
        'order', 'date', 'cover']


def check_sait():
    slugs, orders = set(), {}
    files = sorted(glob.glob(os.path.join(ROOT, 'content/articles/*.md')))
    for p in files:
        slugs.add(os.path.basename(p)[:-3])
    for p in files:
        n = os.path.basename(p)
        meta, body, raw = fm(p)
        for k in NEED:
            if not meta.get(k):
                say(ERR, 'сайт', n, 'нет обязательного поля %s' % k)
        q = raw.count('- question:')
        if q < 3:
            say(ERR, 'сайт', n, 'в FAQ %d вопросов, нужно 3–4' % q)
        elif q > 4:
            say(WARN, 'сайт', n, 'в FAQ %d вопросов — обычно хватает 3–4' % q)

        d = meta.get('description', '')
        if d and not (150 <= len(d) <= 260):
            say(WARN, 'сайт', n, 'description %d знаков, норма 150–250' % len(d))
        kw = [x for x in meta.get('keywords', '').split(',') if x.strip()]
        if kw and not (5 <= len(kw) <= 9):
            say(WARN, 'сайт', n, 'ключей %d, норма 5–9' % len(kw))

        o = meta.get('order', '')
        if o.isdigit():
            orders.setdefault(int(o), []).append(n)

        cov = meta.get('cover', '')
        if cov and not os.path.exists(os.path.join(ROOT, 'public' + cov)):
            say(ERR, 'сайт', n, 'обложки нет на диске: %s' % cov)

        links = re.findall(r'\]\((/[a-z0-9\-/]*)\)', body)
        inner = [l for l in links if l.startswith('/articles/')]
        if len(links) < 5:
            say(WARN, 'сайт', n, 'ссылок внутрь сайта %d, норма 5–10' % len(links))
        for l in inner:
            s = l.strip('/').split('/')[-1]
            if s and s not in slugs:
                say(ERR, 'сайт', n, 'ссылка на несуществующую статью: %s' % l)

    for o, names in orders.items():
        if len(names) > 1:
            say(ERR, 'сайт', 'order %d' % o, 'одинаковый порядок: %s' % ', '.join(names))


# ── Дзен ──────────────────────────────────────────────────────────────
def check_dzen():
    for p in sorted(glob.glob(os.path.join(ROOT, 'content/dzen/*.md'))):
        n = os.path.basename(p)
        meta, body, _ = fm(p)
        if not meta.get('title'):
            say(ERR, 'дзен', n, 'нет заголовка')
        # 3–5 тыс. — ориентир формата, 2500 и 6000 — границы, за которыми
        # текст уже не читается как статья площадки.
        if len(body) < 2500:
            say(WARN, 'дзен', n, 'текст %d знаков, формат площадки 3–5 тыс.' % len(body))
        if len(body) > 6000:
            say(WARN, 'дзен', n, 'текст %d знаков — длиннее формата' % len(body))
        at = meta.get('at', '')
        dm = re.match(r'(\d{2})\.(\d{2})\.(\d{4})$', at)
        if dm and dow(int(dm.group(1)), int(dm.group(2)), int(dm.group(3))) not in (0, 2, 4):
            say(WARN, 'дзен', n, 'день выхода %s не из сетки пн/ср/пт' % at)
        # Рисованная обложка на бейдже про объект или документ клиента —
        # то же, что рисованная карточка поста: картинка выдаёт себя за
        # чужой объект.
        badge = meta.get('cover_badge', '').lower()
        if any(w in badge for w in ('из практики', 'кейс', 'документ недели')):
            say(WARN, 'дзен', n,
                'бейдж «%s» — обложка не должна выглядеть объектом или документом клиента'
                % meta.get('cover_badge', ''))
        links = re.findall(r'https?://[^\s)]+', body)
        # Статья с датой выхода ещё не опубликована — её можно поправить,
        # поэтому для неё это запрет. Для архива — повод посмотреть.
        lvl = ERR if meta.get('at') else WARN
        if not links:
            say(lvl, 'дзен', n, 'нет ссылки на сайт в финале — канал не попадёт в отчёт')
        for l in links:
            if 'utm_source=dzen' not in l:
                say(lvl, 'дзен', n, 'ссылка без метки utm_source=dzen: %s' % l[:60])
        if meta.get('at'):
            if not meta.get('target'):
                say(WARN, 'дзен', n, 'в плане, но не сказано, на какую страницу ведёт (target)')
            if not meta.get('cover_idea'):
                say(WARN, 'дзен', n, 'в плане, но не описана обложка (cover_idea)')


# ── VC ────────────────────────────────────────────────────────────────
SELL = ['закажите', 'оставьте заявку', 'наши услуги', 'звоните',
        'свяжитесь с нами', 'стоимость работ от']


def check_vc():
    for p in sorted(glob.glob(os.path.join(ROOT, 'content/vc/*.md'))):
        n = os.path.basename(p)
        meta, body, _ = fm(p)
        if 'utm_' in body:
            say(ERR, 'vc', n, 'есть utm-метка — площадка читает это как рекламу')
        links = re.findall(r'https?://[^\s)]+', body)
        if len(links) > 1:
            say(ERR, 'vc', n, 'ссылок %d, площадка терпит одну' % len(links))
        low = body.lower()
        for s in SELL:
            if s in low:
                say(ERR, 'vc', n, 'прямое предложение услуги: «%s»' % s)


# ── Инстаграм ─────────────────────────────────────────────────────────
def check_instagram():
    for p in sorted(glob.glob(os.path.join(ROOT, 'content/instagram/*.md'))):
        n = os.path.basename(p)
        meta, body, _ = fm(p)
        if not meta.get('title'):
            say(ERR, 'инстаграм', n, 'нет заголовка')
        kind = meta.get('type', '')
        if kind not in ('carousel', 'post', 'reels'):
            say(ERR, 'инстаграм', n, 'тип «%s» неизвестен: carousel, post или reels' % kind)
        if not meta.get('visual'):
            say(WARN, 'инстаграм', n, 'не сказано, что на картинке (поле visual)')
        if kind == 'carousel':
            slides = len(re.findall(r'^\*\*Слайд', body, re.M))
            want = meta.get('slides', '')
            if slides < 3:
                say(ERR, 'инстаграм', n, 'в карусели %d слайдов — мало' % slides)
            elif slides > 10:
                say(WARN, 'инстаграм', n, 'слайдов %d: площадка показывает до 10' % slides)
            if want.isdigit() and int(want) != slides:
                say(WARN, 'инстаграм', n,
                    'в поле slides %s, а в тексте %d' % (want, slides))
        # Подпись под постом: длиннее 2200 знаков площадка обрезает.
        cap = re.search(r'\*\*Подпись\.\*\*(.*)$', body, re.S)
        text = cap.group(1) if cap else body
        if len(text) > 2200:
            say(WARN, 'инстаграм', n, 'подпись %d знаков — площадка обрежет' % len(text))


# ── гео-страницы ──────────────────────────────────────────────────────
def check_geo():
    for p in sorted(glob.glob(os.path.join(ROOT, 'content/geo/*.md'))):
        n = os.path.basename(p)
        meta, body, raw = fm(p)
        # У гео-страницы текст собирается шаблоном из полей фронтматтера,
        # поэтому считаем весь файл, а не только тело.
        for k in ('h1', 'lead', 'city'):
            if not meta.get(k):
                say(ERR, 'гео', n, 'нет поля %s — шаблон не соберёт страницу' % k)
        if len(raw) < 3000:
            say(WARN, 'гео', n,
                'файл %d знаков: страница рискует быть подстановкой названия города' % len(raw))
        if meta.get('h1') and '**' not in meta['h1']:
            say(WARN, 'гео', n, 'в заголовке не выделено направление округа')


# ── общие признаки плохого текста ─────────────────────────────────────
SHTAMP = [
    'команда профессионалов', 'индивидуальный подход', 'широкий спектр',
    'динамично развивающ', 'гибкая система скидок', 'высококвалифицированн',
    'на рынке более', 'лидер рынка', 'оптимальное соотношение цены',
    'под ключ в кратчайшие сроки', 'качественно и в срок',
]


# ── запреты заказчика (бриф, вопросы 50 и 72) ─────────────────────────
# Каждая формулировка обещает за орган, называет услугу, которой у
# компании нет, или расходится с её же документами. Уровень ОШИБКА.
ZAPRET = [
    ('без отказов', 'обещание за орган — убрать'),
    ('снятие замечан', 'пишем «устранение замечаний»'),
    ('снятию замечан', 'пишем «устранение замечаний»'),
    ('получим за вас ту', 'технические условия получает заказчик'),
    ('от 15 дней', 'срок до решения руководства — по ценовой модели, 5 месяцев'),
    ('45 рабочих дней', 'срок до решения руководства — по ценовой модели'),
    ('40 рабочих дней', 'срок до решения руководства — по ценовой модели'),
    ('30+ сотруд', 'цифра расходится с внутренним списком'),
    ('sfera-eng.ru', 'сайт — проектирование-под-ключ.рф'),
    ('sfera.emg', 'почта — sfera.eng@yandex.ru'),
]

# Эти слова сами по себе законны: статья вправе объяснять, что такое
# авторский надзор и почему результат никто не гарантирует. Ошибка
# возникает, когда услугу предлагают от своего имени, поэтому запрет
# срабатывает только рядом с «мы», «наш», «ведём», «входит».
ZAPRET_CTX = [
    ('гарантиру', 'решение принимает орган: «готовим, подаём, устраняем замечания»'),
    ('авторский надзор', 'услуги нет: авторский надзор компания не ведёт'),
    ('авторского надзора', 'услуги нет: авторский надзор компания не ведёт'),
    ('авторском надзоре', 'услуги нет: авторский надзор компания не ведёт'),
    ('ведём строительство', 'стройку ведут партнёры'),
    ('строим под ключ', 'стройку ведут партнёры'),
]
OT_SEBYA = ('мы ', 'мы,', 'наш', 'ведём', 'ведем', 'оказыва', 'выполняем',
            'делаем', 'входит в', 'берём на себя', 'берем на себя',
            'сопровожда', 'предлагаем')

# Цифры и формулировки, которые заказчик просил сверить перед выкладкой.
SVERIT = [
    ('1 000 000 м', 'это за всё время, а не за год'),
    ('1 млн м', 'это за всё время, а не за год'),
    ('компания с 2014', 'с 2014 года работает команда, юрлицо — с 2019'),
    ('экспертиза не нужна', 'без условий утверждать нельзя: площадь, этажность, назначение'),
    ('посадка', 'внутреннее слово — пояснить читателю при первом употреблении'),
]


def zaprety(low, area, n):
    """Ищет запрещённые формулировки. Для слов, законных в объяснении,
    смотрит предложение целиком: услуга от своего имени — ошибка,
    термин в объяснении — не повод не выкладывать статью."""
    for z, kak in ZAPRET:
        if z in low:
            say(ERR, area, n, 'запрет заказчика: «%s» — %s' % (z, kak))
    frazy = re.split(r'(?<=[.!?;:])\s+|\n', low)
    for z, kak in ZAPRET_CTX:
        for f in frazy:
            if z in f and any(m in f for m in OT_SEBYA):
                say(ERR, area, n, 'запрет заказчика: «%s» — %s' % (z, kak))
                break
    for v, kak in SVERIT:
        if v in low:
            say(WARN, area, n, 'сверить: «%s» — %s' % (v, kak))


STIL_PATS = {'sait': ('content/articles/*.md', 'сайт'),
             'dzen': ('content/dzen/*.md', 'дзен'),
             'vc': ('content/vc/*.md', 'vc'),
             'kanaly': ('content/max/posts/*.md', 'каналы'),
             'geo': ('content/geo/*.md', 'гео'),
             'instagram': ('content/instagram/*.md', 'инстаграм')}


def check_stil(areas=None):
    """Штампы и слишком длинные абзацы. Вызывается сама вместе с любой
    областью: отдельной командой её забывали, и проверка «по площадке»
    молча оказывалась неполной."""
    keys = areas or list(STIL_PATS)
    pats = [STIL_PATS[k] for k in keys if k in STIL_PATS]
    for pat, area in pats:
        for p in sorted(glob.glob(os.path.join(ROOT, pat))):
            n = os.path.basename(p)
            _, body, _ = fm(p)
            low = body.lower()
            for s in SHTAMP:
                if s in low:
                    say(WARN, area, n, 'штамп: «%s»' % s)
            zaprety(low, area, n)
            # Абзац длиннее 700 знаков на этих площадках не дочитывают.
            for para in body.split('\n\n'):
                if len(para) > 700 and not para.startswith('|'):
                    say(WARN, area, n, 'абзац %d знаков — разбить' % len(para))
                    break


AREAS = {'kanaly': check_kanaly, 'sait': check_sait, 'dzen': check_dzen,
         'vc': check_vc, 'geo': check_geo, 'instagram': check_instagram}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    only_err = '--only-errors' in sys.argv
    run = args or list(AREAS)
    for a in run:
        if a not in AREAS:
            print('не знаю область «%s». Есть: %s' % (a, ', '.join(AREAS)))
            return 2
        AREAS[a]()
    check_stil(run)

    errs = [f for f in found if f[0] == ERR]
    warns = [f for f in found if f[0] == WARN]
    rows = errs if only_err else errs + warns

    if not rows:
        print('Проверено: ошибок нет.')
        return 0
    cur = None
    for lvl, area, name, text in rows:
        if area != cur:
            print('\n  %s' % area.upper())
            cur = area
        print('  %-9s %-34s %s' % (lvl, name, text))
    print('\nОшибок: %d   посмотреть: %d' % (len(errs), len(warns)))
    print('Ошибка — выкладывать нельзя. «Смотреть» — решает человек.')
    return 1 if errs else 0


if __name__ == '__main__':
    sys.exit(main())
