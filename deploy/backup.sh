#!/bin/bash
# Резервная копия данных, которые живут только на сервере.
#
# Ставится в cron на самом сервере. Копии складывает рядом, но в отдельный
# каталог с ротацией: при отказе диска это не спасёт, зато спасёт при
# ошибке в коде, случайном удалении или неудачном обновлении.
#
# Снимок наружу забирается командой с рабочей машины (есть в
# docs/perenos-na-vps.md): так переписки клиентов не уезжают
# автоматически в чужое хранилище.

set -euo pipefail

BASE="/var/www/sfera"
DEST="$BASE/backups"
KEEP=14                       # сколько снимков хранить

mkdir -p "$DEST"
STAMP=$(date +%Y-%m-%d_%H%M)
OUT="$DEST/sfera-$STAMP.tar.gz"

# Корень сайта не копируем: он целиком собирается из репозитория.
# Копируем то, чего в git нет и быть не может.
tar -czf "$OUT" -C "$BASE" \
  --ignore-failed-read \
  lead.config.php bot.config.php \
  max-queue chat-dialogs analytics max-chats.json 2>/dev/null || true

chmod 600 "$OUT"

# Ротация: оставляем KEEP последних.
ls -1t "$DEST"/sfera-*.tar.gz 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f

echo "снимок: $OUT ($(du -h "$OUT" | cut -f1))"
