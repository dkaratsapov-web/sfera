#!/bin/bash
# Первичная настройка VPS под «Сферу». Ubuntu 22.04/24.04 или Debian 12.
# Запускать от root один раз: bash setup-vps.sh
#
# Что делает: ставит nginx и PHP, создаёт структуру каталогов, заводит
# пользователя для деплоя, выпускает сертификат, включает cron публикаций.
#
# Чего НЕ делает: не переносит токены и данные — это отдельный шаг,
# он описан в docs/perenos-na-vps.md.

set -euo pipefail

DOMAIN_IDN="xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai"   # проектирование-под-ключ.рф
BASE="/var/www/sfera"
ROOT="$BASE/public_html"
DEPLOY_USER="deploy"
PHPV="8.2"

say() { echo; echo "=== $* ==="; }

say "Пакеты"
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx rsync \
  "php${PHPV}-fpm" "php${PHPV}-curl" "php${PHPV}-mbstring" "php${PHPV}-xml" \
  "php${PHPV}-zip" "php${PHPV}-gd"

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

say "nginx"
if [ -f /etc/nginx/sites-enabled/default ]; then rm -f /etc/nginx/sites-enabled/default; fi
# Конфиг лежит рядом с этим скриптом.
cp "$(dirname "$0")/nginx-sfera.conf" /etc/nginx/sites-available/sfera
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
