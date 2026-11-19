#!/usr/bin/env bash
# Вход в Higgsfield CLI из облачной сессии.
#
# Вход хранится в ~/.config/higgsfield/ и живёт, пока живо окружение:
# токен на сутки, продлевается сам. При пересоздании окружения домашнюю
# папку стирают, и вход пропадает вместе с ней. Хранить токены в
# репозитории нельзя (CLAUDE.md, «Секреты только вне корня сайта»),
# поэтому вход восстанавливается так — один раз за окружение:
#
#   scripts/hf-login.sh --check   есть ли вход (для хука в начале сессии)
#   scripts/hf-login.sh           начать вход, напечатать ссылку
#   scripts/hf-login.sh '<адрес>' закончить вход адресом localhost:8765/…,
#                                 который пользователь пришлёт после входа
#
# Браузера в контейнере нет, а CLI ждёт ответа на localhost:8765. Ссылка
# открывается у пользователя, браузер уходит на его localhost и падает,
# но в адресе остаётся одноразовый код: без ключа PKCE, который лежит
# только здесь, он бесполезен. Этот адрес и передаётся сюда.
set -u
HF=${SFERA_HF:-/opt/node22/bin/higgsfield}
# Рабочее пространство аккаунта заказчика (не секрет — идентификатор).
WS=${SFERA_HF_WORKSPACE:-19e95a82-967e-46c2-a0b3-efb0fdc18c07}
LOG=${TMPDIR:-/tmp}/hf-login.log

authed() { timeout 60 "$HF" auth token >/dev/null 2>&1; }

if [ "${1:-}" = "--check" ]; then
  if authed; then
    echo "Higgsfield: вход есть."
  else
    echo "Higgsfield: входа нет — окружение пересоздано. До начала работы с креативами"
    echo "запусти scripts/hf-login.sh и сразу попроси пользователя войти по ссылке:"
    echo "вход ждёт два часа, а посреди задачи он прерывает работу."
  fi
  exit 0
fi

if [ -n "${1:-}" ]; then
  url=${1/localhost/127.0.0.1}
  curl -s -m 60 -o /dev/null -w "ответ CLI: %{http_code}\n" "$url"
  sleep 3
  if authed; then
    timeout 60 "$HF" workspace set "$WS" >/dev/null 2>&1
    timeout 60 "$HF" account status 2>&1 | sed 's/[^ ]*@[^ ]*/<почта>/'
    exit 0
  fi
  echo "Вход не завершился. Ссылка могла устареть: запусти scripts/hf-login.sh заново."
  exit 1
fi

if authed; then echo "Higgsfield: вход уже есть."; exit 0; fi
pkill -f 'higgsfield auth login' 2>/dev/null
rm -rf ~/higgsfield-auth-*
# setsid и nohup — чтобы ожидание входа пережило завершение команды:
# без них процесс умирал вместе с вызовом, и ссылка переставала работать.
BROWSER=echo setsid nohup timeout 7200 "$HF" auth login >"$LOG" 2>&1 </dev/null &
disown
for i in $(seq 1 20); do
  f=$(ls ~/higgsfield-auth-*/sign-in.html 2>/dev/null | head -1)
  [ -n "$f" ] && break
  sleep 1
done
[ -z "${f:-}" ] && { echo "CLI не выдал ссылку, лог: $LOG"; exit 1; }
echo "Ссылка для входа (ждёт два часа):"
grep -oE 'https://clerk[^"'"'"' <>]+' "$f" | head -1 | sed 's/&amp;/\&/g'
