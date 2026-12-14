#!/usr/bin/env python3
"""
Парсер семантики Яндекс.Вордстат (Yandex Cloud Search API v2) через защищённый
мост /ads-bridge.php для SEO, Яндекс Директа, Дзена и VC.ru.

Примеры:
  python3 scripts/wordstat-parse.py --check
  python3 scripts/wordstat-parse.py --phrases "проектирование склада,рнс москва" --regions 1,213 --min-count 5 --out docs/files/semantics/2026-12-14-sklad
"""
import argparse
import csv
import json
import os
import sys
import time
import urllib.request

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"

MINUS_HINTS = (
    "скачать", "бесплатно", "диплом", "курсовая", "реферат", "вакансия",
    "работа", "обучение", "курсы", "книга", "учебник", "своими руками",
    "форум", "презентация", "автокад", "revit", "dwg", "б/у", "аренда",
)


def load_key() -> str:
    if not os.path.isfile(SECRETS_PATH):
        return ""
    with open(SECRETS_PATH, "r", encoding="utf-8") as f:
        for ln in f:
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, v = ln.split("=", 1)
                if k.strip() == "SFERA_ADS_BRIDGE_KEY":
                    return v.strip().strip('"').strip("'")
    return ""


def call_ws(key: str, op: str, payload: dict) -> dict:
    body = json.dumps({"key": key, "action": "wordstat", "op": op, "payload": payload}, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        BRIDGE_URL,
        data=body,
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "sfera-wordstat/2.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def classify_intent(phrase: str) -> str:
    p = phrase.lower()
    if any(m in p for m in MINUS_HINTS):
        return "minus"
    if any(w in p for w in ("цена", "стоимость", "сколько стоит", "калькулятор", "заказать", "под ключ", "смета", "расчет", "расчёт")):
        return "commercial_direct"
    if any(w in p for w in ("отказ", "штраф", "самострой", "ошибка", "проблема", "суд", "легализ", "спор")):
        return "pain_vc_dzen"
    if any(w in p for w in ("что такое", "как получить", "сроки", "список документов", "порядок", "нужно ли", "требования")):
        return "info_seo_dzen"
    return "commercial_seo"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="Проверить подключение к Wordstat API v2")
    ap.add_argument("--phrases", default="", help="Базовые фразы через запятую")
    ap.add_argument("--regions", default="1,213", help="ID регионов через запятую (1=МО+Москва, 213=Москва, 14=Тверь)")
    ap.add_argument("--num", type=int, default=100, help="Сколько фраз забирать на каждый базис (до 2000)")
    ap.add_argument("--min-count", type=int, default=5, help="Минимальная частотность")
    ap.add_argument("--out", default="", help="Префикс выходных файлов (создаст .csv и .md)")
    args = ap.parse_args()

    key = load_key()
    if not key:
        print("ERROR: SFERA_ADS_BRIDGE_KEY не найден в ~/.config/sfera/secrets.env", file=sys.stderr)
        return 1

    regions = [r.strip() for r in args.regions.split(",") if r.strip()]

    if args.check:
        res = call_ws(key, "topRequests", {"phrase": "проектирование склада", "regions": regions, "numPhrases": 5, "devices": ["DEVICE_ALL"]})
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res.get("ok") else 1

    bases = [p.strip() for p in args.phrases.split(",") if p.strip()]
    if not bases:
        print("Укажите --phrases или --check", file=sys.stderr)
        return 1

    seen = {}
    for base in bases:
        res = call_ws(key, "topRequests", {
            "phrase": base,
            "regions": regions,
            "numPhrases": args.num,
            "devices": ["DEVICE_ALL"],
        })
        if not res.get("ok"):
            print(f"WARN [{base}]: HTTP {res.get('http')} {res.get('error')} {str(res.get('data'))[:200]}", file=sys.stderr)
            continue
        data = res.get("data") or {}
        items = data.get("results") or data.get("topRequests") or []
        for it in items:
            ph = (it.get("phrase") or "").strip()
            cnt = int(it.get("count") or 0)
            if not ph or cnt < args.min_count:
                continue
            if ph not in seen or cnt > seen[ph]["count"]:
                seen[ph] = {
                    "phrase": ph,
                    "count": cnt,
                    "base": base,
                    "intent": classify_intent(ph),
                }
        time.sleep(0.25)

    rows = sorted(seen.values(), key=lambda x: (-x["count"], x["phrase"]))
    print(f"Собрано уникальных фраз (частотность >= {args.min_count}): {len(rows)}")

    if args.out:
        os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
        csv_path = args.out + ".csv"
        md_path = args.out + ".md"
        with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["phrase", "count", "intent", "base"], delimiter=";")
            w.writeheader()
            w.writerows(rows)
        with open(md_path, "w", encoding="utf-8") as f:
            f.write(f"# Семантика Вордстат (регионы: {', '.join(regions)}, от {args.min_count}/мес)\n\n")
            f.write(f"Всего фраз: **{len(rows)}**\n\n")
            f.write("| Запрос | Частотность | Контур | Базис |\n|---|---:|---|---|\n")
            for r in rows[:250]:
                f.write(f"| {r['phrase']} | {r['count']} | `{r['intent']}` | {r['base']} |\n")
        print(f"Сохранено: {csv_path} и {md_path}")
    else:
        for r in rows[:30]:
            print(f"{r['count']:6d}  [{r['intent']:17s}]  {r['phrase']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
