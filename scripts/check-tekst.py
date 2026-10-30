# -*- coding: utf-8 -*-
"""
Проверка текстов на тавтологии, канцелярит и разговорные обороты.

Повод: в посте про ГПЗУ оказалось «видно вид разрешённого использования».
Такое не ловится вычиткой по одному разу — одинаковый корень в соседних
словах глаз пропускает, потому что фраза звучит гладко. Здесь это ищется
механически: по однокоренным рядом и по списку оборотов, которые в
деловом тексте компании выглядят неуместно.

Запуск:  python3 scripts/check-tekst.py [файл или папка ...]
По умолчанию смотрит тексты постов каналов.
"""
import io, os, re, sys, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Обороты, которым в деловом тексте не место. Левое — что ищем,
# правое — чем обычно заменяется.
WEAK = [
    (r'\bвообще\b',        'лишнее слово'),
    (r'\bпросто\b',        'лишнее слово'),
    (r'\bкак бы\b',        'разговорное'),
    (r'\bв принципе\b',    'разговорное'),
    (r'\bнемножко\b|\bчуть-чуть\b', 'разговорное'),
    (r'\bпро это\b|\bпро то\b',     'лучше «об этом», «о том»'),
    (r'\bрешаемо\b|\bделаемо\b',    'лучше «решается», «делается»'),
    (r'\bнужно будет\b',   'лучше «понадобится»'),
    (r'\bявляется\b',      'канцелярит'),
    (r'\bосуществля\w+',   'канцелярит'),
    # «исходные данные» — термин отрасли, а не канцелярит, поэтому
    # ловим «данный» только там, где он заменяет «этот».
    (r'(?<!по )\bданн(ый|ая|ое|ого)\b', 'канцелярит, лучше «этот»'),
    (r'\bв случае если\b', 'канцелярит, лучше «если»'),
    (r'\bпо факту\b',      'разговорное'),
    (r'\bтам просто\b',    'разговорное'),
]

# Корни, которые рядом друг с другом дают тавтологию.
def root(w):
    w = w.lower().replace('ё', 'е')
    for end in ('ами','ями','ого','его','ому','ему','ыми','ими','ать','ять',
                'ет','ут','ют','ам','ям','ах','ях','ов','ев','ий','ый','ая',
                'ое','ые','ие','ом','ем','а','я','у','ю','ы','и','е','о','й'):
        if len(w) > len(end) + 3 and w.endswith(end):
            return w[:-len(end)]
    return w

# Устойчивые обороты, где одинаковый корень рядом — норма языка,
# а не оплошность автора.
SKIP_PAIRS = {('что','что'), ('так','так'), ('друг','другу'), ('друг','друга'),
              ('друг','другом'), ('один','один'), ('раз','разу')}


def check(path):
    txt = io.open(path, encoding='utf-8').read()
    body = re.sub(r'^---\n.*?\n---\n', '', txt, flags=re.S)
    if 'ЗАГОТОВКА' in body:            # шаблон дайджеста заполняется вручную
        return []
    out = []
    for pat, why in WEAK:
        for m in re.finditer(pat, body, re.I):
            line = body[:m.start()].count('\n') + 1
            frag = body[max(0, m.start() - 40):m.end() + 40].replace('\n', ' ')
            out.append((line, '«%s» — %s' % (m.group(0), why), frag.strip()))
    # однокоренные подряд
    words = re.findall(r'[А-Яа-яЁё]{4,}', body)
    for i in range(len(words) - 1):
        a, b = words[i], words[i + 1]
        if (a.lower(), b.lower()) in SKIP_PAIRS:
            continue
        ra, rb = root(a), root(b)
        if len(ra) >= 4 and (ra == rb or ra.startswith(rb) or rb.startswith(ra)):
            pos = body.find(a + ' ' + b)
            line = body[:pos].count('\n') + 1 if pos > 0 else 0
            out.append((line, 'однокоренные рядом: «%s %s»' % (a, b), ''))
    return out


def main():
    args = sys.argv[1:]
    files = []
    for a in args or [os.path.join(ROOT, 'content', 'max', 'posts')]:
        if os.path.isdir(a):
            files += sorted(glob.glob(os.path.join(a, '*.md')))
        else:
            files.append(a)
    bad = 0
    for f in files:
        hits = check(f)
        if not hits:
            continue
        bad += len(hits)
        print('\n%s' % os.path.relpath(f, ROOT))
        for line, what, frag in hits:
            print('  строка %-4s %s' % (line, what))
            if frag:
                print('             …%s…' % frag)
    print('\nпроверено файлов: %d, замечаний: %d' % (len(files), bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
