#!/usr/bin/env python3
"""
Создание новой поисковой кампании-черновика в Яндекс.Директе
«[ПОИСК] Приглашение в канал MAX — Проектирование и РНС МО (Черновик)»
строго в статусе DRAFT / OFF (без запуска и модерации).

Стандарты аккаунта:
- Целевой URL: канал «Сферы» в MAX (https://max.ru/join/uBIqNc0W-kG2yKg1faKONsBhA2PuzlB5Xw7ONdVRdkM)
- 8/8 быстрых ссылок с описаниями на домен max.ru
- 6 комбинаторных объявлений ЕПК ResponsiveAd (v501): 7/7 заголовков (<=56 зн.) x 3/3 текстов (<=81 зн.)
- 6 PriorityGoals Метрики 110089691 (приоритет — переход в MAX 575402104)
- 10 BidModifiers (-100% до 18, планшеты, SmartTV и т.д.)
- TimeTargeting Пн-Пт 08:00-20:00 МСК
- 3 кросс-минусованных группы (36 чистых ключей) + очищенный автотаргетинг v501
- Полный список минус-слов (~550+ шт.) без конфликта с ключами
"""
import json
import re
import sys
import time
import urllib.request

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
REF_CAMPAIGN_ID = 717313406
MAX_JOIN_URL = "https://max.ru/join/uBIqNc0W-kG2yKg1faKONsBhA2PuzlB5Xw7ONdVRdkM"

SITELINKS_MAX = [
    {
        "Title": "Кейсы с номерами РНС",
        "Href": f"{MAX_JOIN_URL}#cases",
        "Description": "Реальные объекты 2025-2026 в МО",
    },
    {
        "Title": "Новые правила МО 2026",
        "Href": f"{MAX_JOIN_URL}#rules",
        "Description": "Разбор изменений ГСН и льгот",
    },
    {
        "Title": "Проверка ГПЗУ и ВРИ",
        "Href": f"{MAX_JOIN_URL}#gpzu",
        "Description": "Ограничения участка до стройки",
    },
    {
        "Title": "Порог 1 500 м2 и РНС",
        "Href": f"{MAX_JOIN_URL}#1500",
        "Description": "Как не переплатить за экспертизу",
    },
    {
        "Title": "Разбор отказов в РНС",
        "Href": f"{MAX_JOIN_URL}#otkazy",
        "Description": "Причины отказов и пути решения",
    },
    {
        "Title": "СЗЗ, АГО и аэродромы",
        "Href": f"{MAX_JOIN_URL}#szz",
        "Description": "Практика согласований в области",
    },
    {
        "Title": "Задать вопрос инженеру",
        "Href": f"{MAX_JOIN_URL}#ask",
        "Description": "Ответы практиков без продаж",
    },
    {
        "Title": "Подписаться на MAX",
        "Href": f"{MAX_JOIN_URL}#join",
        "Description": "Канал проектной компании Сфера",
    },
]

