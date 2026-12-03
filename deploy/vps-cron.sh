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
    # Если владелец обновил max_token в /admin/klyuchi/ — автоматически ставим вебхук в MAX
    if [ -r "$BASE/vps-ensure-hook.php" ]; then
      TOK_HASH="$(php -r '$c = @include $argv[1]; echo is_array($c) ? md5((string)($c["max_token"] ?? "") . "|" . (string)($c["max_webhook_secret"] ?? "")) : "";' "$CFG")"
      OLD_HASH="$(cat "$BASE/.max-hook-hash" 2>/dev/null || true)"
      if [ -n "$TOK_HASH" ] && [ "$TOK_HASH" != "$OLD_HASH" ]; then
        OUT_H="$(php "$BASE/vps-ensure-hook.php" "$BASE" "$BASE/public_html" 2>&1 || true)"
        echo "[$(date '+%F %T')] [hook] $OUT_H" >> "$LOG"
        if printf '%s' "$OUT_H" | grep -q '^OK:'; then
          printf '%s' "$TOK_HASH" > "$BASE/.max-hook-hash"
        fi
      fi
    fi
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
BODY="$(php -r '$s = preg_replace("/\s+/u", " ", trim((string)@file_get_contents($argv[1]))); echo function_exists("mb_substr") ? mb_substr($s, 0, 220, "UTF-8") : substr($s, 0, 220);' "$TMP")"
echo "[$(date '+%F %T')] [$MODE] HTTP $CODE | $BODY" >> "$LOG"
