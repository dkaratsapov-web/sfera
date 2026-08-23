#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Собирает пакет материалов для Дзена: по папке на статью с текстом в Word
и в блокноте, обложкой и картинками внутрь, плюс общий файл с подписями.

Тексты берутся из content/dzen/*.md, картинки — из build/dzen/
(их готовит scripts/gen-dzen-creatives.py).

Запуск:  python3 scripts/gen-dzen-pack.py [слаг ...]
         без аргументов собирает все статьи

Зависимости: pip install python-docx
"""

import io
import os
import re
import shutil
import sys

from docx import Document
from docx.shared import Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'dzen')
IMG = os.path.join(ROOT, 'build', 'dzen')
OUT = os.path.join(ROOT, 'build', 'dzen-pack')

# Куда в тексте вставлять картинки: после какого по счёту заголовка H2
IMG_AFTER = (1, 3)


def parse(path):
    raw = io.open(path, encoding='utf-8').read()
    m = re.match(r'^---\n(.*?)\n---\n(.*)$', raw, re.S)
    meta, body = {}, raw
    if m:
        for line in m.group(1).split('\n'):
            if ':' in line:
                k, v = line.split(':', 1)
                meta[k.strip()] = v.strip()
        body = m.group(2).strip()
    return meta, body


def blocks(body):
    """Разбивает текст на блоки: ('h2'|'p', текст)."""
    out = []
    for chunk in re.split(r'\n\s*\n', body):
        chunk = chunk.strip()
        if not chunk:
            continue
        if chunk.startswith('## '):
            out.append(('h2', chunk[3:].strip()))
        else:
            out.append(('p', chunk))
    return out


def plain(s):
    """Убирает markdown-разметку — в Дзен текст вставляется без неё."""
    s = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1 — \2', s)
    s = s.replace('**', '').replace('«»', '')
    return s


def write_txt(path, meta, bl, notes):
    lines = [meta['title'], '', 'Теги: ' + meta.get('tags', ''), '', '-' * 60, '']
    n = 0
    for kind, text in bl:
        if kind == 'h2':
            n += 1
            lines += [text.upper(), '']
        else:
            lines += [plain(text), '']
        if kind == 'h2' and n in IMG_AFTER:
            i = IMG_AFTER.index(n) + 1
            lines += ['[ КАРТИНКА %d — файл img-%d.png ]' % (i, i)]
            if len(notes) > i:
                lines += ['[ подпись под картинкой: %s ]' % notes[i]]
            lines += ['']
    lines += ['-' * 60, '', 'ПОДПИСИ К КАРТИНКАМ', '',
              'Каждая вставляется в Дзене в поле «Добавьте описание» под картинкой.', '']
    names = ['cover.png'] + ['img-%d.png' % i for i in range(1, len(notes))]
    for name, cap in zip(names, notes):
        lines += ['%s — %s' % (name, cap), '']
    io.open(path, 'w', encoding='utf-8-sig', newline='\r\n').write('\n'.join(lines))


def write_docx(path, meta, bl, notes):
    doc = Document()
    st = doc.styles['Normal']
    st.font.name = 'Calibri'
    st.font.size = Pt(12)

    h = doc.add_heading(meta['title'], level=1)
    p = doc.add_paragraph('Теги: ' + meta.get('tags', ''))
    p.runs[0].font.size = Pt(10)
    p.runs[0].font.color.rgb = RGBColor(0x66, 0x66, 0x66)

    n = 0
    for kind, text in bl:
        if kind == 'h2':
            n += 1
            doc.add_heading(text, level=2)
        else:
            doc.add_paragraph(plain(text))
        if kind == 'h2' and n in IMG_AFTER:
            i = IMG_AFTER.index(n) + 1
            mark = doc.add_paragraph('[ КАРТИНКА %d — файл img-%d.png ]' % (i, i))
            if len(notes) > i:
                cap = doc.add_paragraph('[ подпись под картинкой: %s ]' % notes[i])
                cap.runs[0].italic = True
                cap.runs[0].font.color.rgb = RGBColor(0x5C, 0x63, 0x74)
            mark.runs[0].bold = True
            mark.runs[0].font.color.rgb = RGBColor(0xE8, 0x48, 0x0F)

    doc.add_page_break()
    doc.add_heading('Подписи к картинкам', level=2)
    names = ['cover.png'] + ['img-%d.png' % i for i in range(1, len(notes))]
    for name, cap in zip(names, notes):
        doc.add_paragraph('%s — %s' % (name, cap))
    doc.save(path)


# Подписи к картинкам: слаг -> [подпись к img-1, подпись к img-2]
CAPTIONS = {
    '11-kogda-ekspertiza-ne-nuzhna': [
        'Экспертиза нужна не всем объектам, но решают это не по площади: условий пять, и работают они только вместе.',
        'Пять условий проверяют вместе: достаточно, чтобы не выполнилось одно, и объект идёт на экспертизу.',
        'Два здания одинаковой площади: разница не в метрах, а в назначении, технологии и ограничениях участка.'
    ],
    '12-tehprisoedinenie': [
        'Подключение к сетям — отдельная процедура со своими сроками: она не ускоряется от того, что стройка торопится.',
        'Присоединение идёт по своему графику, поэтому заявку подают параллельно проектированию, а не после него.',
        'Мощность считают по нагрузкам и режиму работы: «с запасом» и «впритык» одинаково дорого обходятся.'
    ],
    '13-zdanie-eshche-ne-vashe': [
        'Между «мы достроили» и «объект наш» лежит этап, который занимает больше времени, чем ожидают.',
        'Четыре шага между последним гвоздём и выпиской из реестра — только после них здание становится вашим.',
        'Пока объекта нет в реестре, не работает ни аренда сетевому арендатору, ни залог, ни продажа.'
    ],
    '14-szz': [
        'Санитарно-защитную зону не видно ни на кадастровой карте, ни на местности — она появляется вместе с объектом.',
        'Санитарно-защитная зона образуется не только у заводов: склады, автосервисы и пищевые производства тоже в списке.',
        'Если зона вышла за границы участка, вариантов четыре — от переноса источника до смены назначения объекта.'
    ],
    '15-kak-prinyat-proekt': [
        'Папка с чертежами выглядит одинаково внушительно и когда всё в порядке, и когда половину придётся переделывать.',
        'Пять пунктов, которые заказчик сверяет сам: участок, площадь, отступы, назначение помещений и технические условия.',
        'Красные флаги: типовые решения, формальная пожарная часть, сети «до забора» и противоречия между разделами.'
    ],
    '06-bez-razresheniya-zakonno': [
        'Разрешение нужно не всегда: слева — что можно строить свободно, справа — что закон относит к капитальным объектам.',
        'Ремонт и реконструкция различаются не объёмом работ, а тем, затрагиваются ли несущие конструкции и габариты здания.'
    ],
    '07-vri-uchastka': [
        'Три документа отвечают на разные вопросы: выписка — что разрешено, ПЗЗ — что допускает зона, ГПЗУ — что получится построить.',
        'Проверка участка занимает вечер и делается в таком порядке — от выписки до градплана.'
    ],
    '08-kak-chitat-gpzu': [
        'Пять разделов градплана и вопросы, на которые каждый из них отвечает.',
        'Что в ГПЗУ есть, а что придётся выяснять отдельно — запросами в сетевую организацию и изысканиями.'
    ],
    '09-skolko-stoit-proekt': [
        'Шесть факторов, из которых складывается стоимость проекта — площадь среди них не главный.',
        'Проектная документация нужна для разрешения, рабочая — для стройки. Разница в цене чаще всего именно здесь.'
    ],
    '10-pochemu-stroyka-stoit': [
        'Пять причин простоя и этап, на котором каждая из них обнаруживается.',
        'Последовательная подготовка растягивается на кварталы, параллельная укладывается в недели.'
    ],
    '01-uchastok-bez-proverki': [
        'Проверка участка укладывается в неделю и идёт в таком порядке.',
        'Какой документ на какой вопрос отвечает при проверке участка.'
    ],
    '02-prichiny-otkaza': [
        'Каждая причина отказа появляется на своём этапе — большинство видно задолго до подачи.',
        'Последовательность, при которой отказ маловероятен.'
    ],
    '03-gpzu-prostymi-slovami': [
        'Что искать в градплане и зачем — навигация по документу.',
        'Почему ГПЗУ получают до концепции здания, а не после.'
    ],
    '04-postroil-bez-razresheniya': [
        'Что можно и чего нельзя делать со зданием, построенным без разрешения.',
        'Путь легализации: от аудита ситуации до разрешения на ввод.'
    ],
    '05-ekonomiya-na-geologii': [
        'На чём экономят и что за это платят — пропорции говорят сами за себя.',
        'Изыскания идут параллельно другим процедурам и почти не двигают график.'
    ],
}


def main(only):
    files = sorted(f for f in os.listdir(SRC) if f.endswith('.md'))
    if only:
        files = [f for f in files if any(f.startswith(s) for s in only)]
    os.makedirs(OUT, exist_ok=True)
    index = []
    for f in files:
        meta, body = parse(os.path.join(SRC, f))
        slug = meta.get('slug') or f[:-3]
        bl = blocks(body)
        notes = CAPTIONS.get(slug, ['', ''])
        d = os.path.join(OUT, slug)
        os.makedirs(d, exist_ok=True)
        write_txt(os.path.join(d, 'статья.txt'), meta, bl, notes)
        write_docx(os.path.join(d, 'статья.docx'), meta, bl, notes)
        for src, dst in (('%s-cover.png' % slug, 'cover.png'),
                         ('%s-1.png' % slug, 'img-1.png'),
                         ('%s-2.png' % slug, 'img-2.png')):
            p = os.path.join(IMG, src)
            if os.path.exists(p):
                shutil.copy(p, os.path.join(d, dst))
        chars = sum(len(t) for _, t in bl)
        index.append((slug, meta['title'], meta.get('tags', ''), chars, notes))
        print('%-32s %5d знаков' % (slug, chars))

    lines = ['МАТЕРИАЛЫ ДЛЯ ДЗЕНА', '',
             'В каждой папке: текст статьи в Word (статья.docx) и в блокноте (статья.txt),',
             'обложка (cover.png, 1280×720) и картинки внутрь текста (img-1.png, img-2.png — 1200×675).',
             'В тексте отмечено, после какого блока ставить каждую картинку.', '', '=' * 62, '']
    for slug, title, tags, chars, notes in index:
        lines += [title, 'Папка: %s · знаков: ~%d' % (slug, chars), 'Теги: ' + tags, '',
                  'Подписи к картинкам (каждая вставляется в поле «Добавьте описание»):']
        names = ['cover.png'] + ['img-%d.png' % i for i in range(1, len(notes))]
        for name, cap in zip(names, notes):
            lines += ['  %s — %s' % (name, cap)]
        lines += ['', '-' * 62, '']
    io.open(os.path.join(OUT, 'ЧИТАТЬ-ПЕРВЫМ.txt'), 'w', encoding='utf-8-sig',
            newline='\r\n').write('\n'.join(lines))
    print('\nПакет собран:', OUT)


if __name__ == '__main__':
    main(sys.argv[1:])
