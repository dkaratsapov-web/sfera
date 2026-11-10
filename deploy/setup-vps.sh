#!/bin/bash
# Первичная настройка VPS под «Сферу».
# Запускать от root один раз: bash setup-vps.sh
#
# Дистрибутив определяется сам: Ubuntu, Debian, AlmaLinux, Rocky, CentOS.
# Версия PHP тоже — берётся та, что есть в репозиториях системы, и
# подставляется в конфиг nginx. Хардкод версии уже подводил: на образе
# с другим PHP сокет не совпадал, и сайт отдавал 502 на каждый php-файл.
#
# Что делает: ставит nginx и PHP, создаёт структуру каталогов, заводит
# пользователя для деплоя, выпускает сертификат, готовит расписание.
#
# Чего НЕ делает: не переносит токены и данные — это отдельный шаг,
# он описан в docs/perenos-na-vps.md.

set -euo pipefail

DOMAIN_IDN="xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai"   # проектирование-под-ключ.рф
BASE="/var/www/sfera"
ROOT="$BASE/public_html"
DEPLOY_USER="deploy"

say() { echo; echo "=== $* ==="; }
die() { echo; echo "ОСТАНОВКА: $*" >&2; exit 1; }

[ "$(id -u)" = "0" ] || die "скрипт запускается от root"

say "Что за система"
. /etc/os-release 2>/dev/null || die "не удалось определить дистрибутив"
echo "$PRETTY_NAME"

case "${ID}${ID_LIKE:-}" in
  *debian*|*ubuntu*) FAMILY="deb" ;;
  *rhel*|*fedora*|*centos*) FAMILY="rpm" ;;
  *) die "дистрибутив не поддержан скриптом: $PRETTY_NAME. Ставьте nginx и php-fpm вручную, конфиг nginx из deploy/nginx-sfera.conf подойдёт." ;;
esac

# Панель управления перехватывает nginx и конфиги сайтов. Если она стоит,
# ручная настройка либо не применится, либо развалит панель.
for panel in /usr/local/mgr5 /usr/local/cpanel /usr/local/ispmgr /usr/local/vesta /usr/local/hestia; do
  [ -d "$panel" ] && die "на сервере стоит панель управления ($panel).
Сайт настраивается через неё, иначе панель и этот скрипт будут спорить
за конфиги nginx. Либо разворачивайте сайт средствами панели, либо
возьмите чистый образ без панели."
done

say "Пакеты"
if [ "$FAMILY" = "deb" ]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq nginx certbot rsync curl \
    php-fpm php-curl php-mbstring php-xml php-zip php-gd
else
  dnf install -y -q nginx certbot rsync curl \
    php-fpm php-curl php-mbstring php-xml php-zip || \
  yum install -y -q nginx certbot rsync curl \
    php-fpm php-curl php-mbstring php-xml php-zip
fi

say "Версия PHP и сокет"
# Сокет php-fpm называется по-разному: php8.2-fpm.sock в Debian,
# php-fpm.sock в RHEL. Ищем по факту, а не по догадке.
systemctl enable --now php*-fpm >/dev/null 2>&1 || systemctl enable --now php-fpm >/dev/null 2>&1 || true
PHP_SOCK=""
for i in 1 2 3 4 5; do
  PHP_SOCK=$(find /run /var/run -name '*fpm*.sock' -type s 2>/dev/null | head -1)
  [ -n "$PHP_SOCK" ] && break
  sleep 2
done
if [ -z "$PHP_SOCK" ]; then
  # RHEL по умолчанию слушает порт, а не сокет.
  if ss -ltn 2>/dev/null | grep -q '127.0.0.1:9000'; then
    PHP_SOCK="127.0.0.1:9000"
  else
    die "php-fpm не запустился или не создал сокет. Проверьте: systemctl status php-fpm"
  fi
fi
echo "php: $(php -v 2>/dev/null | head -1)"
echo "сокет: $PHP_SOCK"

say "Память и подкачка"
# На тарифах с 1 ГБ RAM связка nginx + php-fpm + сбор аналитики упирается
# в память, и OOM killer выносит php-fpm: сайт начинает отдавать 502 без
# видимой причины. Файл подкачки это снимает.
RAM_MB=$(free -m | awk '/^Mem:/{print $2}')
echo "оперативной памяти: ${RAM_MB} МБ"
if [ "$RAM_MB" -lt 2048 ] && [ ! -f /swapfile ]; then
  SWAP_MB=2048
  FREE_MB=$(df -m --output=avail / | tail -1)
  if [ "$FREE_MB" -gt 4096 ]; then
    echo "создаю файл подкачки на ${SWAP_MB} МБ"
    fallocate -l "${SWAP_MB}M" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=$SWAP_MB status=none
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
    swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
    # На малой памяти подкачку лучше трогать реже, но раньше, чем начнётся
    # отстрел процессов.
    sysctl -q vm.swappiness=10
    grep -q '^vm.swappiness' /etc/sysctl.conf || echo 'vm.swappiness=10' >> /etc/sysctl.conf
  else
    echo "места на диске мало (${FREE_MB} МБ) — подкачку не создаю"
  fi
