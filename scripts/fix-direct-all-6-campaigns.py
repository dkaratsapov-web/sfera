#!/usr/bin/env python3
"""
Комплексная доработка и верификация всех 6 поисковых РК «Сферы» в Яндекс.Директе:
  717313394 — [ПОИСК] Проектирование по типам · Москва и МО (Черновик)
  717313399 — [ПОИСК] Получение РНС под ключ · Москва и МО (Черновик)
  717313406 — [ПОИСК] Согласования, ГПЗУ, ВРИ и Калькулятор · МО (Черновик)
  717313409 — [ПОИСК] Проектирование и РНС · Тверь и область (Черновик)
  717533514 — [ПОИСК] Калькулятор · Москва и МО (Активна)
  717841446 — [ПОИСК] Приглашение в канал MAX — Проектирование и РНС МО (Черновик)

Что делает:
1. Добавляет в 717533514 новую группу «Калькулятор и стоимость РНС (разрешения на строительство)»
   с 14 горячими ключами по стоимости/калькулятору РНС + 1 комбинаторным объявлением (7t/3x, 8/8 БС).
2. Оставляет строго по 1 комбинаторному объявлению в каждой группе всех 6 РК (удаляет/архивирует лишние 2-е).
3. Устраняет все дубли заголовков внутри каждой РК (717313394, 717313399, 717313409) с привязкой к запросам группы.
4. Делает полную кросс-минусацию между всеми ключами внутри каждой из 6 РК.
5. Минимизирует автотаргетинг во всех группах всех 6 РК: только EXACT=YES, WITHOUT_BRANDS=YES, ставка 30 руб.
6. Верифицирует итоговое состояние чтением обратно из API.
"""
import json
import re
import time
import urllib.request
from collections import defaultdict

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
OUR_CAMPS = [717313394, 717313399, 717313406, 717313409, 717533514, 717841446]
CALC_CID = 717533514
CALC_LANDING = "https://проектирование-под-ключ.рф/kalkulyator-proektirovaniya/?utm_source=yandex&utm_medium=cpc&utm_campaign={campaign_id}&utm_content={ad_id}&utm_term={keyword}"
CALC_SITELINK_SET_ID = 1532354931

STOP_PREPS = {"в", "на", "по", "с", "к", "о", "у", "и", "от", "до", "из", "за", "для", "под", "при", "без", "или", "не", "как", "что"}

