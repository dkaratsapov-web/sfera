#!/bin/bash
# Опись сервера: что на нём живёт, что занимает место, что заброшено.
# НИЧЕГО НЕ МЕНЯЕТ И НЕ УДАЛЯЕТ — только смотрит.
#
# Запуск: bash inventory.sh
#
# Нужен перед тем, как ставить новый сайт на сервер, где раньше что-то
# было. Удалять вслепую нельзя: под «старым ненужным сайтом» легко
# оказывается работающий, про который забыли.

set -uo pipefail

MY_IP=$(curl -s --max-time 5 ifconfig.me 2>/dev/null || hostname -I | awk '{print $1}')

hr() { echo; echo "──────── $* ────────"; }

hr "СЕРВЕР"
. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME"
echo "адрес: $MY_IP"
free -m | awk '/^Mem:/{printf "память: %s МБ всего, %s свободно\n", $2, $7}'
df -h / | awk 'NR==2{printf "диск: %s занято из %s (%s), свободно %s\n", $3, $2, $5, $4}'

hr "САЙТЫ В NGINX"
for d in /etc/nginx/sites-enabled /etc/nginx/conf.d; do
  [ -d "$d" ] || continue
  for f in "$d"/*; do
    [ -e "$f" ] || continue
    names=$(grep -hoP 'server_name\s+\K[^;]+' "$f" 2>/dev/null | tr '\n' ' ')
    roots=$(grep -hoP '^\s*root\s+\K[^;]+' "$f" 2>/dev/null | sort -u | tr '\n' ' ')
    echo
    echo "конфиг: $f"
    echo "  домены: ${names:-—}"
    echo "  корень: ${roots:-—}"
    # Куда на самом деле смотрит домен: если не сюда, сайт уже переехал
    # или брошен.
    for n in $names; do
      case "$n" in
        _|localhost|*\**) continue ;;
      esac
      ip=$(getent hosts "$n" 2>/dev/null | awk '{print $1}' | head -1)
      if [ -z "$ip" ]; then
        echo "  $n → домен не резолвится (скорее всего, заброшен)"
      elif [ "$ip" = "$MY_IP" ]; then
        echo "  $n → смотрит СЮДА, сайт рабочий"
      else
        echo "  $n → смотрит на $ip, то есть НЕ сюда"
      fi
    done
    for r in $roots; do
      if [ -d "$r" ]; then
        sz=$(du -sh "$r" 2>/dev/null | cut -f1)
        last=$(find "$r" -type f -printf '%TY-%Tm-%Td\n' 2>/dev/null | sort -r | head -1)
        echo "  размер: $sz, последний изменённый файл: ${last:-неизвестно}"
      else
        echo "  корень $r не существует — конфиг висит впустую"
      fi
    done
  done
done

hr "ЧТО ЛЕЖИТ В КАТАЛОГАХ САЙТОВ"
for base in /var/www /srv /home /opt; do
  [ -d "$base" ] || continue
  for d in "$base"/*; do
    [ -d "$d" ] || continue
    sz=$(du -sh "$d" 2>/dev/null | cut -f1)
    last=$(find "$d" -type f -printf '%TY-%Tm-%Td\n' 2>/dev/null | sort -r | head -1)
    used=""
    grep -rqF "$d" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null && used="есть в конфиге nginx"
    echo "$sz  $d  (последняя правка: ${last:-?}) ${used:+← $used}"
  done
done

hr "КРУПНОЕ НА ДИСКЕ"
du -sh /var/* /root /opt 2>/dev/null | sort -rh | head -12
echo
echo "журналы:"
du -sh /var/log 2>/dev/null
echo "кеш пакетов:"
du -sh /var/cache 2>/dev/null

hr "СЕРТИФИКАТЫ"
if [ -d /etc/letsencrypt/live ]; then
  for c in /etc/letsencrypt/live/*/; do
    [ -d "$c" ] || continue
    name=$(basename "$c")
    exp=$(openssl x509 -enddate -noout -in "$c/cert.pem" 2>/dev/null | cut -d= -f2)
    echo "$name — действует до: ${exp:-?}"
  done
else
  echo "сертификатов Let's Encrypt нет"
fi

hr "БАЗЫ ДАННЫХ"
for s in mysql mariadb postgresql; do
  st=$(systemctl is-active "$s" 2>/dev/null)
  [ "$st" = "active" ] && echo "$s: работает"
done
if systemctl is-active mysql mariadb >/dev/null 2>&1; then
  mysql -e "SELECT table_schema AS db, ROUND(SUM(data_length+index_length)/1024/1024) AS mb FROM information_schema.tables GROUP BY 1 ORDER BY 2 DESC;" 2>/dev/null \
    || echo "  (список баз требует пароля)"
fi

hr "ЗАДАНИЯ ПО РАСПИСАНИЮ"
ls -1 /etc/cron.d/ 2>/dev/null
crontab -l 2>/dev/null | grep -v '^#' | grep -v '^$' || echo "у root заданий нет"

hr "ИТОГ"
echo "Смотрите выше строки «смотрит на ... то есть НЕ сюда» и"
echo "«домен не резолвится» — это кандидаты на удаление."
echo "Удалять по одному и только после архива. Команды — в"
echo "docs/perenos-na-vps.md, раздел «Уборка старых сайтов»."
