# -*- coding: utf-8 -*-
"""
Карточки к постам каналов: фото-фон плюс фирменная вёрстка.

Почему так, а не генерацией целиком. Картинку с текстом модель рисует
абракадаброй: буквы похожи на буквы, но слов нет. Для компании, которая
занимается документами, это хуже отсутствия картинки. Поэтому фон —
фотография (её генерируем отдельно, сценами без надписей), а весь текст
рисуется вёрсткой: он настоящий и всегда читается.

Что берёт из поста (content/max/posts/<дата>.md):
  title   — заголовок карточки
  accent  — часть заголовка, которую выделить оранжевым (необязательно)
  bg      — имя фона из content/max/bg (без расширения)
  card    — список из двух-трёх пунктов (необязательно)
  visual  — если в нём есть «не генерировать», карточка не рисуется

Кладёт готовое в public/bot/import/media/<дата>.jpg — туда же, куда
смотрит пачка постов.
"""
import os, io, re, sys, glob, base64, json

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
POSTS = os.path.join(ROOT, 'content', 'max', 'posts')
BG = os.path.join(ROOT, 'content', 'max', 'bg')
OUT = os.path.join(ROOT, 'public', 'bot', 'import', 'media')
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-mark.png')
CHROME = _chrome()
SIZE = (1080, 1080)


def data_uri(path, mime):
    if not os.path.exists(path):
        return ''
    return 'data:%s;base64,%s' % (mime, base64.b64encode(io.open(path, 'rb').read()).decode())


def font_uri():
    """Manrope берём из сборки сайта: карточка должна быть тем же шрифтом."""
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
    return data_uri(best, 'font/woff2') if best and best_cyr >= 60 else ''


def esc(s):
    return (str(s).replace('&', '&amp;').replace('<', '&lt;')
            .replace('>', '&gt;').replace('"', '&quot;'))


def front(path):
    """Фронтматтер поста: простой разбор, значения в кавычках или без."""
    txt = io.open(path, encoding='utf-8').read()
    m = re.match(r'^---\n(.*?)\n---\n?(.*)$', txt, re.S)
    if not m:
        return {}, txt
    meta, body, key = {}, m.group(2), None
    for line in m.group(1).split('\n'):
        li = re.match(r'^(\w+):\s*(.*)$', line)
        if li:
            key = li.group(1)
            val = li.group(2).strip().strip('"').strip("'")
            meta[key] = val if val else []
        elif line.strip().startswith('- ') and key:
            if not isinstance(meta.get(key), list):
                meta[key] = []
            meta[key].append(line.strip()[2:].strip().strip('"').strip("'"))
    return meta, body


ICONS = {
    'dom': '<path d="M3 11 14 2l11 9v13a2 2 0 0 1-2 2h-6v-8h-6v8H5a2 2 0 0 1-2-2z"/>',
    'doc': '<path d="M7 2h10l6 6v18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/>'
           '<path d="M17 2v7h6"/>',
    'check': '<path d="M14 2 25 6v9c0 7-4.6 11.4-11 13C7.6 26.4 3 22 3 15V6z"/>'
             '<path d="m9.5 14.5 3.2 3.2 6-6.4"/>',
    'clock': '<circle cx="14" cy="14" r="11"/><path d="M14 7v7.6l5 3"/>',
    'map': '<path d="M3 7l7-3 8 3 7-3v19l-7 3-8-3-7 3z"/><path d="M10 4v19M18 7v19"/>',
}
ICON_ORDER = ['check', 'doc', 'clock']