else
  echo "подкачка не нужна или уже есть"
fi

say "Структура каталогов"
# Код ищет конфиги и данные как dirname(DOCUMENT_ROOT) — то есть на уровень
# выше корня сайта. Повторяем раскладку Beget, иначе пришлось бы править
# каждый php-файл.
mkdir -p "$ROOT" "$BASE/max-queue/media" "$BASE/chat-dialogs" \
         "$BASE/analytics" /var/www/certbot

say "Пользователь для деплоя"
id -u "$DEPLOY_USER" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$DEPLOY_USER"
mkdir -p "/home/$DEPLOY_USER/.ssh"
chmod 700 "/home/$DEPLOY_USER/.ssh"
touch "/home/$DEPLOY_USER/.ssh/authorized_keys"
chmod 600 "/home/$DEPLOY_USER/.ssh/authorized_keys"
chown -R "$DEPLOY_USER:$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"

say "Права"
# Статику заливает deploy, а данные пишет php-fpm (www-data).
# Поэтому общая группа и setgid на каталогах данных: новые файлы
# наследуют группу, и очередь не упирается в права после деплоя.
usermod -aG www-data "$DEPLOY_USER"
chown -R "$DEPLOY_USER:www-data" "$ROOT"
chown -R www-data:www-data "$BASE/max-queue" "$BASE/chat-dialogs" "$BASE/analytics"
chmod -R 2775 "$BASE/max-queue" "$BASE/chat-dialogs" "$BASE/analytics"
chmod 755 "$BASE"

say "Настройка php-fpm под малую память"
# По умолчанию пул динамический и допускает полсотни процессов. На 1 ГБ
# это гарантированный OOM под нагрузкой: каждый воркер съедает десятки
# мегабайт. Ограничиваем по факту доступной памяти.
POOL=$(find /etc/php -name 'www.conf' 2>/dev/null | head -1)
[ -z "$POOL" ] && POOL=$(find /etc/php-fpm.d -name 'www.conf' 2>/dev/null | head -1)
if [ -n "$POOL" ] && [ "$RAM_MB" -lt 2048 ]; then
  sed -i 's/^pm\.max_children *=.*/pm.max_children = 6/' "$POOL"
  sed -i 's/^pm\.start_servers *=.*/pm.start_servers = 2/' "$POOL"
  sed -i 's/^pm\.min_spare_servers *=.*/pm.min_spare_servers = 1/' "$POOL"
  sed -i 's/^pm\.max_spare_servers *=.*/pm.max_spare_servers = 3/' "$POOL"
  echo "пул php-fpm ограничен шестью процессами: $POOL"
  systemctl restart php*-fpm 2>/dev/null || systemctl restart php-fpm 2>/dev/null || true
fi

say "nginx"
rm -f /etc/nginx/sites-enabled/default
mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled
# В RHEL каталогов sites-* нет, и conf.d не подхватывает их сам.
if ! grep -q 'sites-enabled' /etc/nginx/nginx.conf; then
  sed -i '/include .*conf\.d.*;/a\    include /etc/nginx/sites-enabled/*;' /etc/nginx/nginx.conf
fi

# Конфиг лежит рядом с этим скриптом. Подставляем найденный сокет php-fpm:
# в самом конфиге стоит путь Debian, на другой системе он другой.
sed "s|unix:/run/php/php8.2-fpm.sock|${PHP_SOCK#/}|; s|unix:unix:|unix:|" \
  "$(dirname "$0")/nginx-sfera.conf" > /etc/nginx/sites-available/sfera
if [ "${PHP_SOCK:0:1}" = "/" ]; then
  sed -i "s|fastcgi_pass [^;]*;|fastcgi_pass unix:${PHP_SOCK};|g" /etc/nginx/sites-available/sfera
else
  sed -i "s|fastcgi_pass [^;]*;|fastcgi_pass ${PHP_SOCK};|g" /etc/nginx/sites-available/sfera
