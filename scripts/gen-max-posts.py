# -*- coding: utf-8 -*-
"""
Тексты постов для посевов в MAX — в Word и в блокнот.

Берёт content/max/seeding.json и собирает документ, из которого тексты
копируются в размещение как есть: по аудиториям, с указанием темы,
лид-магнита и описания креатива к каждому посту.

Запуск: python3 scripts/gen-max-posts.py
Зависимости: pip install python-docx
"""

import io
import json
import os

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'max', 'seeding.json')
OUT = os.path.join(ROOT, 'build')

ORDER = ['Бизнес', 'Инвестиции', 'Экономика и ВЭД', 'Логистика']
INK = RGBColor(0x1A, 0x1A, 0x1A)
GREY = RGBColor(0x6B, 0x6B, 0x6B)
ACCENT = RGBColor(0xE2, 0x62, 0x1B)


def para(doc, text='', size=11, bold=False, color=INK, space_after=6,
         align=None, italic=False):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.font.size = Pt(size)
    r.font.bold = bold
    r.font.italic = italic
    r.font.color.rgb = color
    r.font.name = 'Georgia' if size >= 14 else 'Calibri'
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.space_before = Pt(0)
    if align:
        p.alignment = align
    return p


def bot_link(data, magnet, channel_code):
    """
    Ссылка в бота со стартовым кодом «магнит_канал».

    Код — единственное, по чему потом видно, какой из закупленных каналов
    привёл человека: просмотры в чужом канале об этом не говорят ничего.
    Адрес бота заполняется один раз в seeding.json → bot.max; пока он пуст,
    в документ идёт заметная заглушка, а не выдуманная ссылка.
    """
    base = (data.get('bot') or {}).get('max', '')
    # Без канала код остаётся коротким: магнит известен, источник — нет,
    # и записать его наугад в конкретный канал нельзя.
    code = ('%s_%s' % (magnet, channel_code)) if channel_code else magnet
    if not base:
        return '<АДРЕС БОТА В MAX>?start=' + code
    return '%s?start=%s' % (base.rstrip('/'), code)


def app_link(data, magnet, channel_code):
    """
    Прямая ссылка в мини-приложение, мимо бота. Метки те же, что ловит сайт,
    поэтому заявка из расчёта всё равно принесёт название канала посева.
    """
    base = data.get('app_url', '')
    if not base:
        return ''
    q = 'utm_source=max&utm_medium=posev&utm_campaign=%s&utm_content=%s' % (channel_code, magnet)
    return base + ('&' if '?' in base else '?') + q


def first_link(data, post, channel, magnets):
    """
    Куда ведёт ссылка из рекламного поста. «bot» — через подписку: человек
    платит подпиской за файл. «app» — сразу в расчёт: ценность видна за
    минуту, подписку предлагаем после. Выбор у каждого магнита свой.
    """
    where = magnets.get(post['magnet'], {}).get('first_touch', 'bot')
    if where == 'app':
        link = app_link(data, post['magnet'], channel['code'])
        if link:
            return link, 'cta_app'
    return bot_link(data, post['magnet'], channel['code']), None


def channels_for(data, audience):
    """
    Каналы под аудиторию, кроме отбракованных.

    Если подходящих каналов не осталось, пост всё равно нужен: тема
    утверждена, текст написан, канал под неё просто ещё не выбран.
    Отдаём его с общей ссылкой — иначе готовая работа молча пропадёт
    из пакета, а заказчик об этом не узнает.
    """
    live = [c for c in data['channels']
            if c['theme'] == audience and c.get('verdict') != 'не берём']
    if live:
        return live
    return [{'name': 'канал под эту аудиторию ещё не выбран',
             'url': '', 'code': ''}]


def post_cta(data, magnet_key, magnets):
    """Призыв зависит от того, что обещано: файл или расчёт."""
    kind = magnets.get(magnet_key, {}).get('kind', 'file')
    key = 'cta_link' if kind == 'link' else 'cta'
    return data.get(key, 'Забрать файл → {link}')


def post_text(data, post, channel, magnets):
    """Текст поста под конкретный канал: с призывом и своей ссылкой."""
    link, forced = first_link(data, post, channel, magnets)
    cta = data.get(forced) if forced else post_cta(data, post['magnet'], magnets)
    return post['text'].rstrip() + '\n\n' + cta.replace('{link}', link)


def creative_line(c):
    """Короткое описание креатива для дизайнера."""
    return '%s / «%s» / %s / плашка «%s» / фон %s' % (
        c['eyebrow'], ' '.join(c['lines']), c['sub'], c['badge'],
        'тёмный' if c.get('theme') == 'dark' else 'светлый')


