#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка базы знаний для чат-ассистента: public/chat-kb.json.

Источники (контент, не вёрстка):
  content/chat-assistant.json  — приветствие, быстрые вопросы, факты о компании;
  content/voprosy.json         — 30 вопросов страницы /voprosy/;
  content/articles/*.md        — заголовок, описание и блок faq каждой статьи.

Файл читает только public/chat.php на сервере: ответы ассистента строятся
по найденным здесь фрагментам, ничего не выдумывается.

Запуск: python3 scripts/gen-chat-kb.py
"""
import json
import os
import re
import glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def plain(s):
    """Снимает html-теги и markdown-ссылки, оставляя читаемый текст."""
    s = re.sub(r'\s+', ' ', s or '').strip()
    s = re.sub(r'<a[^>]*>(.*?)</a>', r'\1', s)
    s = re.sub(r'<[^>]+>', '', s)
    # Ссылка целиком: «[текст](/адрес)» → «текст». Снимать только скобки
    # нельзя — адрес остаётся в тексте и приезжает в ответ ассистента
    # хвостом вроде «разрешение на строительство(/articles/...)».
    s = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', s)
    return s.strip()


def first_link(s):
    m = re.search(r'href="([^"]+)"', s or '')
    return m.group(1) if m else ''


def front(path):
    """Разбирает YAML-шапку markdown-файла."""
    import yaml
    raw = open(path, encoding='utf-8').read()
    if not raw.startswith('---'):
        return {}, raw
    end = raw.find('\n---', 3)
    meta = yaml.safe_load(raw[3:end]) or {}
    return meta, raw[end + 4:]


def main():
    items = []

    cfg = json.load(open(os.path.join(ROOT, 'content/chat-assistant.json'), encoding='utf-8'))
    for f in cfg.get('facts', []):
        items.append({'q': f['t'], 'a': plain(f['a']), 'url': '', 'src': 'О компании'})

    vop = json.load(open(os.path.join(ROOT, 'content/voprosy.json'), encoding='utf-8'))
    for g in vop.get('groups', []):
        for it in g.get('items', []):
            items.append({
                'q': plain(it['q']),
                'a': plain(it['a']),
                'url': first_link(it['a']) or '/voprosy/',
                'src': 'Вопросы',
            })

    for path in sorted(glob.glob(os.path.join(ROOT, 'content/articles/*.md'))):
        slug = os.path.basename(path)[:-3]
        meta, body = front(path)
        if not meta.get('title'):
            continue
        url = '/articles/%s/' % slug
        # Ссылки схлопываем до разметки, иначе адрес останется в тексте.
        intro = plain(body.strip().split('\n\n')[0])
        intro = re.sub(r'[#*_>`]', '', intro).strip()
        items.append({
            'q': meta['title'],
            'a': (meta.get('description') or '') + (' ' + intro[:400] if intro else ''),
            'url': url,
            'src': 'Статья',
        })
        for qa in (meta.get('faq') or []):
            items.append({
                'q': plain(qa.get('question', '')),
                'a': plain(qa.get('answer', '')),
                'url': url,
                'src': 'Статья',
            })

    out = {
        'bot': cfg['bot'],
        'greeting': cfg['greeting'],
        'quick': cfg['quick'],
        'contactPrompt': cfg['contactPrompt'],
        'leadDone': cfg['leadDone'],
        'disclaimer': cfg['disclaimer'],
        'items': [i for i in items if i['q'] and i['a']],
    }
    dst = os.path.join(ROOT, 'public/chat-kb.json')
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    print('%s — %d фрагментов, %.1f КБ' % (dst, len(out['items']), os.path.getsize(dst) / 1024))


if __name__ == '__main__':
    main()