# Замены дублирующихся заголовков -> 100% уникальные и релевантные группе (<= 56 зн.)
TITLE_REPLACEMENTS = {
    # 717313394 (Проектирование по типам МО)
    1929351654280211056: {  # Склад и логистический комплекс
        "Аудит участка по кадастру бесплатно": "Аудит участка под склад — бесплатно",
    },
    1929351654280211058: {  # Ангар и быстровозводимые здания
        "Аудит участка по кадастру бесплатно": "Проверка участка под ангар за 0 ₽",
    },
    1929351654280211060: {  # Производство, цех и завод
        "Стадии П и Р, экспертиза и получение РНС": "Проект цеха: стадии П, Р, экспертиза и РНС",
    },
    1929351654280211062: {  # Магазин и торговый центр
        "Стадии П и Р, изыскания и получение РНС": "Проект магазина: ПД, РД, изыскания и РНС",
        "Аудит участка по кадастру бесплатно": "Проверка земли под магазин — бесплатно",
    },
    1929351654280211064: {  # Автосервис и СТО
        "Стадии П и Р, изыскания и получение РНС": "Проект СТО: изыскания, ПД, РД и РНС",
    },
    1929351654280211066: {  # Отель, гостиница и хостел
        "Стадии П и Р, экспертиза и получение РНС": "Проект гостиницы: ПД, РД, экспертиза, РНС",
        "Аудит участка по кадастру бесплатно": "Аудит участка под гостиницу за 0 ₽",
    },
    1929351654280211068: {  # АБК, офис, медцентр, спорт
        "Стадии П и Р, экспертиза и получение РНС": "Проект АБК и ФОК: ПД, РД, экспертиза, РНС",
        "Аудит участка по кадастру бесплатно": "Аудит участка под АБК и офис — бесплатно",
        "Посадка здания на участок в подарок": "Посадка АБК и медцентра в подарок",
    },
    1929353173625286941: {  # Кафе, ресторан и общепит
        "Стадии П и Р, изыскания и получение РНС": "Проект ресторана: изыскания, ПД и РНС",
        "Аудит участка по кадастру бесплатно": "Проверка участка под кафе за 0 рублей",
    },
    1929353182215493233: {  # Сетевой ритейл и Light Industrial
        "Аудит участка по кадастру бесплатно": "Аудит участка под ритейл — бесплатно",
        "Посадка здания на участок в подарок": "Посадка объекта Light Industrial — 0 ₽",
    },
    # 717313399 (Получение РНС под ключ МО)
    1929351667166082155: {  # РНС склад, ангар, производство
        "Аудит участка по кадастру бесплатно": "Аудит участка под склад до РНС — 0 ₽",
    },
    1929351667166082157: {  # РНС магазин, автосервис, гостиница
        "Аудит участка по кадастру бесплатно": "Проверка земли под магазин до РНС — 0 ₽",
    },
    1929351667166082159: {  # РНС по городам Московской области
        "Сопровождение в Минжилполитики и ЦСС МО": "Подача на РНС в ЦСС и ГСН по округам МО",
        "Аудит участка по кадастру бесплатно": "Бесплатный разбор ГПЗУ по округам МО",
    },
    # 717313409 (Проектирование и РНС Тверь)
    1929351694008328337: {  # Склады, цеха, магазины и СТО (Тверь)
        "Посадка здания на участок в подарок": "Посадка склада и цеха в Твери — в подарок",
    },
}

NEW_CALC_RNS_GROUP_NAME = "Калькулятор и стоимость РНС (разрешения на строительство)"
NEW_CALC_RNS_KEYWORDS = [
    "калькулятор разрешения на строительство",
    "калькулятор стоимости рнс",
    "калькулятор получения рнс",
    "рассчитать стоимость разрешения на строительство",
    "разрешение на строительство коммерческого здания цена",
    "разрешение на строительство нежилого здания стоимость",
    "сколько стоит получить разрешение на строительство",
    "разрешение на строительство склада стоимость",
    "разрешение на строительство магазина цена",
    "разрешение на строительство в московской области цена",
    "стоимость оформления рнс под ключ",
    "получение разрешения на строительство цена мо",
    "стоимость продления разрешения на строительство",
    "сколько стоит ввод в эксплуатацию нежилого здания",
]
NEW_CALC_RNS_AD = {
    "titles": [
        "Калькулятор стоимости РНС — расчёт онлайн",
        "Сколько стоит получить РНС в Москве и МО?",
        "Цена разрешения на строительство здания",
        "Расчёт бюджета на РНС и ввод за 1 минуту",
        "Стоимость оформления РНС склада и магазина",
        "Онлайн-смета на РНС и согласования в МО",
        "Разбор рисков отказа в РНС — бесплатно",
    ],
    "texts": [
        "Рассчитайте цену получения РНС коммерческого здания онлайн. ГПЗУ, ПД, СРО.",
        "Онлайн-калькулятор стоимости РНС и ввода в Москве и МО. Фиксированная цена.",
        "Узнайте бюджет на РНС склада, магазина или цеха за 1 минуту. Аудит — 0 ₽.",
    ],
}


def load_key() -> str:
    for ln in open(SECRETS_PATH, encoding="utf-8"):
        ln = ln.strip()
        if ln and not ln.startswith("#") and "=" in ln:
            k, v = ln.split("=", 1)
            if k.strip() == "SFERA_ADS_BRIDGE_KEY":
                return v.strip().strip('"').strip("'")
    raise RuntimeError("SFERA_ADS_BRIDGE_KEY not found")