def build_docx(data, path):
    doc = Document()
    st = doc.styles['Normal']
    st.font.name = 'Calibri'
    st.font.size = Pt(11)

    para(doc, 'Посевы в MAX', size=22, bold=True, space_after=2)
    para(doc, 'Тексты постов под утверждённые темы', size=13, color=GREY,
         space_after=14)
    para(doc, 'Двенадцать постов: по три на каждую из четырёх аудиторий. '
              'Текст копируется в размещение как есть. К каждому посту указаны '
              'тема из таблицы, лид-магнит и описание креатива для дизайнера.',
         size=10.5, color=GREY, space_after=4)
    para(doc, 'Цены, сроки в цифрах и доходность в текстах не называются: такие '
              'данные берутся только из документов заказчика. Посты обещают '
              'структуру расчёта — её магниты и дают.',
         size=10.5, color=GREY, space_after=16)

    magnets = {m['key']: m for m in data['magnets']}
    groups = {}
    for p in data['posts']:
        groups.setdefault(p['audience'], []).append(p)

    for ai, aud in enumerate(ORDER):
        items = groups.get(aud, [])
        if not items:
            continue
        if ai:
            doc.add_page_break()

        para(doc, aud.upper(), size=10, bold=True, color=ACCENT, space_after=4)

        chans = [c['name'] for c in data['channels']
                 if c['theme'] == aud and c.get('verdict') != 'не берём']
        if chans:
            para(doc, 'Каналы: ' + ', '.join(chans), size=10, color=GREY,
                 space_after=10)

        keys = []
        for p in items:
            if p['magnet'] not in keys:
                keys.append(p['magnet'])
        for k in keys:
            m = magnets[k]
            para(doc, 'Лид-магнит: %s' % m['title'], size=11, bold=True,
                 space_after=3)
            for line in m['inside']:
                q = doc.add_paragraph(line, style='List Bullet')
                q.paragraph_format.space_after = Pt(1)
                for r in q.runs:
                    r.font.size = Pt(10)
                    r.font.color.rgb = GREY
        doc.add_paragraph()

        chan_list = channels_for(data, aud)
        for p in items:
            para(doc, '%s. %s' % (p['col'], p['topic']), size=14, bold=True,
                 space_after=3)
            para(doc, 'Магнит: %s' % magnets[p['magnet']]['title'], size=9.5,
                 color=GREY, space_after=10)

            for block in p['text'].split('\n\n'):
                para(doc, block, size=11, space_after=8)

            # Ссылка своя у каждого канала: по коду в ней потом видно,
            # кто привёл человека и за каким файлом он пришёл.
            para(doc, 'Призыв — последней строкой, ссылка своя у каждого канала:',
                 size=9.5, color=GREY, space_after=4)
            for c in chan_list:
                para(doc, '%s — %s' % (c['name'], first_link(data, p, c, magnets)[0]),
                     size=10, space_after=2)
            para(doc, post_cta(data, p['magnet'], magnets).replace('{link}', 'ссылка из списка выше'),
                 size=10.5, color=GREY, italic=True, space_after=10)

            para(doc, 'Креатив: ' + creative_line(p['creative']), size=9.5,
                 color=GREY, italic=True, space_after=18)

    doc.save(path)


def build_txt(data, path):
    magnets = {m['key']: m for m in data['magnets']}
    groups = {}
    for p in data['posts']:
        groups.setdefault(p['audience'], []).append(p)

    out = ['ПОСЕВЫ В MAX. ТЕКСТЫ ПОСТОВ', '']
    for aud in ORDER:
        items = groups.get(aud, [])
        if not items:
            continue
        out += ['=' * 60, aud.upper(), '=' * 60, '']
        for p in items:
            out += ['%s. %s' % (p['col'], p['topic']),
                    'Магнит: %s' % magnets[p['magnet']]['title'], '',
                    'Креатив: ' + creative_line(p['creative']), '']
            for c in channels_for(data, aud):
                out += ['--- для канала «%s» (%s) ---' % (c['name'], c['url']), '',
                        post_text(data, p, c, magnets), '']
            out += ['-' * 60, '']
    with io.open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out))


def main():
    data = json.load(io.open(SRC, encoding='utf-8'))
    if not os.path.isdir(OUT):
        os.makedirs(OUT)
    docx_path = os.path.join(OUT, 'posty-max.docx')
    txt_path = os.path.join(OUT, 'posty-max.txt')
    build_docx(data, docx_path)
    build_txt(data, txt_path)
    print('Готово: %s' % docx_path)
    print('        %s' % txt_path)
    print('Постов: %d' % len(data['posts']))


if __name__ == '__main__':
    main()
