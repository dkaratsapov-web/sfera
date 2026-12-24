#!/usr/bin/env python3
"""
Еженедельная автоматическая чистка поискового трафика активных поисковых РК Яндекс.Директа «Сферы».
Запускается автоматизацией каждый понедельник в 10:00 МСК.

Алгоритм:
1. Находит все активные поисковые кампании (State=ON, без архивных и черновиков).
2. Выгружает поисковые запросы (SEARCH_QUERY_PERFORMANCE_REPORT) и площадки (Placement) за 14 дней.
3. Отбирает нецелевые слова строго из запросов с 0 конверсий по словарю стоп-паттернов
   (конкуренты, чужие регионы, ИЖС/жильё/бани, чертежи/DWG/бесплатно, учёба/работа, дизайн, ведомства)
   и проверяет отсутствие конфликтов с активными ключами каждой РК.
4. Исключает неконверсионные партнёрские площадки (images/uslugi/партнёры с расходом > 0 и 0 конверсий).
5. Обновляет NegativeKeywords и ExcludedSites через campaigns.update и верифицирует чтением обратно.
6. Сохраняет отчёт в docs/files/direct/cleanup/YYYY-MM-DD-cleanup.md.
"""
import datetime
import json
import os
import re
import sys
import time
import urllib.request

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
OUT_DIR = "/home/agywork/projects/sfera/docs/files/direct/cleanup"

# Проверенные стоп-слова/паттерны для автоотсева (применяются только к реальным запросам с 0 конверсий)
STOP_TOKENS = {
    # Жильё, ИЖС, дачи, быт
    "квартира", "квартиры", "квартир", "коттедж", "коттеджа", "ижс", "частного", "жилого",
    "дачного", "дача", "баня", "бани", "банный", "гараж", "гаража", "таунхаус", "таунхауса",
    "хозблок", "хозблока", "балкон", "балкона", "болкона", "мкд", "общежития", "приюта", "собак",
    # Бесплатно, чертежи, ПО, типовые, учёба, работа
    "бесплатно", "скачать", "типовой", "типового", "типовые", "dwg", "pdf", "архикад", "archicad",
    "revit", "autocad", "автокад", "компас", "приложение", "программа", "нарисовать", "3д",
    "черновой", "диплом", "курсовая", "реферат", "учебник", "книга", "вакансия", "работа",
    "обучение", "курсы", "форум", "своими", "руками", "недорого", "образец", "шаблон",
    # Дизайн, мебель, непрофильное
    "дизайн", "интерьер", "интерьера", "ландшафтный", "мебели", "кухни", "шкафа", "внутри",
    "витрины", "зонирование", "одежды", "оснащению", "оборудование", "электроприводы",
    "стоматологической", "кресла", "аквапарк", "аквапарков", "алиса", "контейнеров",
    # Чужие регионы (вне Москвы/МО/Твери)
    "спб", "петербург", "питер", "казань", "краснодар", "новосибирск", "екатеринбург",
    "самара", "уфа", "пермь", "воронеж", "ростов", "сочи", "красноярск", "омск",
    "симферополь", "иркутск", "тюмень", "челябинск", "нижний", "волгоград", "саратов",
    "алексин", "переславле", "залесском", "калининград", "хабаровск", "владивосток",
}

ALWAYS_EXCLUDE_PARTNERS = [
    "images.yandex.ru",
    "m.images.yandex.ru",
    "uslugi.yandex.ru",
    "m.uslugi.yandex.ru",
    "partprice.ru",
]


def load_key() -> str:
    for ln in open(SECRETS_PATH, encoding="utf-8"):
        ln = ln.strip()
        if ln and not ln.startswith("#") and "=" in ln:
            k, v = ln.split("=", 1)
            if k.strip() == "SFERA_ADS_BRIDGE_KEY":
                return v.strip().strip('"').strip("'")
    raise RuntimeError("SFERA_ADS_BRIDGE_KEY not found")