def direct(key: str, service: str, method: str, params: dict, v501: bool = False) -> dict:
    payload = {"key": key, "action": "direct", "service": service, "method": method, "params": params}
    if v501:
        payload["v501"] = True
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = None
    for attempt in range(1, 8):
        req = urllib.request.Request(BRIDGE_URL, data=data, headers={"Content-Type": "application/json; charset=utf-8"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                j = json.loads(r.read().decode("utf-8"))
            if not j.get("ok"):
                raise RuntimeError(f"{service}.{method}: {json.dumps(j, ensure_ascii=False)[:600]}")
            return j["data"]
        except RuntimeError:
            raise
        except Exception as e:
            last_err = e
            time.sleep(1.5)
    raise RuntimeError(f"{service}.{method} failed: {last_err}")


def stem_ru(word: str) -> str:
    w = re.sub(r"[^a-zа-яё0-9]", "", word.lower().replace("ё", "е"))
    if len(w) <= 3:
        return w
    # Мягкий стемминг окончаний русских существительных/прилагательных для кросс-минусации
    for suf in (
        "ования", "ование", "ованию", "овании", "ения", "ение", "ению", "ении",
        "ого", "его", "ому", "ему", "ыми", "ими", "ами", "ями", "ых", "их",
        "ой", "ей", "ий", "ый", "ая", "яя", "ое", "ее", "ые", "ие",
        "ов", "ев", "ом", "ем", "ам", "ям", "ах", "ях",
        "а", "я", "у", "ю", "ы", "и", "е", "о", "ь"
    ):
        if len(w) - len(suf) >= 4 and w.endswith(suf):
            return w[:-len(suf)]
    return w


def base_phrase(kw: str) -> str:
    # Отбрасываем существующие минус-слова (токены, начинающиеся с -)
    parts = [p for p in kw.strip().split() if not p.startswith("-")]
    return " ".join(parts)


def phrase_tokens(phrase: str) -> list[tuple[str, str]]:
    """Возвращает [(clean_word, stem), ...] без стоп-предлогов."""
    out = []
    for raw in phrase.split():
        clean = re.sub(r"^[+!\[\"\(]+|[\]\"\)]+$", "", raw).lower().replace("ё", "е")
        if not clean or clean in STOP_PREPS or len(clean) < 2:
            continue
        out.append((clean, stem_ru(clean)))
    return out


def compute_cross_minuses(kw_items: list[dict]) -> list[dict]:
    """
    Классическая кросс-минусация внутри кампании:
    если базовые корни фразы A являются строгим подмножеством базовых корней фразы B,
    добавляем в фразу A минус-слова из B \ A.
    """
    parsed = []
    for item in kw_items:
        bp = base_phrase(item["Keyword"])
        toks = phrase_tokens(bp)
        stems = {st for _, st in toks}
        parsed.append((item, bp, toks, stems))

    updates = []
    for i, (item_a, bp_a, toks_a, stems_a) in enumerate(parsed):
        if not stems_a:
            continue
        minus_map = {}  # stem -> word
        for j, (item_b, bp_b, toks_b, stems_b) in enumerate(parsed):
            if i == j or not stems_b:
                continue
            if stems_a < stems_b:  # строгое подмножество
                for w_b, st_b in toks_b:
                    if st_b not in stems_a and st_b not in minus_map:
                        minus_map[st_b] = w_b
        if minus_map:
            minuses = " ".join(f"-{w}" for w in sorted(minus_map.values()))
            new_kw = f"{bp_a} {minuses}"
        else:
            new_kw = bp_a
        if new_kw != item_a["Keyword"].strip() and len(new_kw) <= 4096:
            updates.append({"Id": item_a["Id"], "Keyword": new_kw})
    return updates


def ensure_calc_rns_group(key: str):
    ags = direct(key, "adgroups", "get", {
        "SelectionCriteria": {"CampaignIds": [CALC_CID]},
        "FieldNames": ["Id", "Name"]
    }).get("result", {}).get("AdGroups", [])
    existing = [a for a in ags if a["Name"] == NEW_CALC_RNS_GROUP_NAME]
    if existing:
        ag_id = existing[0]["Id"]
        print(f"[717533514] Группа '{NEW_CALC_RNS_GROUP_NAME}' уже существует: ID={ag_id}")
        cur_ads_r = direct(key, "ads", "get", {
            "SelectionCriteria": {"AdGroupIds": [ag_id]},
            "FieldNames": ["Id", "State"]
        }).get("result")
        cur_ads = cur_ads_r.get("Ads", []) if isinstance(cur_ads_r, dict) else []
        if any(a.get("State") != "ARCHIVED" for a in cur_ads):
            # Убедимся, что объявление уже обновлено до 7t/3x и отправлено на модерацию
            ad_id = cur_ads[0]["Id"]
            upd = direct(key, "ads", "update", {
                "Ads": [{
                    "Id": ad_id,
                    "ResponsiveAd": {
                        "Titles": NEW_CALC_RNS_AD["titles"],
                        "Texts": NEW_CALC_RNS_AD["texts"],
                    }
                }]
            }, v501=True)
            print(f"[717533514] Обновлено объявление {ad_id} до 7t/3x: {upd['result']['UpdateResults'][0]}")
            kw_ids = [
                k["Id"] for k in direct(key, "keywords", "get", {
                    "SelectionCriteria": {"AdGroupIds": [ag_id]},
                    "FieldNames": ["Id", "Keyword"]
                }).get("result", {}).get("Keywords", [])
                if k["Keyword"] != "---autotargeting"
            ]
            if kw_ids:
                direct(key, "keywordbids", "set", {
                    "KeywordBids": [{"KeywordId": kid, "SearchBid": 320_000_000} for kid in kw_ids]
                })
                print(f"[717533514] Установлена ставка 320 руб. на {len(kw_ids)} ключей РНС")
            return ag_id
        kw_ids = [
            k["Id"] for k in direct(key, "keywords", "get", {
                "SelectionCriteria": {"AdGroupIds": [ag_id]},
                "FieldNames": ["Id", "Keyword"]
            }).get("result", {}).get("Keywords", [])
            if k["Keyword"] != "---autotargeting"
        ]
    else:
        ag_res = direct(key, "adgroups", "add", {
            "AdGroups": [{
                "Name": NEW_CALC_RNS_GROUP_NAME,
                "CampaignId": CALC_CID,
                "RegionIds": [1],  # Москва и МО
            }]
        })
        ag_id = ag_res["result"]["AddResults"][0]["Id"]
        print(f"[717533514] Создана новая группа '{NEW_CALC_RNS_GROUP_NAME}' -> ID={ag_id}")

        kw_res = direct(key, "keywords", "add", {
            "Keywords": [{"Keyword": kw, "AdGroupId": ag_id} for kw in NEW_CALC_RNS_KEYWORDS]
        })
        kw_ids = [r["Id"] for r in kw_res["result"]["AddResults"] if "Id" in r]
        print(f"[717533514] Добавлено ключей РНС в группу {ag_id}: {len(kw_ids)}/{len(NEW_CALC_RNS_KEYWORDS)}")

    # Берём AdExtensionIds (уточнения) с существующего объявления 717533514
    sample_ads = direct(key, "ads", "get", {
        "SelectionCriteria": {"CampaignIds": [CALC_CID]},
        "FieldNames": ["Id"],
        "TextAdFieldNames": ["AdExtensions"]
    }).get("result", {}).get("Ads", [])
    ext_ids = []
    for sa in sample_ads:
        for e in (sa.get("TextAd", {}).get("AdExtensions") or []):
            if e.get("Type") == "CALLOUT":
                ext_ids.append(e["AdExtensionId"])
        if ext_ids:
            break

    # Создаём 1 объявление через v5 (Title2 <= 30, Text <= 81) -> затем обновляем до ResponsiveAd 7t/3x через v501
    ad_payload = {
        "AdGroupId": ag_id,
        "TextAd": {
            "Title": NEW_CALC_RNS_AD["titles"][0],
            "Title2": "Расчёт за 1 минуту · СРО",
            "Text": NEW_CALC_RNS_AD["texts"][0],
            "Href": CALC_LANDING,
            "DisplayUrlPath": "Kalkulyator-RNS",
            "SitelinkSetId": CALC_SITELINK_SET_ID,
            "Mobile": "NO",
        }
    }
    if ext_ids:
        ad_payload["TextAd"]["AdExtensionIds"] = ext_ids
    ad_add = direct(key, "ads", "add", {"Ads": [ad_payload]})
    add_r = ad_add["result"]["AddResults"][0]
    if "Id" not in add_r:
        raise RuntimeError(f"ads.add failed: {add_r}")
    ad_id = add_r["Id"]
    print(f"[717533514] Создано объявление ID={ad_id}, обновляем до комбинаторного 7t/3x (v501)...")

    upd = direct(key, "ads", "update", {
        "Ads": [{
            "Id": ad_id,
            "ResponsiveAd": {
                "Titles": NEW_CALC_RNS_AD["titles"],
                "Texts": NEW_CALC_RNS_AD["texts"],
            }
        }]
    }, v501=True)
    print(f"[717533514] ResponsiveAd update: {upd['result']['UpdateResults'][0]}")

    # Отправляем на модерацию, т.к. 717533514 активна
    try:
        mod = direct(key, "ads", "moderate", {"SelectionCriteria": {"Ids": [ad_id]}})
        print(f"[717533514] Отправлено на модерацию: {mod['result']['ModerateResults'][0]}")
    except Exception as e:
        print(f"[717533514] moderate note: {e}")

    # Устанавливаем рабочую ставку 320 руб. на ключи новой группы
    if kw_ids:
        direct(key, "keywordbids", "set", {
            "KeywordBids": [{"KeywordId": kid, "SearchBid": 320_000_000} for kid in kw_ids]
        })
        print(f"[717533514] Установлена ставка 320 руб. на {len(kw_ids)} ключей РНС")
    return ag_id


def main():
    key = load_key()

    # ШАГ 1: Новая группа РНС в калькулятор 717533514
    ensure_calc_rns_group(key)

    # ШАГ 2-5: Проходим по всем 6 кампаниям
    for cid in OUR_CAMPS:
        print(f"\n================ CAMPAIGN {cid} ================")
        ags = direct(key, "adgroups", "get", {
            "SelectionCriteria": {"CampaignIds": [cid]},
            "FieldNames": ["Id", "Name"]
        }).get("result", {}).get("AdGroups", [])
        ag_names = {a["Id"]: a["Name"] for a in ags}

        # --- 2. Оставляем по 1 комбинаторному объявлению в группе ---
        ads = direct(key, "ads", "get", {
            "SelectionCriteria": {"CampaignIds": [cid]},
            "FieldNames": ["Id", "AdGroupId", "State", "Status", "Type"],
            "ResponsiveAdFieldNames": ["Titles", "Texts"]
        }, v501=True).get("result", {}).get("Ads", [])
        ads = [a for a in ads if a.get("State") != "ARCHIVED"]

        by_ag = defaultdict(list)
        for a in ads:
            by_ag[a["AdGroupId"]].append(a)

        to_suspend = []
        draft_extras = []
        kept_ads = []
        for aid, aads in by_ag.items():
            aads_sorted = sorted(aads, key=lambda x: x["Id"])
            kept_ads.append(aads_sorted[0])
            for extra in aads_sorted[1:]:
                if extra["Status"] == "DRAFT":
                    draft_extras.append(extra["Id"])
                elif extra["State"] == "ON":
                    to_suspend.append(extra["Id"])

        if to_suspend:
            res = direct(key, "ads", "suspend", {"SelectionCriteria": {"Ids": to_suspend}})
            ok = sum(1 for r in res["result"]["SuspendResults"] if not r.get("Errors"))
            print(f"  [1 ad/group] Остановлено лишних 2-х объявлений (suspend): {ok}/{len(to_suspend)}")
        if draft_extras:
            print(f"  [1 ad/group] Лишние 2-е черновики (delete закрыт предохранителем моста): {len(draft_extras)} шт. (IDs: {draft_extras[:3]}...)")

        # --- 3. Уникальность заголовков внутри РК ---
        upd_ads = []
        for ad in kept_ads:
            ad_id = ad["Id"]
            if ad_id in TITLE_REPLACEMENTS:
                ra = ad.get("ResponsiveAd", {})
                old_titles = [t["Title"] for t in ra.get("Titles", [])]
                old_texts = [x["Text"] for x in ra.get("Texts", [])]
                rep = TITLE_REPLACEMENTS[ad_id]
                new_titles = [rep.get(t, t) for t in old_titles]
                if new_titles != old_titles:
                    for nt in new_titles:
                        assert len(nt) <= 56, f"Title too long ({len(nt)}): {nt}"
                    upd_ads.append({
                        "Id": ad_id,
                        "ResponsiveAd": {
                            "Titles": new_titles,
                            "Texts": old_texts,
                        }
                    })
        if upd_ads:
            res = direct(key, "ads", "update", {"Ads": upd_ads}, v501=True)
            ok = sum(1 for r in res["result"]["UpdateResults"] if not r.get("Errors"))
            print(f"  [Unique titles] Обновлено объявлений без дублей: {ok}/{len(upd_ads)}")

        # --- 4. Кросс-минусация + 5. Минимизация автотаргетинга ---
        kws = direct(key, "keywords", "get", {
            "SelectionCriteria": {"CampaignIds": [cid]},
            "FieldNames": ["Id", "AdGroupId", "Keyword", "State", "AutotargetingCategories", "AutotargetingBrandOptions"]
        }, v501=True).get("result", {}).get("Keywords", [])
        kws = [k for k in kws if k.get("State") != "ARCHIVED"]

        reg_kws = [k for k in kws if k["Keyword"] != "---autotargeting"]
        at_kws = [k for k in kws if k["Keyword"] == "---autotargeting"]

        # Кросс-минусация
        kw_updates = compute_cross_minuses(reg_kws)
        if kw_updates:
            for i in range(0, len(kw_updates), 200):
                batch = kw_updates[i:i+200]
                res = direct(key, "keywords", "update", {"Keywords": batch})
                ok = sum(1 for r in res["result"]["UpdateResults"] if not r.get("Errors"))
                errs = [r for r in res["result"]["UpdateResults"] if r.get("Errors")]
                print(f"  [Cross-minus] Обновлено ключей с кросс-минусами: {ok}/{len(batch)}" + (f" (errs={errs[:2]})" if errs else ""))
        else:
            print("  [Cross-minus] Все ключи уже кросс-минусованы")

        # Минимизация автотаргетинга: только EXACT=YES, WITHOUT_BRANDS=YES + ставка 30 руб.
        at_updates = []
        at_ids = []
        for k in at_kws:
            at_ids.append(k["Id"])
            cats = (k.get("AutotargetingCategories") or {}).get("Items", [])
            on_cats = sorted(x["Category"] for x in cats if x["Value"] == "YES")
            bopts = (k.get("AutotargetingBrandOptions") or {}).get("Items", [])
            on_brand = sorted(x["Option"] for x in bopts if x["Value"] == "YES")
            if on_cats != ["EXACT"] or on_brand != ["WITHOUT_BRANDS"]:
                at_updates.append({
                    "Id": k["Id"],
                    "AutotargetingCategories": [
                        {"Category": "EXACT", "Value": "YES"},
                        {"Category": "ALTERNATIVE", "Value": "NO"},
                        {"Category": "COMPETITOR", "Value": "NO"},
                        {"Category": "BROADER", "Value": "NO"},
                        {"Category": "ACCESSORY", "Value": "NO"},
                    ],
                    "AutotargetingBrandOptions": [
                        {"Option": "WITHOUT_BRANDS", "Value": "YES"},
                        {"Option": "WITH_ADVERTISER_BRAND", "Value": "NO"},
                    ],
                })
        if at_updates:
            res = direct(key, "keywords", "update", {"Keywords": at_updates}, v501=True)
            ok = sum(1 for r in res["result"]["UpdateResults"] if not r.get("Errors"))
            print(f"  [Autotargeting] Минимизировано до EXACT + WITHOUT_BRANDS: {ok}/{len(at_updates)} групп")
        else:
            print(f"  [Autotargeting] Уже на минимуме (EXACT + WITHOUT_BRANDS) во всех {len(at_kws)} группах")

        if at_ids:
            try:
                direct(key, "keywordbids", "set", {
                    "KeywordBids": [{"KeywordId": kid, "SearchBid": 30_000_000} for kid in at_ids]
                })
                print(f"  [Autotargeting] Ставка снижена до минимума (30 руб.) на {len(at_ids)} группах")
            except Exception as e:
                print(f"  [Autotargeting] Bid note (auto strategy): {str(e)[:120]}")

    # ШАГ 6: Полная финальная верификация чтением обратно из API
    print("\n================ FINAL VERIFICATION ================")
    for cid in OUR_CAMPS:
        ags = direct(key, "adgroups", "get", {"SelectionCriteria": {"CampaignIds": [cid]}, "FieldNames": ["Id", "Name"]}).get("result", {}).get("AdGroups", [])
        kws = direct(key, "keywords", "get", {"SelectionCriteria": {"CampaignIds": [cid]}, "FieldNames": ["Id", "AdGroupId", "Keyword", "State", "AutotargetingCategories", "AutotargetingBrandOptions"]}, v501=True).get("result", {}).get("Keywords", [])
        ads = direct(key, "ads", "get", {"SelectionCriteria": {"CampaignIds": [cid]}, "FieldNames": ["Id", "AdGroupId", "State", "Status"], "ResponsiveAdFieldNames": ["Titles", "Texts"]}, v501=True).get("result", {}).get("Ads", [])
        kws = [k for k in kws if k.get("State") != "ARCHIVED"]
        ads = [a for a in ads if a.get("State") != "ARCHIVED"]
        reg_kws = [k for k in kws if k["Keyword"] != "---autotargeting"]
        at_kws = [k for k in kws if k["Keyword"] == "---autotargeting"]
        cm_cnt = sum(1 for k in reg_kws if " -" in k["Keyword"])
        at_ok = sum(
            1 for k in at_kws
            if sorted(x["Category"] for x in (k.get("AutotargetingCategories") or {}).get("Items", []) if x["Value"] == "YES") == ["EXACT"]
            and sorted(x["Option"] for x in (k.get("AutotargetingBrandOptions") or {}).get("Items", []) if x["Value"] == "YES") == ["WITHOUT_BRANDS"]
        )
        by_ag_v = defaultdict(list)
        for a in ads:
            by_ag_v[a["AdGroupId"]].append(a)
        primary_ads = [sorted(v, key=lambda x: x["Id"])[0] for v in by_ag_v.values()]
        on_ads = [a for a in ads if a.get("State") == "ON"]
        all_t = [t["Title"].strip().lower() for a in primary_ads for t in a.get("ResponsiveAd", {}).get("Titles", [])]
        all_x = [x["Text"].strip().lower() for a in primary_ads for x in a.get("ResponsiveAd", {}).get("Texts", [])]
        dup_t = len(all_t) - len(set(all_t))
        dup_x = len(all_x) - len(set(all_x))
        print(f"  CID {cid}: groups={len(ags)}, on_ads={len(on_ads)}, kws={len(reg_kws)} (cross_minus={cm_cnt}), AT_min={at_ok}/{len(at_kws)}, primary_titles={len(all_t)} (dups={dup_t}), primary_texts={len(all_x)} (dups={dup_x})")


if __name__ == "__main__":
    main()