fi
# Директива http2 on; понимается только с nginx 1.25. В Ubuntu 22.04
# идёт 1.18, и конфиг с ней не загружается вовсе. Старый вид — параметр
# listen — понимают обе версии, поэтому на всякий случай приводим к нему.
if ! nginx -v 2>&1 | grep -qE 'nginx/1\.(2[5-9]|[3-9][0-9])'; then
  sed -i '/^\s*http2 on;\s*$/d; s/listen 443 ssl;/listen 443 ssl http2;/; s/listen \[::\]:443 ssl;/listen [::]:443 ssl http2;/' \
    /etc/nginx/sites-available/sfera
fi

# Страховка от дубля try_files: в разных версиях Ubuntu содержимое
# snippets/fastcgi-php.conf отличается, и если там свой try_files —
# конфиг не загрузится.
if grep -q 'try_files' /etc/nginx/snippets/fastcgi-php.conf 2>/dev/null; then
  sed -i '/location ~ ..php/,/}/{/try_files/d}' /etc/nginx/sites-available/sfera
fi

# snippets/fastcgi-php.conf есть только в Debian.
if [ ! -f /etc/nginx/snippets/fastcgi-php.conf ]; then
  sed -i 's|include snippets/fastcgi-php.conf;|include fastcgi_params;\n            fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;|' \
    /etc/nginx/sites-available/sfera
fi
ln -sf /etc/nginx/sites-available/sfera /etc/nginx/sites-enabled/sfera

# Сертификата ещё нет — nginx с ssl_certificate не стартует. Поднимаем
# временный http-сервер, чтобы certbot прошёл проверку.
cat > /etc/nginx/sites-available/sfera-bootstrap <<NG
server {
    listen 80 default_server;
    server_name ${DOMAIN_IDN} www.${DOMAIN_IDN};
    root ${ROOT};
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 200 'ok'; add_header Content-Type text/plain; }
}
NG
rm -f /etc/nginx/sites-enabled/sfera
ln -sf /etc/nginx/sites-available/sfera-bootstrap /etc/nginx/sites-enabled/sfera-bootstrap
nginx -t && systemctl reload nginx

say "Сертификат Let's Encrypt"
echo "Домен должен уже указывать на этот сервер, иначе проверка не пройдёт."
certbot certonly --webroot -w /var/www/certbot \
  -d "$DOMAIN_IDN" -d "www.$DOMAIN_IDN" \
  --agree-tos --register-unsafely-without-email --non-interactive || {
    echo
    echo "Сертификат не выпустился. Обычно причина одна: домен ещё не"
    echo "переключён на этот сервер. Проверьте: dig +short $DOMAIN_IDN"
    echo "Когда адрес совпадёт с адресом сервера — повторите команду certbot."
    echo "Сайт пока отвечает заглушкой по http."
    exit 1
  }

say "Боевой конфиг"
rm -f /etc/nginx/sites-enabled/sfera-bootstrap
ln -sf /etc/nginx/sites-available/sfera /etc/nginx/sites-enabled/sfera
nginx -t && systemctl reload nginx

say "Публикация постов по расписанию"
# На Beget это делал планировщик панели. Очередь сама решает, чему пришло
# время, поэтому достаточно дёргать её раз в десять минут.
#
# Вызов именно по HTTP, а не `php publisher.php`: скрипт проверяет ключ
# запуска в $_GET['run'], а при запуске из командной строки $_GET пуст —
# он ответил бы 403 и молча ничего не опубликовал.
#
# Ключ берётся из bot.config.php (max_publish_key, иначе max_catchup_key
# или max_diag_key). Файл создаётся на следующем шаге, поэтому строка
# расписания пишется заготовкой: подставьте ключ и раскомментируйте.
cat > /etc/cron.d/sfera-publisher <<CRON
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
# Подставьте max_publish_key из ${BASE}/bot.config.php вместо КЛЮЧ
# и уберите решётку в начале строки:
# */10 * * * * www-data /usr/bin/curl -sS --max-time 120 "https://${DOMAIN_IDN}/bot/publisher.php?run=КЛЮЧ" >/dev/null 2>&1
CRON
chmod 644 /etc/cron.d/sfera-publisher
echo "Расписание публикаций создано заготовкой: /etc/cron.d/sfera-publisher"
echo "Включите его после того, как заполните bot.config.php."

say "Готово"
echo "Корень сайта:      $ROOT"
echo "Конфиги и данные:  $BASE  (lead.config.php, bot.config.php, max-queue/, …)"
echo
echo "Дальше по docs/perenos-na-vps.md:"
echo "  1. положить ssh-ключ деплоя в /home/$DEPLOY_USER/.ssh/authorized_keys"
echo "  2. создать $BASE/lead.config.php и $BASE/bot.config.php с токенами"
echo "  3. запустить деплой — GitHub Actions, workflow «Deploy to VPS»"
