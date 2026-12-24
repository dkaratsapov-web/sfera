#!/usr/bin/env python3
"""
Безопасная чистка поискового трафика 4 активных РК Яндекс.Директа:
712821190, 712821579, 713339911, 714293774
- Добавляет очищенные минус-слова из 60-дневной выгрузки реальных поисковых запросов (0 конверсий)
- Строго проверяет отсутствие конфликта с активными ключевыми словами каждой РК
- Исключает 5 неконверсионных поисковых площадок-партнёров (ExcludedSites)
"""
import json
import re
import sys
import time
import urllib.request

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
SQ_DATA_PATH = "/home/agywork/.gemini/antigravity/brain/d14d79b5-7ee8-4688-b7c6-e2f04fb13e7a/scratch/direct_4camps_sq.json"
CAMP_IDS = [712821190, 712821579, 713339911, 714293774]

NEW_NEGATIVES = [
    # Конкуренты и чужие бренды из реальных кликов (0 конв.)
    "метрополис", "safebox", "мосгостройпроект", "уралгражданпроект",
    "промстройпроект", "альта", "вкусвилл", "севен", "элевен", "перекресток", "алиса",
    # Типовые / готовые / программы / чертежи / 3D / DWG
    "типовой", "типового", "dwg", "pdf", "архикад", "archicad", "revit", "autocad",
    "автокад", "приложение", "нарисовать", "3д", "черновой", "топология", "витрины",
    # Учёба / книги / рефераты / теория
    "важность", "соблюдения", "инсоляции", "виллевальд", "беньямовский", "1982",
    "мусоросжигательных", "курсовая", "диплом", "реферат", "учебник",
    # Непрофильное оборудование, дизайн, жильё, мелкий быт, ведомства
    "внутри", "оснащению", "оборудование", "моечного", "общепите", "банный", "баня",
    "бани", "общежития", "гбу", "стоматологической", "кресла", "хозблока", "хозблок",
    "болкона", "балкона", "балкон", "ограждения", "коллектора", "сво", "участнику",
    "министерство", "жилищной", "политики", "электроприводы", "частотно", "контейнеров",
    "аквапарков", "аквапарк", "приюта", "собак", "мкд", "зонирование", "одежды",
    "деревянный", "недорого", "бесплатно", "скачать", "вакансия", "работа",
    # Чужие регионы (вне Москвы / МО / Твери) из реальных кликов
    "симферополь", "алексин", "иркутск", "тюмень", "переславле", "залесском",
    "дороши", "спб", "петербург", "казань", "краснодар", "новосибирск", "екатеринбург",
    "самара", "уфа", "пермь", "воронеж", "ростов", "сочи", "красноярск", "омск",
]

EXCLUDED_SITES = [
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
    raise RuntimeError("No bridge key")


def direct(key: str, service: str, method: str, params: dict) -> dict:
    payload = {"key": key, "action": "direct", "service": service, "method": method, "params": params}
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = None
    for attempt in range(1, 11):
        req = urllib.request.Request(BRIDGE_URL, data=data, headers={"Content-Type": "application/json; charset=utf-8"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                j = json.loads(r.read().decode("utf-8"))
            if not j.get("ok"):
                raise RuntimeError(f"Direct {service}.{method} error: {json.dumps(j, ensure_ascii=False)[:600]}")
            return j["data"]
        except RuntimeError:
            raise
        except Exception as e:
            last_err = e
            time.sleep(1.5)
    raise RuntimeError(f"Failed after 10 retries: {last_err}")


def main() -> int:
    key = load_key()
    snap = json.load(open(SQ_DATA_PATH, encoding="utf-8"))

    # Собираем активные токены ключей по каждой РК для защиты от конфликтов
    kw_tokens_by_camp = {cid: set() for cid in CAMP_IDS}
    for kw in snap.get("keywords") or []:
        cid = kw.get("CampaignId")
        if cid in kw_tokens_by_camp:
            for tok in re.findall(r"[а-яёa-z0-9]+", str(kw.get("Keyword") or "").lower()):
                kw_tokens_by_camp[cid].add(tok)

    updates = []
    report_rows = []
    for c in snap.get("campaigns") or []:
        cid = c["Id"]
        cname = c["Name"]
        cur_negs = list((c.get("NegativeKeywords") or {}).get("Items") or [])
        cur_excl = list((c.get("ExcludedSites") or {}).get("Items") or [])
        cur_neg_low = {x.strip().lower() for x in cur_negs}
        kw_toks = kw_tokens_by_camp.get(cid, set())

        added_negs = []
        skipped_conflicts = []
        for w in NEW_NEGATIVES:
            wl = w.strip().lower()
            if not wl or wl in cur_neg_low:
                continue
            if wl in kw_toks or any(len(wl) >= 5 and kt.startswith(wl[:5]) for kt in kw_toks):
                skipped_conflicts.append(wl)
                continue
            cur_negs.append(wl)
            cur_neg_low.add(wl)
            added_negs.append(wl)

        # Проверка лимита 20 000 знаков
        final_negs = []
        total_ch = 0
        for w in cur_negs:
            if total_ch + len(w) + 1 > 19800:
                break
            final_negs.append(w)
            total_ch += len(w) + 1

        cur_excl_low = {x.strip().lower() for x in cur_excl}
        added_excl = []
        for s in EXCLUDED_SITES:
            if s.lower() not in cur_excl_low:
                cur_excl.append(s)
                added_excl.append(s)

        updates.append({
            "Id": cid,
            "NegativeKeywords": {"Items": final_negs},
            "ExcludedSites": {"Items": cur_excl},
        })
        report_rows.append({
            "id": cid,
            "name": cname,
            "before_negs": len((c.get("NegativeKeywords") or {}).get("Items") or []),
            "after_negs": len(final_negs),
            "added_negs": added_negs,
            "skipped_conflicts": skipped_conflicts,
            "added_excl": added_excl,
        })
        print(f"РК {cid} ({cname}): +{len(added_negs)} минус-слов (стало {len(final_negs)}), +{len(added_excl)} площадок, пропущено конфликтов: {skipped_conflicts}")

    res = direct(key, "campaigns", "update", {"Campaigns": updates})
    upd_results = res.get("result", {}).get("UpdateResults") or []
    errs = [r for r in upd_results if r.get("Errors")]
    print("campaigns.update results:", len(upd_results), "errors:", errs)
    if errs:
        return 1

    # Верификация чтением обратно
    ver = direct(key, "campaigns", "get", {
        "SelectionCriteria": {"Ids": CAMP_IDS},
        "FieldNames": ["Id", "Name", "NegativeKeywords", "ExcludedSites"],
    })
    print("\n=== ВЕРИФИКАЦИЯ В КАБИНЕТЕ ===")
    for c in ver.get("result", {}).get("Campaigns") or []:
        negs = (c.get("NegativeKeywords") or {}).get("Items") or []
        excl = (c.get("ExcludedSites") or {}).get("Items") or []
        print(f"  {c['Id']} | {c['Name'][:38]:38s} | negs={len(negs):4d} | excl={len(excl)} ({', '.join(excl)})")

    print("\nSUMMARY_JSON:", json.dumps(report_rows, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
