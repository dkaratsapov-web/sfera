# Готовые материалы

Копии того, что отдано заказчику, — на случай, если окружение пересоздано,
а `build/` (он в `.gitignore`) пуст. Источник правды не здесь: тексты лежат в
`content/`, сцены — в `content/dzen/scenes/` и `content/instagram/bg/`,
подписи — в `content/dzen/creatives.json`. Правка делается там, а эти файлы
пересобираются.

## Ноябрь 2026 — `2026-11/`

| Файл | Что это | Пересобрать |
|---|---|---|
| `dzen/37…41-*.docx` | Пять статей Дзена на 02–11.12: текст, обложка, фото и две инфографики на своих местах, подписи под каждой картинкой | `python3 scripts/gen-dzen-creatives.py dzen 37 38 39 40 41 && python3 scripts/gen-dzen-pack.py 37 38 39 40 41` |
| `instagram/11-prihodite-s-zadachey/` | Карусель «Нет чёткого ТЗ? Приходите с задачей», 9 слайдов | `python3 scripts/gen-ig-carousel.py 11-prihodite-s-zadachey` |
| `instagram/12-zdanie-eshche-ne-vashe/` | Карусель по посту 20.11 «Деньги вложены, а здание ещё не ваше», 8 слайдов | `python3 scripts/gen-ig-carousel.py 12-zdanie-eshche-ne-vashe` |
| `brif-kontent-sfera.docx` | Бриф на 100 вопросов, пустой — для отправки | `python3 scripts/gen-brif.py` |
| `brif-otvety-zakazchika.docx` | Бриф, заполненный заказчиком 18.11.2026 (текстом — `docs/brif-otvety.md`) | — |

Карточки постов каналов уже в репозитории: `public/bot/import/media/<дата>.jpg`.

Статья №39 не выходит без ответа ГИПа о моратории на АГО
(`docs/voprosy-gip.md`, вопрос 1).