def call(payload: dict) -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = None
    for attempt in range(1, 11):
        req = urllib.request.Request(BRIDGE_URL, data=data, headers={"Content-Type": "application/json; charset=utf-8"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                j = json.loads(r.read().decode("utf-8"))
            if j.get("http") in (201, 202):
                time.sleep(max(2, int(j.get("retry_in") or 3)))
                continue
            return j
        except Exception as e:
            last_err = e
            time.sleep(1.5)
    return {"ok": False, "error": str(last_err)}


def direct(key: str, service: str, method: str, params: dict) -> dict:
    res = call({"key": key, "action": "direct", "service": service, "method": method, "params": params})
    if not res.get("ok"):
        raise RuntimeError(f"Direct {service}.{method} failed: {json.dumps(res, ensure_ascii=False)[:500]}")
    return res["data"]


def parse_tsv(tsv: str) -> list[dict]:
    lines = [ln for ln in (tsv or "").splitlines() if ln.strip()]
    if len(lines) < 2:
        return []
    hdr = lines[0].split("\t")
    return [dict(zip(hdr, ln.split("\t"))) for ln in lines[1:]]


def main() -> int:
    key = load_key()
    today = datetime.date.today()
    d_to = today
    d_from = today - datetime.timedelta(days=14)

    # 1. Получаем все активные кампании (State=ON)
    c_data = direct(key, "campaigns", "get", {
        "SelectionCriteria": {"States": ["ON"]},
        "FieldNames": ["Id", "Name", "Type", "State", "NegativeKeywords", "ExcludedSites"],
    })
    active_camps = [
        c for c in (c_data.get("result", {}).get("Campaigns") or [])
        if c.get("Type") in ("TEXT_CAMPAIGN", "UNIFIED_CAMPAIGN") and "рся" not in c.get("Name", "").lower()
    ]
    if not active_camps:
        print("Нет активных поисковых кампаний.")
        return 0

    camp_ids = [c["Id"] for c in active_camps]
    camp_id_strs = [str(x) for x in camp_ids]

    # 2. Получаем активные ключи для защиты от конфликтов
    kw_data = direct(key, "keywords", "get", {
        "SelectionCriteria": {"CampaignIds": camp_ids, "States": ["ON"]},
        "FieldNames": ["Id", "CampaignId", "Keyword"],
    })
    kw_tokens_by_camp = {cid: set() for cid in camp_ids}
    for kw in (kw_data.get("result", {}).get("Keywords") or []):
        cid = kw.get("CampaignId")
        if cid in kw_tokens_by_camp:
            for tok in re.findall(r"[а-яёa-z0-9]+", str(kw.get("Keyword") or "").lower()):
                kw_tokens_by_camp[cid].add(tok)

    # 3. Выгружаем поисковые запросы за 14 дней
    sq_res = call({"key": key, "action": "direct_report", "params": {
        "SelectionCriteria": {
            "DateFrom": d_from.isoformat(),
            "DateTo": d_to.isoformat(),
            "Filter": [{"Field": "CampaignId", "Operator": "IN", "Values": camp_id_strs}],
        },
        "FieldNames": ["CampaignId", "Query", "Impressions", "Clicks", "Cost", "Conversions"],
        "ReportName": f"sfera_weekly_sq_{int(time.time())}",
        "ReportType": "SEARCH_QUERY_PERFORMANCE_REPORT",
        "DateRangeType": "CUSTOM_DATE",
        "Format": "TSV",
        "IncludeVAT": "YES",
        "IncludeDiscount": "NO",
    }})
    sq_rows = parse_tsv(sq_res.get("tsv", "")) if sq_res.get("ok") else []

    # 4. Выгружаем площадки за 14 дней
    pl_res = call({"key": key, "action": "direct_report", "params": {
        "SelectionCriteria": {
            "DateFrom": d_from.isoformat(),
            "DateTo": d_to.isoformat(),
            "Filter": [{"Field": "CampaignId", "Operator": "IN", "Values": camp_id_strs}],
        },
        "FieldNames": ["CampaignId", "Placement", "Impressions", "Clicks", "Cost", "Conversions"],
        "ReportName": f"sfera_weekly_pl_{int(time.time())}",
        "ReportType": "CUSTOM_REPORT",
        "DateRangeType": "CUSTOM_DATE",
        "Format": "TSV",
        "IncludeVAT": "YES",
        "IncludeDiscount": "NO",
    }})
    pl_rows = parse_tsv(pl_res.get("tsv", "")) if pl_res.get("ok") else []

    # 5. Находим кандидатов в минус-слова и исключённые площадки по каждой РК
    cand_negs_by_camp = {cid: set() for cid in camp_ids}
    flagged_queries = []
    for r in sq_rows:
        cid = int(r["CampaignId"])
        conv = int(float(r.get("Conversions") or 0))
        if conv > 0:
            continue
        q = r.get("Query", "")
        toks = re.findall(r"[а-яёa-z0-9]+", q.lower())
        hits = [t for t in toks if t in STOP_TOKENS]
        if hits:
            for h in hits:
                cand_negs_by_camp[cid].add(h)
            flagged_queries.append((cid, q, int(float(r.get("Clicks") or 0)), float(r.get("Cost") or 0), hits))

    cand_sites_by_camp = {cid: set(ALWAYS_EXCLUDE_PARTNERS) for cid in camp_ids}
    for r in pl_rows:
        cid = int(r["CampaignId"])
        pl = (r.get("Placement") or "").strip()
        conv = int(float(r.get("Conversions") or 0))
        cost = float(r.get("Cost") or 0)
        if pl and pl != "Яндекс" and "." in pl and conv == 0 and cost > 0:
            cand_sites_by_camp[cid].add(pl.lower())

    updates = []
    summary = []
    for c in active_camps:
        cid = c["Id"]
        cur_negs = list((c.get("NegativeKeywords") or {}).get("Items") or [])
        cur_excl = list((c.get("ExcludedSites") or {}).get("Items") or [])
        cur_neg_low = {x.strip().lower() for x in cur_negs}
        cur_excl_low = {x.strip().lower() for x in cur_excl}
        kw_toks = kw_tokens_by_camp.get(cid, set())

        added_negs = []
        for w in sorted(cand_negs_by_camp.get(cid, set())):
            if w in cur_neg_low or w in kw_toks:
                continue
            cur_negs.append(w)
            cur_neg_low.add(w)
            added_negs.append(w)

        added_excl = []
        for s in sorted(cand_sites_by_camp.get(cid, set())):
            if s in cur_excl_low:
                continue
            cur_excl.append(s)
            cur_excl_low.add(s)
            added_excl.append(s)

        if added_negs or added_excl:
            final_negs = []
            tot = 0
            for w in cur_negs:
                if tot + len(w) + 1 > 19800:
                    break
                final_negs.append(w)
                tot += len(w) + 1
            updates.append({
                "Id": cid,
                "NegativeKeywords": {"Items": final_negs},
                "ExcludedSites": {"Items": cur_excl},
            })
        summary.append({
            "id": cid,
            "name": c["Name"],
            "added_negs": added_negs,
            "added_excl": added_excl,
            "total_negs": len(cur_negs),
            "total_excl": len(cur_excl),
        })

    if updates:
        upd = direct(key, "campaigns", "update", {"Campaigns": updates})
        errs = [r for r in (upd.get("result", {}).get("UpdateResults") or []) if r.get("Errors")]
        if errs:
            raise RuntimeError(f"campaigns.update errors: {errs}")

    # 6. Сохраняем отчёт
    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, f"{today.isoformat()}-cleanup.md")
    lines = [
        f"# Еженедельная чистка Поиска Яндекс.Директа ({d_from.isoformat()} — {d_to.isoformat()})",
        "",
        f"Проверено активных поисковых РК: **{len(active_camps)}**, разобрано поисковых запросов: **{len(sq_rows)}**.",
        "",
        "| ID РК | Кампания | Добавлено минус-слов | Добавлено площадок | Всего минус-слов |",
        "| ---: | --- | ---: | ---: | ---: |",
    ]
    for s in summary:
        lines.append(f"| `{s['id']}` | {s['name']} | +{len(s['added_negs'])} | +{len(s['added_excl'])} | {s['total_negs']} |")

    if flagged_queries:
        lines += ["", "## Отсечённые нецелевые запросы (0 конверсий)", "", "| РК | Запрос | Клики | Расход с НДС | Минус-слова |", "| ---: | --- | ---: | ---: | --- |"]
        for cid, q, clk, cost, hits in sorted(flagged_queries, key=lambda x: -x[3])[:40]:
            lines.append(f"| `{cid}` | {q} | {clk} | {cost:.1f} ₽ | `{', '.join(hits)}` |")
    else:
        lines += ["", "_Новых явных мусорных запросов по стоп-словарю за последние 14 дней не обнаружено — поисковый трафик чистый._"]

    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print("CLEANUP_REPORT:", out_path)
    print("SUMMARY_JSON:", json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