GROUPS = [
    {
        "name": "Разрешение на строительство и ввод ОКС (MAX)",
        "narrow": False,
        "keywords": [
            "разрешение на строительство коммерческого здания",
            "получение разрешения на строительство в мо",
            "разрешение на строительство нежилого здания",
            "ввод в эксплуатацию нежилого здания",
            "разрешение на ввод в эксплуатацию мо",
            "отказ в разрешении на строительство что делать",
            "документы для разрешения на строительство склада",
            "как получить разрешение на строительство магазина",
            "получение гпзу московская область",
            "изменение ври земельного участка мо",
            "главгосстройнадзор мо разрешение на строительство",
            "порядок получения рнс московская область",
        ],
        "ads": [
            {
                "titles": [
                    "Канал инженеров в MAX — всё про РНС в МО",
                    "Разрешение на строительство без отказов",
                    "Реальные кейсы РНС и ввода в канале MAX",
                    "Разборы отказов ГСН МО и новых правил",
                    "Как получить РНС и ввод быстрее — канал",
                    "Проектирование и РНС: практика в MAX",
                    "Сфера в MAX — опыт 1 500+ проектов в МО",
                ],
                "texts": [
                    "В канале MAX разбираем реальные кейсы РНС и ввода в МО, ГПЗУ, ВРИ и отказы.",
                    "Практика инженеров Сферы без воды: цифры, номера разрешений и разборы норм.",
                    "Подпишитесь на канал MAX — актуальные правила стройки в МО и ответы экспертов.",
                ],
            },
            {
                "titles": [
                    "Практика получения РНС и ввода — в MAX",
                    "Канал Сферы в MAX для собственников ОКС",
                    "Новые правила стройки в МО 2026 — в MAX",
                    "Кейсы с номерами РНС и РнВ в области",
                    "Разбираем ГПЗУ, смену ВРИ и порог 1500 м2",
                    "Чек-листы по РНС и вводу — в канале MAX",
                    "Подпишитесь на канал инженеров в MAX",
                ],
                "texts": [
                    "Показываем, как проходят РНС и ввод за 3-4 месяца: документы, сроки, цифры.",
                    "Разбираем сложные случаи в МО: плотная посадка, смежные участки, ввод ОКС.",
                    "Полезный канал для тех, кто строит коммерческую недвижимость в Москве и МО.",
                ],
            },
        ],
    },
    {
        "name": "Проектирование коммерческих зданий (MAX)",
        "narrow": True,
        "keywords": [
            "проектирование коммерческих зданий",
            "проектирование склада московская область",
            "проектирование магазина под ключ",
            "проектирование ангара москва",
            "проектирование производственного здания",
            "проектирование автосервиса и сто",
            "проект нежилого здания стадия п",
            "проектная документация по 87 постановлению",
            "посадка здания на земельный участок",
            "проектирование быстровозводимых зданий",
            "состав проектной документации для рнс",
            "ошибки при проектировании склада",
        ],
        "ads": [
            {
                "titles": [
                    "Проектирование складов и магазинов — MAX",
                    "Канал проектировщиков Сферы в MAX",
                    "Как сэкономить на проекте и экспертизе",
                    "Стадия П, РД и посадка объекта — в MAX",
                    "Разборы проектов складов, цехов и СТО",
                    "Коммерческая стройка в МО — канал в MAX",
                    "Живые кейсы проектирования от Сферы",
                ],
                "texts": [
                    "В канале MAX показываем проекты складов, магазинов и цехов с реальными цифрами.",
                    "Как пройти без лишней экспертизы, верно посадить здание и уложиться в бюджет.",
                    "Инженерный канал компании Сфера: ПД, РД, изыскания и практика в Москве и МО.",
                ],
            },
            {
                "titles": [
                    "Канал о коммерческом проектировании MAX",
                    "Склад, магазин, ангар: разборы в MAX",
                    "Ошибки в проекте до стройки — читайте MAX",
                    "Практика ПП РФ 87 и ГСН МО в канале MAX",
                    "1 500+ проектов: делимся опытом в MAX",
                    "Как снизить риски на этапе проекта — MAX",
                    "Подпишитесь на инженерный канал в MAX",
                ],
                "texts": [
                    "Короткие разборы для собственников и девелоперов: бюджет, нормы, кейсы МО.",
                    "Рассказываем, почему проекты получают замечания и как закрывать их с 1 раза.",
                    "Присоединяйтесь к каналу Сферы в MAX — свежие кейсы и разборы каждую неделю.",
                ],
            },
        ],
    },
    {
        "name": "Экспертиза ПД, СЗЗ, АГО и правила МО (MAX)",
        "narrow": True,
        "keywords": [
            "экспертиза проектной документации нежилого здания",
            "когда не нужна экспертиза проектной документации",
            "согласование аго московская область",
            "проект санитарно защитной зоны сзз",
            "согласование приаэродромной территории мо",
            "изменения правил строительства московская область",
            "порог 1500 м2 экспертиза проекта",
            "техническое обследование коммерческих зданий",
            "инженерные изыскания для строительства мо",
            "получение зос главгосстройнадзор мо",
            "узаконить самострой нежилого здания мо",
            "согласование съезда с дороги мо",
        ],
        "ads": [
            {
                "titles": [
                    "Экспертиза, СЗЗ, АГО и ЗОС — канал в MAX",
                    "Изменения правил стройки в МО 2026 — MAX",
                    "Когда экспертиза проекта не нужна — MAX",
                    "Согласования в МО простым языком — MAX",
                    "Разборы СЗЗ, аэродромов и АГО в MAX",
                    "Канал Сферы в MAX: нормы без воды",
                    "Проверяйте риски участка заранее — MAX",
                ],
                "texts": [
                    "Разбираем новые правила стройки в МО, льготы, СЗЗ, АГО, экспертизу и ЗОС.",
                    "Конкретные цифры, ссылки на законы и реальная практика Главгосстройнадзора МО.",
                    "Подпишитесь на канал MAX — все важные изменения для застройщиков в одном месте.",
                ],
            },
            {
                "titles": [
                    "Нормы и согласования стройки в МО — MAX",
                    "Порог 1 500 м2, СЗЗ и АГО: разбор в MAX",
                    "Как избежать штрафов и отказов — в MAX",
                    "Канал для девелоперов и собственников MAX",
                    "Изыскания, экспертиза, ЗОС: опыт в MAX",
                    "Сфера в MAX — честная инженерная практика",
                    "Присоединяйтесь к каналу Сферы в MAX",
                ],
                "texts": [
                    "Объясняем сложные согласования на пальцах: сроки, документы и реальные кейсы.",
                    "Разбираем, как пройти аэродромы, СЗЗ и АГО без срыва графика строительства.",
                    "Только проверенные факты и кейсы ООО Сфера (СРО с 2014 г.) в нашем канале MAX.",
                ],
            },
        ],
    },
]

