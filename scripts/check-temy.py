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

ВАЖНО про деление «была темой поста» / «упомянута в тексте». Оно
механическое: ключ ищется в первых 200 знаках поста. Это помогает, но
врёт в обе стороны. Пост «Сам всё согласую» начинается со слов про
технические условия — и попадает в «темы», хотя он не о них. А пост,
целиком посвящённый нехватке мощности, называет их только в середине —
и попадает в «упоминания».

Поэтому скрипт не выносит вердикт. Он находит посты, которые нужно
открыть и прочитать. Сами тексты лежат в том же json, доставать так:

    python3 -I -c "import json,io; d=json.load(io.open('content/max/archive/telegram.json',encoding='utf-8')); print(next(p['text'] for p in d['posts'] if p['id']==354))"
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
        head_hits, body_hits = [], []
        for date, mid, text in posts:
            found = [k for k in keys if k in text]
            if not found:
                continue
            # Тема поста видна в первых 200 знаках: там заголовок и зачин.
            # Дальше по тексту те же слова чаще всего идут пунктом чек-листа,
            # а это совсем другое дело.
            in_head = [k for k in found if k in text[:200]]
            (head_hits if in_head else body_hits).append((date, mid, found))
        head_hits.sort(key=lambda r: dkey(r[0]))
        body_hits.sort(key=lambda r: dkey(r[0]))
        print('\n  TELEGRAM (%s, %s — %s)'
              % (meta['channel'], meta['period'][0], meta['period'][1]))
        print('    была темой поста: %d   упомянута в тексте: %d   всего постов: %d'
              % (len(head_hits), len(body_hits), len(posts)))
        if head_hits:
            print('    ТЕМОЙ ПОСТА:')
            for date, mid, found in head_hits[-6:]:
                print('      %s  id%-5d %s' % (date, mid, ', '.join(found)))
        if body_hits:
            print('    упоминания в тексте (обычно пункт чек-листа):')
            for date, mid, found in body_hits[-4:]:
                print('      %s  id%-5d %s' % (date, mid, ', '.join(found)))
            if len(body_hits) > 4:
                print('      (показаны последние 4 из %d)' % len(body_hits))
        if head_hits:
            print('    ПРОЧИТАЙ эти посты целиком, прежде чем решать:'
                  ' деление на «тему» и «упоминание» механическое')
        elif body_hits:
            print('    отдельного поста, похоже, не было, но слова читатель'
                  ' видел — не подавать как новость')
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
