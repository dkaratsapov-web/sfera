# -*- coding: utf-8 -*-
"""Проверка темы по всем площадкам сразу.

Дословные повторы ищет check-unique.py. Этот скрипт о другом: тема может
совпасть при полностью разных словах, и тогда повтор заметит только
читатель. Поэтому здесь поиск по смысловым ключам, а не по цепочкам слов.

    python3 scripts/check-temy.py газопровод "охранная зона"
    python3 scripts/check-temy.py --plan        # все темы ноября разом

Площадки: архив Telegram-канала (content/max/archive/telegram.json),
статьи сайта, Дзен, VC, лид-магниты, посты каналов, гео-страницы.

Что показывает: сколько раз ключ встретился и где — с датами для канала.
Решение принимает человек: упоминание пунктом в чек-листе не то же
самое, что отдельный пост на эту тему.
"""
import os, sys, re, json, glob, io

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

AREAS = (
    ('сайт',        'content/articles/*.md'),
    ('дзен',        'content/dzen/*.md'),
    ('vc',          'content/vc/*.md'),
    ('лид-магниты', 'content/lead-magnets/*.md'),
    ('каналы',      'content/max/posts/*.md'),
    ('гео',         'content/geo/*.md'),
    ('кейсы',       'content/cases/*.md'),
)

def norm(s):
    return re.sub(r'\s+', ' ', s).lower().replace('ё', 'е')

def read_files():
    out = []
    for area, pat in AREAS:
        for p in sorted(glob.glob(os.path.join(ROOT, pat))):
            try:
                raw = io.open(p, encoding='utf-8').read()
            except Exception:
                continue
            out.append((area, os.path.basename(p), norm(raw)))
    return out

def read_tg():
    p = os.path.join(ROOT, 'content', 'max', 'archive', 'telegram.json')
    if not os.path.exists(p):
        return None
    d = json.load(io.open(p, encoding='utf-8'))
    return [(x['date'], x['id'], norm(x['text'])) for x in d['posts']], d

def dkey(d):
    dd, mm, yy = d.split('.')
    return (yy, mm, dd)

def check(keys, files, tg):
    keys = [norm(k) for k in keys]
    print('ключи: %s' % ', '.join(keys))
    if tg:
        posts, meta = tg
        hits = []
        for date, mid, text in posts:
            found = [k for k in keys if k in text]
            if found:
                hits.append((date, mid, found))
        hits.sort(key=lambda r: dkey(r[0]))
        print('\n  TELEGRAM (%s, %s — %s): %d из %d постов'
              % (meta['channel'], meta['period'][0], meta['period'][1],
                 len(hits), len(posts)))
        if hits:
            for date, mid, found in hits[-8:]:
                print('    %s  id%-5d %s' % (date, mid, ', '.join(found)))
            if len(hits) > 8:
                print('    (показаны последние 8 из %d)' % len(hits))
            if len(hits) >= 4:
                print('    ВНИМАНИЕ: тема в канале отработана, нужен новый угол')
        else:
            print('    свободно')
    else:
        print('\n  TELEGRAM: архива нет — '
              'content/max/archive/telegram.json не найден')

    by_area = {}
    for area, name, text in files:
        found = [k for k in keys if k in text]
        if found:
            by_area.setdefault(area, []).append(name)
    print('\n  НАШИ ПЛОЩАДКИ:')
    if not by_area:
        print('    нигде не встречается')
    for area, _ in AREAS:
        if area in by_area:
            names = by_area[area]
            print('    %-12s %2d: %s' % (area, len(names), ', '.join(names[:5])
                  + (' …' if len(names) > 5 else '')))

PLAN = (
    ('охранная зона газопровода', ['газопровод', 'газораспределит', 'охранная зона']),
    ('технический заказчик',      ['технический заказчик', 'техзаказчик']),
    ('парковочные места',         ['парковочн', 'машиномест']),
    ('журнал работ',              ['журнал работ', 'исполнительная документ', 'скрытых работ']),
    ('водоохранная зона',         ['водоохран', 'береговая полоса', 'прибрежн']),
    ('проезд и сервитут',         ['сервитут', 'проезд']),
    ('отступы от границ',         ['отступ']),
    ('несколько участков',        ['нескольких участк', 'несколько участк']),
    ('технические условия',       ['технические услови', 'техприсоедин']),
)

def main():
    args = sys.argv[1:]
    files, tg = read_files(), read_tg()
    if not args:
        print(__doc__)
        return 1
    if args[0] == '--plan':
        for title, keys in PLAN:
            print('\n' + '=' * 70)
            print('### %s' % title.upper())
            check(keys, files, tg)
        return 0
    print('=' * 70)
    check(args, files, tg)
    return 0

if __name__ == '__main__':
    sys.exit(main())