def card_html(title, accent, bullets, bg_uri, font, logo):
    """Разметка карточки.

    Заголовок разбивается на строки вручную (перенос \\n в поле cardtitle):
    автоперенос рвёт фразу где придётся, а выделенная плашка на обрывке
    фразы выглядит случайной. Выделяется строка целиком — номер строки
    задаётся полем accent («2» или сама строка).
    """
    title = title.replace('\\n', '\n')
    lines = [l.strip() for l in title.split('\n') if l.strip()]
    longest = max((len(l) for l in lines), default=0)
    # Кегль подбираем по самой длинной строке: иначе одна строка вылезает
    # за поле, а остальные выглядят мелкими.
    size = 86 if longest <= 16 else (74 if longest <= 20 else (64 if longest <= 25 else 56))

    hl = -1
    if accent:
        a = accent.strip()
        if a.isdigit():
            hl = int(a) - 1
        else:
            for i, l in enumerate(lines):
                if a.lower() in l.lower():
                    hl = i
                    break

    head = ''
    for i, l in enumerate(lines):
        cls = ' class="hl"' if i == hl else ''
        head += '<span%s>%s</span>' % (cls, esc(l))

    items = ''
    for i, b in enumerate(bullets[:3]):
        items += ('<li><i><svg viewBox="0 0 28 28">%s</svg></i><span>%s</span></li>'
                  % (ICONS[ICON_ORDER[i % len(ICON_ORDER)]], esc(b)))

    return """<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
@font-face{font-family:'Manrope';src:url('%s') format('woff2');font-weight:200 800;font-display:block}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Manrope','DejaVu Sans',sans-serif;-webkit-font-smoothing:antialiased}
.c{position:relative;width:%dpx;height:%dpx;overflow:hidden;background:#0d1020}
.bg{position:absolute;inset:0;background:url('%s') center/cover no-repeat;
  filter:saturate(1.06) contrast(1.04)}
/* Светлое — только под текстом, и спад короткий: фотография должна
   остаться фотографией. Сплошная вуаль на пол-кадра делала снимок
   бледной подложкой, ради которой его не стоило и снимать. */
.veil{position:absolute;inset:0;background:
  linear-gradient(96deg,rgba(255,255,255,.97) 0%%,rgba(255,255,255,.94) 22%%,
    rgba(255,255,255,.66) 34%%,rgba(255,255,255,.16) 46%%,rgba(255,255,255,0) 56%%)}
/* Два световых пятна — под шапкой с заголовком и под пунктами. Они
   держат читаемость на любом кадре, включая тёмный металл, и при этом
   не осветляют фотографию целиком, как сплошная вуаль. */
.glowTop{position:absolute;left:0;top:0;width:76%%;height:62%%;
  background:radial-gradient(100%% 110%% at 0%% 0%%,rgba(255,255,255,.98),rgba(255,255,255,.74) 46%%,
    rgba(255,255,255,0) 82%%)}
.fade{position:absolute;left:0;bottom:0;width:58%%;height:26%%;
  background:radial-gradient(120%% 100%% at 0%% 100%%,rgba(255,255,255,.5),rgba(255,255,255,0) 74%%)}
.arc{position:absolute;border-radius:50%%;border-style:solid;border-color:#ff5a1f}
.arc--a{width:360px;height:360px;right:-150px;top:-150px;border-width:20px}
.arc--b{width:216px;height:216px;right:-78px;top:-78px;border-width:18px}
.arc--c{width:300px;height:300px;left:-150px;bottom:-150px;border-width:18px}
.in{position:relative;z-index:3;height:100%%;padding:62px 64px 56px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:16px}
.brand img{width:74px;height:74px}
.brand b{display:block;font-size:39px;font-weight:800;letter-spacing:.06em;color:#15171f;line-height:1}
/* Подпись в две строки: одной она дотягивалась до середины кадра и
   ложилась на тёмные части снимка, где её не прочитать. */
.brand span{display:block;font-size:13.5px;font-weight:700;letter-spacing:.15em;color:#4a5165;
  text-transform:uppercase;margin-top:7px;line-height:1.45;max-width:260px}
/* Светлый ореол: на белой части его не видно, а там, где строка
   заходит на тёмный металл или вечернее небо, он отделяет буквы от
   фона — без него край заголовка приходилось вычитывать. */
h1{margin-top:62px;font-size:%dpx;line-height:1.02;font-weight:800;letter-spacing:-.03em;
  color:#15171f;text-transform:uppercase;
  text-shadow:0 0 18px rgba(255,255,255,.85),0 0 42px rgba(255,255,255,.6)}
h1 .hl{text-shadow:none}
h1 span{display:block}
h1 .hl{color:#fff;background:#ff5a1f;padding:0 16px 7px;margin-left:-6px;width:max-content;
  max-width:100%%;box-shadow:0 10px 34px rgba(255,90,31,.32)}
/* Пункт — белая капсула, а не текст поверх снимка: на ярком кадре
   тёмные буквы тонут, а светлое пятно под ними пришлось бы делать
   таким широким, что фотография снова поблёкла бы. */
ul{list-style:none;margin-top:auto;display:grid;gap:13px;justify-items:start;max-width:640px}
li{display:flex;align-items:center;gap:15px;background:rgba(255,255,255,.95);
  border-radius:18px;padding:11px 24px 11px 11px;max-width:100%%;
  box-shadow:0 10px 30px rgba(13,16,32,.14)}
li i{flex:0 0 46px;width:46px;height:46px;border-radius:13px;background:rgba(255,90,31,.12);
  display:grid;place-items:center}
li svg{width:25px;height:25px;fill:none;stroke:#ff5a1f;stroke-width:2.1;
  stroke-linecap:round;stroke-linejoin:round}
li span{font-size:22px;line-height:1.24;font-weight:700;color:#15171f}
</style></head><body><div class="c">
  <div class="bg"></div><div class="veil"></div>
  <div class="glowTop"></div><div class="fade"></div>
  <div class="arc arc--a"></div><div class="arc arc--b"></div><div class="arc arc--c"></div>
  <div class="in">
    <div class="brand"><img src="%s" alt="">
      <div><b>СФЕРА</b><span>Проектирование<br>и РНС под ключ</span></div></div>
    <h1>%s</h1>
    <ul>%s</ul>
  </div>
</div></body></html>""" % (font, SIZE[0], SIZE[1], bg_uri, size, logo, head, items)


