#!/usr/bin/env bash
set -euo pipefail
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

MODE="${1:-}"
BASE="$(cd "$(dirname "$0")" && pwd)"
CFG="$BASE/bot.config.php"
LOG="$BASE/vps-cron.log"
DOMAIN="xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai"

if [ ! -r "$CFG" ]; then
  echo "[$(date '+%F %T')] [$MODE] skip: $CFG not readable" >> "$LOG"
  exit 0
fi

# Ротация лога, если вырос больше 300 КБ
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt 307200 ]; then
  tail -n 200 "$LOG" > "${LOG}.tmp" && mv "${LOG}.tmp" "$LOG"
fi

case "$MODE" in
  catchup)
    KEY="$(php -r '$c = @include $argv[1]; if (!is_array($c)) exit(0); $k = (string)($c["max_catchup_key"] ?? $c["max_diag_key"] ?? ""); if ($k !== "") echo rawurlencode($k);' "$CFG")"
    if [ -z "$KEY" ]; then
      echo "[$(date '+%F %T')] [catchup] skip: no max_catchup_key/max_diag_key" >> "$LOG"
      exit 0
    fi
    URL="https://${DOMAIN}/bot/max.php?catchup=${KEY}"
    ;;
  publish)
    KEY="$(php -r '$c = @include $argv[1]; if (!is_array($c)) exit(0); $k = (string)($c["max_publish_key"] ?? $c["max_catchup_key"] ?? $c["max_diag_key"] ?? ""); if ($k !== "") echo rawurlencode($k);' "$CFG")"
    if [ -z "$KEY" ]; then
      echo "[$(date '+%F %T')] [publish] skip: no max_publish_key" >> "$LOG"
      exit 0
    fi
    URL="https://${DOMAIN}/bot/publisher.php?run=${KEY}"
    ;;
  *)
    echo "Usage: $0 {catchup|publish}" >&2
    exit 1
    ;;
esac

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
CODE="$(curl -sk -o "$TMP" -w '%{http_code}' --max-time 90   --resolve "${DOMAIN}:443:127.0.0.1" "$URL" || echo 000)"
BODY="$(tr '\n' ' ' < "$TMP" | cut -c1-240)"
echo "[$(date '+%F %T')] [$MODE] HTTP $CODE | $BODY" >> "$LOG"
