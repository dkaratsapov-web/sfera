#!/bin/bash
# Убрать старый сайт с сервера — аккуратно, с возможностью передумать.
#
#   bash remove-site.sh <имя конфига в sites-enabled>
#   bash remove-site.sh --list        показать, что можно убрать
#
# Что делает по шагам:
#   1. показывает, что именно удаляется, и ждёт подтверждения;
#   2. складывает каталог сайта и его конфиг в архив;
#   3. отключает конфиг (не удаляя его из sites-available);
#   4. проверяет, что nginx после этого жив, и только тогда перезапускает;
#   5. каталог сайта удаляет последним, после удачной проверки.
#
# Архивы лежат в /root/removed-sites. Пока они на месте, всё обратимо.

set -euo pipefail

ARCH="/root/removed-sites"
[ "$(id -u)" = "0" ] || { echo "запускается от root"; exit 1; }

if [ "${1:-}" = "--list" ] || [ -z "${1:-}" ]; then
  echo "Конфиги в /etc/nginx/sites-enabled:"
  echo
  for f in /etc/nginx/sites-enabled/*; do
    [ -e "$f" ] || continue
    n=$(basename "$f")
    names=$(grep -hoP 'server_name\s+\K[^;]+' "$f" 2>/dev/null | tr '\n' ' ')
    root=$(grep -hoP '^\s*root\s+\K[^;]+' "$f" 2>/dev/null | head -1)
    printf '  %-28s %s\n' "$n" "${names:-—}"
    [ -n "$root" ] && printf '  %-28s корень: %s\n' "" "$root"
  done
  echo
  echo "Убрать: bash remove-site.sh <имя>"
  exit 0
fi

NAME="$1"
CONF="/etc/nginx/sites-enabled/$NAME"
[ -e "$CONF" ] || { echo "нет такого конфига: $CONF"; exit 1; }

REAL=$(readlink -f "$CONF")
ROOT=$(grep -hoP '^\s*root\s+\K[^;]+' "$REAL" 2>/dev/null | head -1)
NAMES=$(grep -hoP 'server_name\s+\K[^;]+' "$REAL" 2>/dev/null | tr '\n' ' ')

echo "Будет убрано:"
echo "  конфиг:  $REAL"
echo "  домены:  ${NAMES:-—}"
if [ -n "$ROOT" ] && [ -d "$ROOT" ]; then
  echo "  каталог: $ROOT ($(du -sh "$ROOT" 2>/dev/null | cut -f1))"
else
  echo "  каталог: ${ROOT:-—} (не существует)"
fi
echo
# Проверка на своих: каталог «Сферы» этим скриптом не трогаем.
case "$ROOT" in
  /var/www/sfera*) echo "ОТКАЗ: это каталог «Сферы», его удалять нельзя."; exit 1 ;;
esac
read -r -p "Продолжить? напишите да: " ans
[ "$ans" = "да" ] || { echo "отменено"; exit 0; }

mkdir -p "$ARCH"
STAMP=$(date +%Y-%m-%d_%H%M)
TAR="$ARCH/$NAME-$STAMP.tar.gz"

echo "складываю архив…"
if [ -n "$ROOT" ] && [ -d "$ROOT" ]; then
  tar -czf "$TAR" -C "$(dirname "$ROOT")" "$(basename "$ROOT")" "$REAL" 2>/dev/null || \
  tar -czf "$TAR" -C "$(dirname "$ROOT")" "$(basename "$ROOT")" 2>/dev/null
else
  tar -czf "$TAR" "$REAL"
fi
cp "$REAL" "$ARCH/$NAME-$STAMP.conf" 2>/dev/null || true
echo "архив: $TAR ($(du -sh "$TAR" | cut -f1))"

echo "отключаю конфиг…"
rm -f "$CONF"

if ! nginx -t 2>&1; then
  echo "nginx не принял конфигурацию — возвращаю как было"
  ln -sf "$REAL" "$CONF"
  exit 1
fi
systemctl reload nginx
echo "nginx перезапущен, остальные сайты работают"

if [ -n "$ROOT" ] && [ -d "$ROOT" ]; then
  echo
  read -r -p "Удалить сам каталог $ROOT? напишите да: " ans2
  if [ "$ans2" = "да" ]; then
    rm -rf "$ROOT"
    echo "каталог удалён, освободилось: $(df -h / | awk 'NR==2{print $4}') свободно на диске"
  else
    echo "каталог оставлен на месте"
  fi
fi

echo
echo "Готово. Если что-то пошло не так, всё лежит в $TAR"
echo "Файл конфига остался в /etc/nginx/sites-available — вернуть можно ссылкой."