def main():
    only = sys.argv[1:] if len(sys.argv) > 1 else None
    if not os.path.isdir(OUT):
        os.makedirs(OUT)
    font, logo = font_uri(), data_uri(LOGO, 'image/png')
    jobs = []
    for f in sorted(glob.glob(os.path.join(POSTS, '*.md'))):
        name = os.path.basename(f)[:-3]
        if only and name not in only:
            continue
        meta, _ = front(f)
        if 'не генерировать' in str(meta.get('visual', '')):
            print('  пропуск %s — в visual сказано не генерировать' % name)
            continue
        bgname = meta.get('bg') or ''
        bgfile = os.path.join(BG, '%s.jpg' % bgname)
        if not bgname or not os.path.exists(bgfile):
            print('  пропуск %s — не задан фон (поле bg)' % name)
            continue
        title = meta.get('cardtitle') or meta.get('title') or ''
        if not title:
            print('  пропуск %s — нет заголовка' % name)
            continue
        jobs.append((name, title, meta.get('accent', ''),
                     meta.get('card') if isinstance(meta.get('card'), list) else [],
                     data_uri(bgfile, 'image/jpeg')))
    if not jobs:
        print('нечего рисовать')
        return
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME)
        pg = br.new_page(viewport={'width': SIZE[0], 'height': SIZE[1]}, device_scale_factor=1)
        for name, title, accent, bullets, bg_uri in jobs:
            pg.set_content(card_html(title, accent, bullets, bg_uri, font, logo), wait_until='load')
            pg.wait_for_timeout(150)
            path = os.path.join(OUT, '%s.jpg' % name)
            pg.screenshot(path=path, type='jpeg', quality=90)
            print('  %s — %d КБ' % (os.path.basename(path), os.path.getsize(path) // 1024))
        br.close()
    print('карточек: %d' % len(jobs))

    # Убираем карточки, которые больше никто не просит: пост могли
    # переписать и снять с него фон, а файл с прежним заголовком
    # остаётся лежать рядом и уедет в очередь вместе с новым текстом.
    # Один раз так чуть не ушла чужая карточка к готовому посту.
    live = set(name + '.jpg' for name, *_ in jobs)
    for f in sorted(os.listdir(OUT)):
        if not f.endswith('.jpg') or f in live:
            continue
        # Пост на эту дату есть, а карточка ему не нужна — файл лишний.
        if os.path.exists(os.path.join(POSTS, f[:-4] + '.md')):
            os.remove(os.path.join(OUT, f))
            print('  убрана лишняя карточка: %s' % f)


if __name__ == '__main__':
    main()