EXTRA_NEGATIVES = [
    "дизайн", "интерьера", "интерьер", "ландшафтный", "мебели", "кухни", "шкафа",
    "сайта", "сайтов", "приложения", "игры", "квартиры", "квартир", "коттеджа",
    "коттедж", "ижс", "частного", "жилого", "дачного", "бани", "баня", "гаража",
    "гараж", "дома", "дом", "домов", "таунхауса", "скачать", "диплом", "курсовая",
    "реферат", "вакансия", "работа", "обучение", "курсы", "учебник", "книга",
    "revit", "autocad", "автокад", "архикад", "archicad", "dwg", "компас",
    "программа", "своими", "руками", "майнкрафт", "ракет", "газпром", "одежды",
    "бу", "аренда", "фильм", "сериал", "телеграмм", "телеграм",
]

# Жёсткая проверка лимитов и запрещённых символов ДО отправки в API
for g in GROUPS:
    for ad in g["ads"]:
        assert len(ad["titles"]) == 7
        assert len(ad["texts"]) == 3
        for t in ad["titles"]:
            assert len(t) <= 56, f"Title too long ({len(t)}): {t}"
            assert "·" not in t, f"Forbidden middle-dot in title: {t}"
        for tx in ad["texts"]:
            assert len(tx) <= 81, f"Text too long ({len(tx)}): {tx}"
            assert "·" not in tx, f"Forbidden middle-dot in text: {tx}"


def load_key() -> str:
    with open(SECRETS_PATH, "r", encoding="utf-8") as f:
        for ln in f:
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
    data_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = None
    for attempt in range(1, 11):
        req = urllib.request.Request(
            BRIDGE_URL,
            data=data_bytes,
            headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "sfera-direct-max/1.0"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=16) as resp:
                j = json.loads(resp.read().decode("utf-8"))
            if not j.get("ok"):
                raise RuntimeError(f"Direct {service}.{method} failed: {json.dumps(j, ensure_ascii=False)[:600]}")
            return j["data"]
        except RuntimeError:
            raise
        except Exception as e:
            last_err = e
            print(f"  [retry {attempt}/10] {service}.{method}: {e}", flush=True)
            time.sleep(1.5)
    raise RuntimeError(f"Direct {service}.{method} failed after 10 retries: {last_err}")


def clean_negatives(raw_negs: list[str], all_keywords: list[str]) -> list[str]:
    kw_tokens = set()
    for kw in all_keywords:
        for tok in re.findall(r"[а-яёa-z0-9]+", kw.lower()):
            kw_tokens.add(tok)
    out = []
    seen = set()
    for w in list(raw_negs) + EXTRA_NEGATIVES:
        w = str(w or "").strip().lower().replace("/", " ")
        if not w or w in seen or w.startswith("!"):
            continue
        toks = re.findall(r"[а-яёa-z0-9]+", w)
        if not toks or any(t in kw_tokens for t in toks):
            continue
        seen.add(w)
        out.append(w)
    res = []
    total_len = 0
    for w in out:
        if total_len + len(w) + 1 > 19500:
            break
        res.append(w)
        total_len += len(w) + 1
    return res


