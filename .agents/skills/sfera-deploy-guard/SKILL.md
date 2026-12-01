---
name: sfera-deploy-guard
description: Обязательный чек-лист перед коммитом и выкладкой проекта «Сфера» на VPS Reg.ru. Используй перед любым git commit/push или деплоем в ветку claude/great-einstein-1a4gau.
---

# Защита выкладки (Deploy Guard) для «Сферы»

Перед коммитом и отправкой изменений в репозиторий проверь каждый пункт:

1. **Секреты и мусор:**
   - Выполни `git status` и `git diff --stat`.
   - Убедись, что в коммит не попали `lead.config.php`, `bot.config.php`, токены, пароли, временные скриншоты или случайные папки.
2. **Версия кэша ассетов:**
   - Если правился `public/css/styles.css` — поднят `?v=NN` в `app/layout.jsx`.
   - Если правился `public/js/main.js` или `chat.js` — поднят `?v=NN` в `app/layout.jsx`.
3. **База чат-ассистента:**
   - Если добавлялись/правились статьи в `content/articles/` или `content/voprosy.json` — пересобрана база: `python scripts/gen-chat-kb.py`.
4. **Машинные гейты контента и уникальности:**
   ```powershell
   python scripts/check-kontent.py --only-errors
   python scripts/check-unique.py --limit 2
   ```
5. **Сборка Next.js:**
   ```powershell
   npm run build
   ```
   При правках только админки/аналитики убедись, что публичный `out/index.html` не изменился.
6. **Правило веток:**
   - Коммит сначала в рабочую ветку (`claude/continuing-work-1g2hxs`), затем после подтверждения владельца — `merge --ff-only` в деплойную ветку `claude/great-einstein-1a4gau` и `push` (запускает `deploy-vps.yml`).