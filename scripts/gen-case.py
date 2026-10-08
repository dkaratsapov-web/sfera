#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Кейс проекта в Word и в блокнот.

Источник — content/kejs-sfera.md. Заказчику кейс нужен в виде, который
можно переслать или положить в презентацию, а не в разметке.

Запуск: python3 scripts/gen-case.py
Зависимости: pip install python-docx
"""

import io
import os
import re

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'kejs-sfera.md')
OUT = os.path.join(ROOT, 'build')

INK = RGBColor(0x1A, 0x1A, 0x1A)
GREY = RGBColor(0x6B, 0x6B, 0x6B)
ACCENT = RGBColor(0xE2, 0x62, 0x1B)


def para(doc, text='', size=11, bold=False, color=INK, after=6, align=None):
    p = doc.add_paragraph()
    # Жирный кусок в **звёздочках** — единственная разметка, которую
    # мы себе позволяем в тексте кейса.
    for i, part in enumerate(text.split('**')):
        if not part:
            continue
        r = p.add_run(part)
        r.font.size = Pt(size)
        r.font.bold = bold or (i % 2 == 1)
        r.font.color.rgb = color
        r.font.name = 'Georgia' if size >= 14 else 'Calibri'
    p.paragraph_format.space_after = Pt(after)
    if align:
        p.alignment = align
    return p


def main():
    lines = io.open(SRC, encoding='utf-8').read().split('\n')
    doc = Document()
    doc.styles['Normal'].font.name = 'Calibri'
    doc.styles['Normal'].font.size = Pt(11)

    buf = []

    def flush():
        if buf:
            para(doc, ' '.join(buf), size=11, after=9)
            del buf[:]

    img_re = re.compile(r'^!\[(.*?)\]\((.+?)\)$')

    for ln in lines:
        t = ln.rstrip()
        m = img_re.match(t)
        if m:
            flush()
            cap, rel = m.group(1), m.group(2)
            src = os.path.join(ROOT, 'build', rel)
            if not os.path.isfile(src):
                # Снимка нет — пишем об этом в документе, а не молчим:
                # пустое место заметят поздно, а строку увидят сразу.
                para(doc, '[нет снимка: %s — соберите python3 scripts/gen-case-shots.py]' % rel,
                     size=10, color=GREY, after=10)
                continue
            # Телефон уже и выше: во всю ширину листа он выглядит нелепо.
            width = Cm(7.5) if 'phone' in rel else Cm(16)
            doc.add_picture(src, width=width)
            doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
            if cap:
                para(doc, cap, size=9.5, color=GREY, after=14,
                     align=WD_ALIGN_PARAGRAPH.CENTER)
            continue
        if t.startswith('# '):
            flush()
            para(doc, t[2:], size=24, bold=True, after=2)
        elif t.startswith('## '):
            flush()
            para(doc, t[3:], size=15, bold=True, color=ACCENT, after=8)
        elif t.startswith('- '):
            flush()
            q = doc.add_paragraph(t[2:].rstrip(';').rstrip('.'), style='List Bullet')
            q.paragraph_format.space_after = Pt(3)
            for r in q.runs:
                r.font.size = Pt(11)
        elif t == '':
            flush()
        else:
            buf.append(t)
    flush()

    if not os.path.isdir(OUT):
        os.makedirs(OUT)
    docx = os.path.join(OUT, 'kejs-sfera.docx')
    doc.save(docx)

    txt = os.path.join(OUT, 'kejs-sfera.txt')
    plain = []
    for ln in lines:
        t = ln.rstrip()
        t = t.replace('**', '')
        m = img_re.match(t)
        if m:
            plain.append('[снимок: %s]' % (m.group(1) or m.group(2)))
            continue
        if t.startswith('## '):
            plain += ['', t[3:].upper(), '-' * len(t[3:])]
        elif t.startswith('# '):
            plain += [t[2:].upper(), '=' * len(t[2:])]
        else:
            plain.append(t)
    io.open(txt, 'w', encoding='utf-8').write('\n'.join(plain) + '\n')

    print('Готово: ' + docx)
    print('        ' + txt)


if __name__ == '__main__':
    main()
