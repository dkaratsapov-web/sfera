#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Проверка уникальности текстов между площадками.

На сайте, в Дзене и на VC контент должен быть разным. Совпадающие куски
вредят всем сразу: поисковик выбирает одну страницу из двух, а читатель,
пришедший со второй площадки, видит то же самое и уходит.

Считаем по шинглам — цепочкам подряд идущих слов. Совпадение цепочки
из восьми слов почти всегда означает, что фрагмент скопирован, а не
случайно совпал.

Запуск:
  python3 scripts/check-unique.py                 все площадки, порог 3%
  python3 scripts/check-unique.py --limit 1.5     строже
  python3 scripts/check-unique.py --show 5        с примерами совпавших фраз
  python3 scripts/check-unique.py --only dzen     только тексты Дзена против всех
"""

import io
import os
import re
import sys
import glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = 8  # длина цепочки слов

AREAS = (
    ('сайт', 'content/articles/*.md'),
    ('дзен', 'content/dzen/*.md'),
    ('vc', 'content/vc/*.md'),
    ('лид-магниты', 'content/lead-magnets/*.md'),
    ('каналы', 'content/max/posts/*.md'),
    ('гео', 'content/geo/*.md'),
)


def geo_text(path):
    """Читаемый текст гео-страницы: заголовок, лид, разборы, вопросы.

    Служебные поля (slug, types, neighbours, formPrefix) пропускаем —
    это структура, а не текст, и совпадение по ним ничего не значит.
    """
    try:
        import yaml
    except ImportError:
        return body(path)
    s = io.open(path, encoding='utf-8').read()
    m = re.match(r'^---\n(.*?)\n---\n(.*)$', s, re.S)
    if not m:
        return s
    d = yaml.safe_load(m.group(1)) or {}
    out = [m.group(2)]
    for k in ('h1', 'lead', 'aboutTitle', 'checkTitle', 'typesTitle', 'finalNote',
              'stagesNote', 'metaTitle', 'metaDesc'):
        if d.get(k):
            out.append(str(d[k]))
    for k in ('bullets', 'tasks'):
        out.extend(str(x) for x in (d.get(k) or []))
    for x in (d.get('check') or []):
        out.append(str(x.get('title', '')) + ' ' + str(x.get('text', '')))
    for x in (d.get('faq') or []):
        out.append(str(x.get('q', '')) + ' ' + str(x.get('a', '')))
    if d.get('nearCase'):
        out.append(str(d['nearCase'].get('what', '')))
    return '\n'.join(out)


def body(path):
    s = io.open(path, encoding='utf-8').read()
    m = re.match(r'^---\n.*?\n---\n(.*)$', s, re.S)
    return m.group(1) if m else s


def words(t):
    t = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', t)      # ссылки — текстом
    t = re.sub(r'https?://\S+', ' ', t)
    return re.findall(r'\w+', t.lower(), re.U)


def shingles(t, n=N):
    w = words(t)
    return set(' '.join(w[i:i + n]) for i in range(max(0, len(w) - n + 1)))


def load():
    docs = []
    for area, pat in AREAS:
        for p in sorted(glob.glob(os.path.join(ROOT, pat))):
            # У гео-страниц почти весь текст лежит во фронтматтере:
            # заголовок, блок «что проверить», вопросы и ответы. Но сравнивать
            # файл целиком тоже нельзя: имена полей, ключи типов объектов и
            # список соседних округов — разметка, а не текст, и они дают
            # ложные совпадения. Берём только то, что человек читает.
            raw = geo_text(p) if area == 'гео' else body(p)
            # Заготовки не сравниваем: дайджест недели — это рыба с местами
            # под ссылки, до заполнения они одинаковые по определению, и
            # отчёт от них зарастает ложными совпадениями.
            if 'ЗАГОТОВКА' in raw:
                continue
            sh = shingles(raw)
            if sh:
                docs.append({'area': area, 'name': os.path.basename(p), 'path': p, 'sh': sh})
    return docs


def main():
    limit = 3.0
    show = 0
    only = ''
    args = sys.argv[1:]
    for i, a in enumerate(args):
        if a == '--limit' and i + 1 < len(args):
            limit = float(args[i + 1])
        if a == '--show' and i + 1 < len(args):
            show = int(args[i + 1])
        if a == '--only' and i + 1 < len(args):
            only = args[i + 1]

    docs = load()
    print('Проверено текстов: %d (%s)' % (
        len(docs), ', '.join('%s %d' % (a, sum(1 for d in docs if d['area'] == a))
                             for a, _ in AREAS if any(d['area'] == a for d in docs))))
    print('Цепочка: %d слов. Порог: %.1f%%\n' % (N, limit))

    hits = []
    for i in range(len(docs)):
        for j in range(i + 1, len(docs)):
            a, b = docs[i], docs[j]
            if only and only not in (a['area'], b['area']):
                continue
            common = a['sh'] & b['sh']
            if not common:
                continue
            # Долю считаем от меньшего текста: если короткий материал на
            # четверть состоит из чужих фраз, это его проблема, даже когда
            # для длинной статьи та же доля — пара процентов.
            share = len(common) / min(len(a['sh']), len(b['sh'])) * 100
            if share >= limit:
                hits.append((share, a, b, common))

    hits.sort(key=lambda x: -x[0])
    if not hits:
        print('Совпадений выше порога нет.')
        return 0

    for share, a, b, common in hits:
        print('%5.1f%%  %s / %-34s ↔ %s / %s' % (
            share, a['area'], a['name'][:34], b['area'], b['name']))
        for frag in list(common)[:show]:
            print('         «%s…»' % frag)
    print('\nПар выше порога: %d' % len(hits))
    return 1 if hits else 0


if __name__ == '__main__':
    sys.exit(main())