def build_cross_minuses(groups: list[dict]) -> list[list[str]]:
    markers = [
        ["ввод", "гпзу", "ври", "отказ", "главгосстройнадзор"],
        ["проектирование", "проектная", "стадия", "посадка", "склада", "ангара", "автосервиса"],
        ["экспертиза", "аго", "сзз", "приаэродромной", "обследование", "изыскания", "зос", "самострой", "съезда"],
    ]
    res = []
    for i, g in enumerate(groups):
        own_tokens = set()
        for kw in g["keywords"]:
            for t in re.findall(r"[а-яёa-z0-9]+", kw.lower()):
                own_tokens.add(t)
        cm = []
        for j, mlist in enumerate(markers):
            if j == i:
                continue
            for m in mlist:
                if m not in own_tokens and m not in cm:
                    cm.append(m)
        res.append(cm)
    return res


def main() -> int:
    key = load_key()

    # 1. Забираем эталонные минус-слова и уточнения из РК 717313406
    print("Читаю минус-слова и уточнения из эталонной РК", REF_CAMPAIGN_ID, flush=True)
    ref_c = direct(key, "campaigns", "get", {
        "SelectionCriteria": {"Ids": [REF_CAMPAIGN_ID]},
        "FieldNames": ["Id", "Name", "NegativeKeywords"],
    })
    ref_negs = ((ref_c.get("result", {}).get("Campaigns") or [{}])[0].get("NegativeKeywords") or {}).get("Items") or []

    ref_ads = direct(key, "ads", "get", {
        "SelectionCriteria": {"CampaignIds": [REF_CAMPAIGN_ID]},
        "FieldNames": ["Id"],
        "TextAdFieldNames": ["AdExtensions"],
        "Page": {"Limit": 1},
    })
    callout_ids = []
    for ad in (ref_ads.get("result", {}).get("Ads") or []):
        for ext in ((ad.get("TextAd") or {}).get("AdExtensions") or []):
            if ext.get("Type") == "CALLOUT" and ext.get("AdExtensionId"):
                callout_ids.append(ext["AdExtensionId"])

    all_kws = [kw for g in GROUPS for kw in g["keywords"]]
    neg_items = clean_negatives(ref_negs, all_kws)
    print(f"Минус-слов: {len(neg_items)}, уточнений: {len(callout_ids)}", flush=True)

    # 2. Создаём отдельный набор 8/8 быстрых ссылок для домена max.ru
    sl_res = direct(key, "sitelinks", "add", {
        "SitelinksSets": [{"Sitelinks": SITELINKS_MAX}]
    })
    sl_r = sl_res["result"]["AddResults"][0]
    if sl_r.get("Errors"):
        raise RuntimeError(f"Sitelinks add error: {sl_r}")
    sitelink_set_id = sl_r["Id"]
    print(f"Создан набор 8/8 быстрых ссылок для MAX: ID={sitelink_set_id}", flush=True)

    # 3. Создаём кампанию (DRAFT / OFF, Пн-Пт 08:00-20:00 МСК)
    work_day = ",".join(["100" if 8 <= h < 20 else "0" for h in range(24)])
    off_day = ",".join(["0"] * 24)
    schedule = [f"{d},{work_day}" for d in range(1, 6)] + [f"6,{off_day}", f"7,{off_day}"]

    camp_name = "[ПОИСК] Приглашение в канал MAX — Проектирование и РНС МО (Черновик)"
    camp_res = direct(key, "campaigns", "add", {
        "Campaigns": [{
            "Name": camp_name,
            "StartDate": "2026-12-22",
            "TimeZone": "Europe/Moscow",
            "TimeTargeting": {
                "Schedule": {"Items": schedule},
                "ConsiderWorkingWeekends": "YES",
                "HolidaysSchedule": {"SuspendOnHolidays": "YES"},
            },
            "NegativeKeywords": {"Items": neg_items},
            "TextCampaign": {
                "BiddingStrategy": {
                    "Search": {"BiddingStrategyType": "HIGHEST_POSITION"},
                    "Network": {"BiddingStrategyType": "SERVING_OFF"},
                },
                "Settings": [
                    {"Option": "ADD_METRICA_TAG", "Value": "YES"},
                    {"Option": "ADD_TO_FAVORITES", "Value": "NO"},
                    {"Option": "ENABLE_AREA_OF_INTEREST_TARGETING", "Value": "YES"},
                    {"Option": "ENABLE_SITE_MONITORING", "Value": "NO"},
                    {"Option": "CAMPAIGN_EXACT_PHRASE_MATCHING_ENABLED", "Value": "YES"},
                    {"Option": "ALTERNATIVE_TEXTS_ENABLED", "Value": "NO"},
                ],
                "CounterIds": {"Items": [110089691]},
                "PriorityGoals": {
                    "Items": [
                        {"GoalId": 575402104, "Value": 50000000000},  # MAX — главный приоритет
                        {"GoalId": 575400870, "Value": 30000000000},
                        {"GoalId": 577467070, "Value": 30000000000},
                        {"GoalId": 585262399, "Value": 30000000000},
                        {"GoalId": 577475529, "Value": 30000000000},
                        {"GoalId": 575402071, "Value": 20000000000},
                    ]
                },
            },
        }]
    })
    add_r = camp_res["result"]["AddResults"][0]
    if add_r.get("Errors"):
        raise RuntimeError(f"Campaign add error: {add_r}")
    camp_id = add_r["Id"]
    print(f"Создана РК ID={camp_id} (DRAFT / OFF)", flush=True)

    # 4. 10 обязательных корректировок ставок
    bm_res = direct(key, "bidmodifiers", "add", {
        "BidModifiers": [
            {
                "CampaignId": camp_id,
                "DemographicsAdjustments": [
                    {"Age": "AGE_0_17", "BidModifier": 0},
                    {"Age": "AGE_18_24", "BidModifier": 50},
                    {"Age": "AGE_25_34", "BidModifier": 110},
                    {"Age": "AGE_45_54", "BidModifier": 115},
                    {"Age": "AGE_55", "BidModifier": 70},
                ],
            },
            {"CampaignId": camp_id, "TabletAdjustment": {"BidModifier": 0}},
            {"CampaignId": camp_id, "SmartTvAdjustment": {"BidModifier": 0}},
            {"CampaignId": camp_id, "MobileAdjustment": {"BidModifier": 100}},
            {"CampaignId": camp_id, "SerpLayoutAdjustments": [
                {"SerpLayout": "SUGGEST", "BidModifier": 115},
                {"SerpLayout": "ALONE", "BidModifier": 110},
            ]},
        ]
    })
    print("Корректировок применено:", len(bm_res["result"]["AddResults"]), flush=True)

    # 5. Создаём 3 кросс-минусованных группы
    cross_m = build_cross_minuses(GROUPS)
    ag_payload = []
    for idx, g in enumerate(GROUPS):
        item = {"Name": g["name"], "CampaignId": camp_id, "RegionIds": [1]}
        if cross_m[idx]:
            item["NegativeKeywords"] = {"Items": cross_m[idx]}
        ag_payload.append(item)
    ag_res = direct(key, "adgroups", "add", {"AdGroups": ag_payload})
    group_ids = [r["Id"] for r in ag_res["result"]["AddResults"]]
    print("Группы:", group_ids, flush=True)

    # 6. Добавляем 36 ключей + чистим автотаргетинг v501 + ставим ставки
    kw_payload = []
    for gid, g in zip(group_ids, GROUPS):
        for kw in g["keywords"]:
            kw_payload.append({"Keyword": kw, "AdGroupId": gid})
    kw_res = direct(key, "keywords", "add", {"Keywords": kw_payload})
    kw_ids = [r["Id"] for r in kw_res["result"]["AddResults"] if "Id" in r]
    print(f"Ключей добавлено: {len(kw_ids)}/{len(kw_payload)}", flush=True)

    auto_kws = direct(key, "keywords", "get", {
        "SelectionCriteria": {"CampaignIds": [camp_id]},
        "FieldNames": ["Id", "AdGroupId", "Keyword", "AutotargetingCategories"],
    }, v501=True)
    auto_updates = []
    auto_ids = []
    narrow_map = {gid: g["narrow"] for gid, g in zip(group_ids, GROUPS)}
    for item in (auto_kws.get("result", {}).get("Keywords") or []):
        if item.get("Keyword") == "---autotargeting":
            gid = item["AdGroupId"]
            auto_ids.append(item["Id"])
            auto_updates.append({
                "Id": item["Id"],
                "AutotargetingSettings": {
                    "Categories": {
                        "Exact": "YES",
                        "Narrow": "YES" if narrow_map.get(gid) else "NO",
                        "Broader": "NO",
                        "Accessory": "NO",
                        "Alternative": "NO",
                    },
                    "BrandOptions": {
                        "WithoutBrands": "YES",
                        "WithAdvertiserBrand": "YES",
                        "WithCompetitorsBrand": "NO",
                    },
                },
            })
    if auto_updates:
        direct(key, "keywords", "update", {"Keywords": auto_updates}, v501=True)
        print(f"Автотаргетинг очищен в {len(auto_updates)}/{len(group_ids)} группах", flush=True)

    bids_payload = [{"KeywordId": kid, "SearchBid": 150000000} for kid in kw_ids]
    bids_payload += [{"KeywordId": aid, "SearchBid": 60000000} for aid in auto_ids]
    direct(key, "keywordbids", "set", {"KeywordBids": bids_payload})
    print(f"Ставки проставлены: {len(bids_payload)} шт. (150 ₽ / 60 ₽)", flush=True)

    # 7. Создаём 6 объявлений в v5 и сразу апгрейдим до ResponsiveAd 7/7 x 3/3 через v501!
    ads_v5 = []
    meta_ads = []
    for gid, g in zip(group_ids, GROUPS):
        for ad in g["ads"]:
            t_ad = {
                "Title": ad["titles"][0],
                "Title2": "Канал инженеров в MAX",
                "Text": ad["texts"][0],
                "Href": MAX_JOIN_URL,
                "Mobile": "NO",
                "SitelinkSetId": sitelink_set_id,
            }
            if callout_ids:
                t_ad["AdExtensionIds"] = callout_ids[:4]
            ads_v5.append({"AdGroupId": gid, "TextAd": t_ad})
            meta_ads.append(ad)

    add_ads_res = direct(key, "ads", "add", {"Ads": ads_v5})
    ad_ids = []
    for r in add_ads_res["result"]["AddResults"]:
        if r.get("Errors"):
            raise RuntimeError(f"Ad add error: {r}")
        ad_ids.append(r["Id"])
    print(f"Создано объявлений: {len(ad_ids)}", flush=True)

    # Апгрейд всех 6 объявлений в ResponsiveAd 7/7 заголовков x 3/3 текстов через v501
    upd_payload = []
    for ad_id, ad in zip(ad_ids, meta_ads):
        upd_payload.append({
            "Id": ad_id,
            "ResponsiveAd": {
                "Titles": ad["titles"],
                "Texts": ad["texts"],
            },
        })

    upd_res = direct(key, "ads", "update", {"Ads": upd_payload}, v501=True)
    for r in upd_res["result"]["UpdateResults"]:
        if r.get("Errors"):
            raise RuntimeError(f"ResponsiveAd update error: {r}")
    print(f"Обновлено до ResponsiveAd 7/7 x 3/3 (v501): {len(upd_res['result']['UpdateResults'])} шт.", flush=True)

    summary = {
        "campaign_id": camp_id,
        "name": camp_name,
        "status": "DRAFT / OFF",
        "landing_url": MAX_JOIN_URL,
        "sitelink_set_id": sitelink_set_id,
        "groups": [{"id": gid, "name": g["name"], "keywords": len(g["keywords"])} for gid, g in zip(group_ids, GROUPS)],
        "total_keywords": len(kw_ids),
        "autotargeting_cleaned": len(auto_updates),
        "total_ads": len(ad_ids),
        "titles_per_ad": 7,
        "texts_per_ad": 3,
        "negatives": len(neg_items),
        "callouts": len(callout_ids),
    }
    print("SUMMARY_JSON:", json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
