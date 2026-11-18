#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Где лежит Chromium.

Отдельный модуль, потому что путь к браузеру менялся уже дважды, а
генераторов графики тринадцать: когда версия каталога прописана в каждом
из них, обновление окружения кладёт их все разом и чинятся они по
одному. Здесь — единственное место, которое надо править.

    from browser import chrome
    CHROME = chrome()
"""
import glob
import os

# Последний рабочий путь: если поиск ничего не найдёт, ошибка Playwright
# будет понятнее, чем пустая строка.
FALLBACK = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'

PATTERNS = (
    '/opt/pw-browsers/chromium-*/chrome-linux*/chrome',
    '/opt/pw-browsers/chromium/chrome-linux*/chrome',
    '/opt/pw-browsers/chromium*-*/chrome-linux*/headless_shell',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
)


def chrome():
    """Путь к исполняемому файлу браузера. Берём самую свежую сборку."""
    env = os.environ.get('SFERA_CHROME')
    if env and os.path.exists(env):
        return env
    for pat in PATTERNS:
        found = sorted(glob.glob(pat))
        if found:
            return found[-1]
    return FALLBACK


if __name__ == '__main__':
    print(chrome())
