#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Бриф на контент — из markdown в Word.

Заказчику бриф уходит файлом, который можно открыть на телефоне и
заполнить прямо в нём, поэтому markdown здесь не годится: вопросы
нумерованы, под каждым нужно место для ответа.

    python3 scripts/gen-brif.py
    → build/brif-kontent-sfera.docx
"""
import os
import re
import io

from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'brif-kontent.md')
OUT = os.path.join(ROOT, 'build', 'brif-kontent-sfera.docx')

ACCENT = RGBColor(0xFF, 0x5A, 0x1F)
MUTE = RGBColor(0x69, 0x70, 0x7E)
INK = RGBColor(0x2A, 0x2F, 0x3A)


def add_runs(par, text):
    """Разбирает **жирный** и *курсив* внутри строки."""
    for part in re.split(r'(\*\*[^*]+\*\*|\*[^*]+\*)', text):
        if not part:
            continue
        if part.startswith('**'):
            r = par.add_run(part[2:-2]); r.bold = True
        elif part.startswith('*'):
            r = par.add_run(part[1:-1]); r.italic = True; r.font.color.rgb = MUTE
        else:
            par.add_run(part)


def main():
    src = io.open(SRC, encoding='utf-8').read()
    doc = Document()

    st = doc.styles['Normal']
    st.font.name = 'Calibri'
    st.font.size = Pt(11)
    st.font.color.rgb = INK
    for s in doc.sections:
        s.top_margin = s.bottom_margin = Cm(2)
        s.left_margin = s.right_margin = Cm(2.2)

    # Абзацы markdown идут через пустую строку; заголовки и пункты
    # разбираем по префиксу, всё остальное — обычный текст.
    blocks = [b.strip() for b in src.split('\n\n') if b.strip()]
    for b in blocks:
        line = b.replace('\n', ' ')
        if line.startswith('# '):
            p = doc.add_paragraph()
            r = p.add_run(line[2:]); r.bold = True; r.font.size = Pt(20)
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_after = Pt(14)
        elif line.startswith('## '):
            doc.add_page_break() if doc.paragraphs[-1].text.strip() else None
            p = doc.add_paragraph()
            r = p.add_run(line[3:]); r.bold = True; r.font.size = Pt(15)
            r.font.color.rgb = ACCENT
            p.paragraph_format.space_before = Pt(10)
            p.paragraph_format.space_after = Pt(8)
        elif line.startswith('---'):
            continue
        elif line.startswith('- '):
            p = doc.add_paragraph(style='List Bullet')
            add_runs(p, line[2:])
        else:
            # Вопрос и пояснение «Зачем» лежат в одном блоке, разделённые
            # переводом строки: вопрос идёт жирным, пояснение — курсивом,
            # между ними ставится строка под ответ заказчика.
            vopros, zachem, primer = line, '', ''
            if '*Например:*' in vopros:
                vopros, primer = vopros.split('*Например:*', 1)
            if '*Зачем:*' in vopros:
                vopros, zachem = vopros.split('*Зачем:*', 1)
            p = doc.add_paragraph()
            add_runs(p, vopros.strip())
            p.paragraph_format.space_after = Pt(4)
            if zachem.strip():
                z = doc.add_paragraph()
                r = z.add_run('Зачем: ' + zachem.strip().strip('*'))
                r.italic = True
                r.font.size = Pt(10)
                r.font.color.rgb = MUTE
                z.paragraph_format.space_after = Pt(4)
            if primer.strip():
                e = doc.add_paragraph()
                r = e.add_run('Например: ' + primer.strip().strip('*'))
                r.italic = True
                r.font.size = Pt(10)
                r.font.color.rgb = MUTE
                e.paragraph_format.space_after = Pt(4)
            if vopros.strip().startswith('**'):
                a = doc.add_paragraph()
                r = a.add_run('Ответ: ' + '_' * 68)
                r.font.color.rgb = MUTE
                a.paragraph_format.space_after = Pt(12)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    doc.save(OUT)
    print('готово: %s (%d КБ)' % (OUT, os.path.getsize(OUT) // 1024))


if __name__ == '__main__':
    main()
