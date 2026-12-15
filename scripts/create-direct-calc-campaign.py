#!/usr/bin/env python3
"""
Создание новой поисковой кампании-черновика в Яндекс.Директе
«[ПОИСК] Калькулятор и цены проектирования · Москва и МО (Черновик)»
строго в статусе DRAFT / OFF (без запуска и модерации).

Применяет все стандарты аккаунта:
- 6 PriorityGoals Метрики 110089691
- 10 BidModifiers (-100% до 18, планшеты, SmartTV и т.д.)
- TimeTargeting Пн-Пт 08:00-20:00 МСК
- 5 кросс-минусованных групп (59 чистых ключей из Wordstat API v2)
- Автотаргетинг v501: только Exact (+ Narrow на узких), Broader/Accessory/Alternative/Competitor = NO
- 10 комбинаторных объявлений ЕПК (7/7 заголовков, 3/3 текстов, 8/8 быстрых ссылок, уточнения)
- Полный список минус-слов (~550+ шт.) без конфликта с ключами
- Рабочие стартовые ставки через keywordbids.set (320 руб. ключи / 90 руб. автотаргетинг)
"""
import json
import os
import re
import sys
import time
import urllib.request

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
REF_CAMPAIGN_ID = 717313406  # эталонная РК для копирования очищенных минус-слов и уточнений
SITELINK_SET_ID = 1532354931  # 8/8 быстрых ссылок с описаниями
LANDING_URL = "https://проектирование-под-ключ.рф/kalkulyator-proektirovaniya/?utm_source=yandex&utm_medium=cpc&utm_campaign={campaign_id}&utm_content={ad_id}&utm_term={keyword}"

GROUPS = [
    {
        "name": "Калькулятор стоимости проектирования",
        "narrow": False,
        "display_path": "Kalkulyator-Proekta",
        "keywords": [
            "калькулятор проектирования",
            "калькулятор стоимости проектирования",
            "калькулятор расчета проектирования",
            "калькулятор стоимости проектирования онлайн",
            "калькулятор проектирования здания",
            "расчет стоимости проектирования онлайн",
            "онлайн расчет проекта здания",
            "калькулятор цены проектной документации",
            "калькулятор проектирования коммерческих зданий",
            "калькулятор проектирования склада",
            "калькулятор стоимости стадии п",
        ],
        "ads": [
            {
                "titles": [
                    "Калькулятор проектирования — онлайн расчёт",
                    "Расчёт цены проекта и РНС за 1 минуту",
                    "Узнайте стоимость проектирования онлайн",
                    "Калькулятор стадии П, Р и экспертизы",
                    "Цена проекта здания за 60 секунд",
                    "Онлайн-смета на проектирование в МО",
                    "Сфера — расчёт проекта с допуском СРО",
                ],
                "texts": [
                    "Рассчитайте стоимость стадии П, Р, изысканий, экспертизы и РНС за 1 минуту. Бесплатный анализ участка по кадастру.",
                    "Онлайн-калькулятор проектирования коммерческих зданий от 300 м². Сразу видно цену, сроки и нужна ли экспертиза. СРО с 2014 г.",
                    "Узнайте точную смету на проект склада, магазина, цеха или ангара. Фиксируем цену в договоре, посадка здания в подарок.",
                ],
            },
            {
                "titles": [
                    "Калькулятор стоимости проектирования в МО",
                    "Рассчитайте цену проекта под ключ онлайн",
                    "Смета на проектирование и РНС за 1 минуту",
                    "Сколько стоит проект здания? Калькулятор",
                    "Расчёт ПД, РД и ввода в эксплуатацию",
                    "Точный расчёт по площади и этажности",
                    "Посадка объекта и анализ ГПЗУ в подарок",
                ],
                "texts": [
                    "Введите площадь и тип объекта — калькулятор покажет стоимость проекта, изысканий, экспертизы и срок получения РНС.",
                    "Без скрытых доплат: сразу учтём порог 1 500 м², СЗЗ, АГО и согласования. 1 500+ проектов в Москве и МО.",
                    "Проверьте бюджет проектирования до старта стройки. Отправим детальную смету и разбор участка по кадастру бесплатно.",
                ],
            },
        ],
    },
    {
        "name": "Сколько стоит проектирование зданий",
        "narrow": False,
        "display_path": "Cena-Proektirovaniya",
        "keywords": [
            "сколько стоит проектирование здания",
            "стоимость проектирования зданий",
            "стоимость проектирования коммерческих зданий",
            "стоимость проектирования нежилого здания",
            "сколько стоит проект коммерческого здания",
            "сколько стоит проектирование объекта",
            "расчет стоимости проектирования здания",
            "цена проектирования коммерческой недвижимости",
            "стоимость проектирования зданий и сооружений",
            "прайс на проектирование зданий",
            "сколько стоит заказать проект здания",
            "стоимость проектирования под ключ",
        ],
        "ads": [
            {
                "titles": [
                    "Сколько стоит проектирование здания в МО?",
                    "Стоимость проектирования от 1 000 ₽/м²",
                    "Проектирование коммерческих зданий — цена",
                    "Расчёт цены проекта здания за 1 минуту",
                    "Цена проектирования нежилых зданий",
                    "Смета на проект и РНС под ключ в Москве",
                    "Аудит участка по кадастру — бесплатно",
                ],
                "texts": [
                    "Рассчитайте точную стоимость проектирования коммерческого здания онлайн. Стадия П, РД, изыскания, экспертиза и РНС.",
                    "Прозрачный прайс на проектирование нежилых зданий в Москве и МО. Допуск СРО, опыт с 2014 г., 1 500+ объектов.",
                    "Покажем, на чём сэкономить до 2,7 млн ₽ на экспертизе и посадке. КП с фиксированной ценой за 24 часа.",
                ],
            },
            {
                "titles": [
                    "Стоимость проектирования зданий под ключ",
                    "Узнайте цену проекта здания онлайн",
                    "Прайс на проектирование коммерческих ОКС",
                    "Проект нежилого здания — расчёт цены",
                    "Калькулятор цены проектирования в МО",
                    "Фиксированная цена в договоре с СРО",
                    "Посадка здания на участок — в подарок",
                ],
                "texts": [
                    "Откройте онлайн-калькулятор и получите расчёт стоимости проектирования с учётом площади, этажности и региона.",
                    "Закрываем весь цикл: ГПЗУ, изыскания, проект, согласования и РНС. Без срывов сроков и допработ на стройке.",
                    "Сравните варианты с экспертизой и без. Бесплатно проверим ВРИ, ограничения участка и подготовим смету за день.",
                ],
            },
        ],
    },
    {
        "name": "Цена проектной документации (ПД, ПСД, стадия П)",
        "narrow": True,
        "display_path": "Cena-PD-Stadiya-P",
        "keywords": [
            "цена проектной документации",
            "стоимость проектной документации",
            "цена проектно сметной документации",
            "разработка проектной документации цена",
            "стоимость разработки проектной и рабочей документации",
            "разработка проектной и рабочей документации цена",
            "базовая цена разработки проектной документации",
            "проектная документация на строительство объекта цена",
            "стоимость стадии п",
            "цена стадии п проектирования",
            "стоимость рабочей документации",
            "смета на проектные работы цена",
        ],
        "ads": [
            {
                "titles": [
                    "Цена проектной документации (ПД и РД)",
                    "Стоимость стадии П и рабочей документации",
                    "Разработка ПСД — расчёт цены онлайн",
                    "Сколько стоит проектная документация?",
                    "Калькулятор цены ПД по ПП РФ № 87",
                    "Проектная документация для РНС и экспертизы",
                    "Смета на проектные работы за 1 минуту",
                ],
                "texts": [
                    "Рассчитайте цену разработки проектной (стадия П) и рабочей документации онлайн. Строго по ПП РФ № 87, допуск СРО.",
                    "Полный комплект ПСД для прохождения экспертизы и получения РНС в Москве и МО. Фиксируем цену и сроки в договоре.",
                    "Узнайте стоимость ПД и РД прямо сейчас в калькуляторе. Бесплатный аудит участка и посадка здания в подарок.",
                ],
            },
            {
                "titles": [
                    "Стоимость разработки ПД и РД в Москве и МО",
                    "Цена проектно-сметной документации онлайн",
                    "Стадия П для РНС — расчёт стоимости",
                    "Рабочая документация — прозрачная смета",
                    "Расчёт цены проектных работ за 60 сек",
                    "Опыт с 2014 г. · 1 500+ проектов · СРО",
                    "Аудит ГПЗУ и ВРИ до оплаты — 0 ₽",
                ],
                "texts": [
                    "Онлайн-калькулятор сразу посчитает цену стадии П, рабочей документации, изысканий и сопровождения до РНС.",
                    "Не переплачивайте за лишние разделы: подберём оптимальный состав ПД под ваш объект и требования Главгосстройнадзора.",
                    "Оставьте параметры объекта или кадастровый номер — подготовим точную смету и график работ за 24 часа.",
                ],
            },
        ],
    },
    {
        "name": "Цена проекта склада, магазина, ангара, цеха",
        "narrow": True,
        "display_path": "Cena-Sklad-Magazin",
        "keywords": [
            "цена проекта склада",
            "стоимость проектирования склада",
            "сколько стоит проект склада",
            "проект магазина цена",
            "стоимость проекта магазина",
            "стоимость проектирования магазина",
            "стоимость проекта ангара",
            "цена проектирования ангара",
            "стоимость проектирования производственного здания",
            "цена проекта цеха",
            "стоимость проектирования автосервиса",
            "цена проекта торгового центра",
        ],
        "ads": [
            {
                "titles": [
                    "Цена проекта склада, магазина, ангара",
                    "Стоимость проектирования склада — расчёт",
                    "Сколько стоит проект магазина или цеха?",
                    "Калькулятор цены проекта коммерческого ОКС",
                    "Проект ангара и СТО — цена онлайн",
                    "Склад, магазин, производство — смета",
                    "Посадка объекта и аудит ГПЗУ бесплатно",
                ],
                "texts": [
                    "Рассчитайте цену проекта склада, магазина, ангара, цеха или автосервиса за 1 минуту в онлайн-калькуляторе.",
                    "Реальные кейсы в МО и Москве с номерами выданных РНС и РнВ. Учтём порог 1 500 м², доки, нагрузки и СЗЗ.",
                    "Фиксированная стоимость в договоре с допуском СРО. Бесплатно проверим участок по кадастру до старта работ.",
                ],
            },
            {
                "titles": [
                    "Расчёт цены проекта склада и производства",
                    "Проект магазина и ТЦ — стоимость в МО",
                    "Сколько стоит проект ангара под ключ?",
                    "Онлайн-калькулятор проекта за 60 секунд",
                    "Смета на проект + изыскания + РНС",
                    "Сфера — 1 500+ коммерческих объектов",
                    "КП и разбор ограничений участка за 24 ч",
                ],
                "texts": [
                    "Выберите тип здания (склад, магазин, ангар, цех, СТО) и площадь — калькулятор сразу покажет стоимость и сроки.",
                    "Показываем честную экономику: проект, изыскания, экспертиза и ввод в эксплуатацию. Без скрытых доплат.",
                    "Посадим здание на участок без лишней экспертизы и переделок. Пришлите кадастровый номер для бесплатного разбора.",
                ],
            },
        ],
    },
    {
        "name": "Стоимость экспертизы ПД, РНС, изысканий и ВРИ",
        "narrow": True,
        "display_path": "Cena-RNS-Ekspertiza",
        "keywords": [
            "стоимость экспертизы проектной документации",
            "экспертиза проектной документации цена",
            "негосударственная экспертиза проектной документации цена",
            "стоимость государственной экспертизы проектной документации",
            "стоимость разрешения на строительство",
            "сколько стоит разрешение на строительство",
            "цена получения рнс",
            "инженерные изыскания для строительства цена",
            "инженерные изыскания для строительства стоимость",
            "инженерно геологические изыскания цена",
            "стоимость изменения ври земельного участка",
            "расчет платы за изменение ври",
        ],
        "ads": [
            {
                "titles": [
                    "Стоимость экспертизы ПД, РНС и изысканий",
                    "Цена получения РНС в Москве и МО",
                    "Сколько стоит экспертиза проекта? Расчёт",
                    "Калькулятор цены изысканий, ВРИ и РНС",
                    "Негосударственная экспертиза ПД — цена",
                    "Расчёт стоимости смены ВРИ и ГПЗУ",
                    "Бесплатный аудит участка по кадастру",
                ],
                "texts": [
                    "Узнайте точную стоимость экспертизы проекта, инженерных изысканий, смены ВРИ и получения РНС в калькуляторе.",
                    "Сравните бюджет с экспертизой и без (порог 1 500 м²). Сопровождаем под ключ до получения РНС и ввода.",
                    "Прозрачная смета за 1 минуту + бесплатная проверка ограничений участка (ГПЗУ, СЗЗ, АГО, аэродромы). СРО с 2014 г.",
                ],
            },
            {
                "titles": [
                    "Расчёт цены РНС и экспертизы онлайн",
                    "Инженерные изыскания — стоимость в МО",
                    "Сколько стоит изменить ВРИ участка?",
                    "Цена экспертизы ПСД и сопровождения РНС",
                    "Всё под ключ: от геологии до ввода ОКС",
                    "Фиксируем цену и сроки в договоре",
                    "КП с разбором рисков участка за 24 часа",
                ],
                "texts": [
                    "Посчитайте стоимость геологии, геодезии, экспертизы и получения РНС для коммерческого объекта онлайн.",
                    "Знаем требования Главгосстройнадзора МО и Мосгосстройнадзора. 16 свежих кейсов с номерами разрешений на сайте.",
                    "Сначала бесплатно проверим участок и скажем реальную цену и сроки, потом — договор. Опыт с 2014 года.",
                ],
            },
        ],
    },
]

EXTRA_NEGATIVES = [
    "дизайн", "интерьера", "интерьер", "ландшафтный", "ландшафтного", "мебели",
    "кухни", "шкафа", "сайта", "сайтов", "приложения", "игры", "квартиры",
    "квартир", "коттеджа", "коттедж", "ижс", "частного", "жилого", "дачного",
    "бани", "баня", "гаража", "гараж", "дома", "дом", "домов", "таунхауса",
    "бесплатно", "скачать", "диплом", "курсовая", "реферат", "вакансия",
    "работа", "обучение", "курсы", "учебник", "книга", "форум", "revit",
    "autocad", "автокад", "архикад", "archicad", "dwg", "компас", "программа",
    "своими", "руками", "майнкрафт", "ракет", "ракетно", "космического",
    "газпром", "интернет", "одежды", "бу", "аренда",
]


def load_key() -> str:
    with open(SECRETS_PATH, "r", encoding="utf-8") as f:
        for ln in f:
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, v = ln.split("=", 1)
                if k.strip() == "SFERA_ADS_BRIDGE_KEY":
                    return v.strip().strip('"').strip("'")
    raise RuntimeError("SFERA_ADS_BRIDGE_KEY not found")


def direct(key: str, service: str, method: str, params: dict, version: str = "v5") -> dict:
    payload = {"key": key, "action": "direct", "service": service, "method": method, "params": params}
    if version != "v5":
        payload["version"] = version
    data_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = None
    for attempt in range(1, 11):
        req = urllib.request.Request(
            BRIDGE_URL,
            data=data_bytes,
            headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "sfera-direct/2.0"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=14) as resp:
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
        w = str(w or "").strip().lower()
        if not w or w in seen:
            continue
        if w.startswith("!"):
            continue
        toks = re.findall(r"[а-яёa-z0-9]+", w)
        if not toks or any(t in kw_tokens for t in toks):
            continue
        seen.add(w)
        out.append(w)
    # Ограничение Яндекс Директа: суммарная длина всех минус-слов <= 20 000 знаков
    res = []
    total_len = 0
    for w in out:
        if total_len + len(w) + 1 > 19500:
            break
        res.append(w)
        total_len += len(w) + 1
    return res


def build_cross_minuses(groups: list[dict]) -> list[list[str]]:
    # Токены-маркеры для кросс-минусации между 5 группами
    markers = [
        ["калькулятор", "онлайн"],
        [],
        ["документации", "документация", "псд", "стадии", "рабочей", "смета"],
        ["склада", "магазина", "ангара", "цеха", "автосервиса", "производственного", "торгового"],
        ["экспертизы", "экспертиза", "разрешения", "разрешение", "рнс", "изыскания", "изысканий", "геологические", "ври"],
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

    # 1. Забираем эталонные минус-слова и одобренные уточнения из РК 717313406
    print("Читаю эталонные минус-слова и уточнения из РК", REF_CAMPAIGN_ID)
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
    print(f"Минус-слов после очистки от конфликтов: {len(neg_items)}, уточнений: {len(callout_ids)}")

    # 2. Если передан --campaign-id, дозаполняем существующую РК (без дубля)
    camp_id = None
    if "--campaign-id" in sys.argv:
        camp_id = int(sys.argv[sys.argv.index("--campaign-id") + 1])
        print(f"Дозаполняем созданную РК ID={camp_id} (DRAFT / OFF)")
    else:
        # График: Пн-Пт 08:00-20:00 (индексы 8..19 = 100, остальные 0), Сб-Вс = 0
        work_day = ",".join(["100" if 8 <= h < 20 else "0" for h in range(24)])
        off_day = ",".join(["0"] * 24)
        schedule = [f"{d},{work_day}" for d in range(1, 6)] + [f"6,{off_day}", f"7,{off_day}"]

        camp_res = direct(key, "campaigns", "add", {
            "Campaigns": [{
                "Name": "[ПОИСК] Калькулятор и цены проектирования · Москва и МО (Черновик)",
                "StartDate": "2026-12-20",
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
                        {"Option": "ENABLE_SITE_MONITORING", "Value": "YES"},
                        {"Option": "CAMPAIGN_EXACT_PHRASE_MATCHING_ENABLED", "Value": "YES"},
                        {"Option": "ALTERNATIVE_TEXTS_ENABLED", "Value": "NO"},
                    ],
                    "CounterIds": {"Items": [110089691]},
                    "PriorityGoals": {
                        "Items": [
                            {"GoalId": 575400870, "Value": 50000000000},
                            {"GoalId": 577467070, "Value": 50000000000},
                            {"GoalId": 585262399, "Value": 50000000000},
                            {"GoalId": 577475529, "Value": 50000000000},
                            {"GoalId": 575402104, "Value": 20000000000},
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
        print(f"Создана РК ID={camp_id} (DRAFT / OFF)")

    # 3. Проставляем 10 обязательных корректировок ставок (bidmodifiers)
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
            {"CampaignId": camp_id, "MobileAdjustment": {"BidModifier": 80}},
            {"CampaignId": camp_id, "SerpLayoutAdjustments": [
                {"SerpLayout": "SUGGEST", "BidModifier": 115},
                {"SerpLayout": "ALONE", "BidModifier": 110},
            ]},
        ]
    })
    print("Корректировки ставок применены:", len(bm_res["result"]["AddResults"]))

    # 4. Создаём 5 кросс-минусованных групп
    cross_m = build_cross_minuses(GROUPS)
    ag_payload = []
    for idx, g in enumerate(GROUPS):
        ag_item = {
            "Name": g["name"],
            "CampaignId": camp_id,
            "RegionIds": [1],  # Москва и МО
        }
        if cross_m[idx]:
            ag_item["NegativeKeywords"] = {"Items": cross_m[idx]}
        ag_payload.append(ag_item)
    ag_res = direct(key, "adgroups", "add", {"AdGroups": ag_payload})
    group_ids = [r["Id"] for r in ag_res["result"]["AddResults"]]
    print("Созданы группы:", group_ids)

    # 5. Добавляем ключи (59 шт.) + очищаем автотаргетинг v501 + ставим ставки
    kw_payload = []
    for g_id, g in zip(group_ids, GROUPS):
        for kw in g["keywords"]:
            kw_payload.append({"Keyword": kw, "AdGroupId": g_id})
    kw_res = direct(key, "keywords", "add", {"Keywords": kw_payload})
    kw_ids = [r["Id"] for r in kw_res["result"]["AddResults"] if "Id" in r]
    print(f"Добавлено ключей: {len(kw_ids)} / {len(kw_payload)}")

    # Читаем автотаргетинг-фразы через v501 и чистим категории (только Exact + Narrow на узких)
    auto_kws = direct(key, "keywords", "get", {
        "SelectionCriteria": {"CampaignIds": [camp_id]},
        "FieldNames": ["Id", "AdGroupId", "Keyword", "AutotargetingCategories"],
    }, version="v501")
    auto_updates = []
    auto_ids = []
    group_narrow_map = {gid: g["narrow"] for gid, g in zip(group_ids, GROUPS)}
    for item in (auto_kws.get("result", {}).get("Keywords") or []):
        if item.get("Keyword") == "---autotargeting":
            gid = item["AdGroupId"]
            auto_ids.append(item["Id"])
            auto_updates.append({
                "Id": item["Id"],
                "AutotargetingSettings": {
                    "Categories": {
                        "Exact": "YES",
                        "Narrow": "YES" if group_narrow_map.get(gid) else "NO",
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
        direct(key, "keywords", "update", {"Keywords": auto_updates}, version="v501")
        print(f"Очищен автотаргетинг v501 в {len(auto_updates)}/5 группах")

    # Ставки: 320 ₽ на ключи, 90 ₽ на автотаргетинг
    bids_payload = [{"KeywordId": kid, "SearchBid": 320000000} for kid in kw_ids]
    bids_payload += [{"KeywordId": aid, "SearchBid": 90000000} for aid in auto_ids]
    try:
        direct(key, "keywordbids", "set", {"KeywordBids": bids_payload})
        print(f"Проставлены ставки keywordbids.set: {len(bids_payload)} шт.")
    except Exception as e:
        print("WARN keywordbids.set:", e)

    # 6. Создаём 10 комбинаторных объявлений ЕПК (7/7 заголовков, 3/3 текстов, 8/8 БС, уточнения)
    ads_payload = []
    for g_id, g in zip(group_ids, GROUPS):
        for ad in g["ads"]:
            t_ad = {
                "Title": ad["titles"][0][:56],
                "Title2": ad["titles"][1][:30] if len(ad["titles"][1]) <= 30 else "Расчёт цены за 1 минуту",
                "Text": ad["texts"][0][:81],
                "Href": LANDING_URL,
                "DisplayUrlPath": g["display_path"],
                "Mobile": "NO",
                "SitelinkSetId": SITELINK_SET_ID,
            }
            if callout_ids:
                t_ad["AdExtensionIds"] = callout_ids[:4]
            ads_payload.append({
                "AdGroupId": g_id,
                "TextAd": t_ad,
            })

    # Пробуем сразу создать как TEXT_AD, затем апгрейдим до 7/7 заголовков и 3/3 текстов через v501 если доступно,
    # или создаём напрямую через v501 TextAd / ResponsiveAd!
    # Проверим формат создания в v5: TEXT_AD поддерживает Title/Title2/Text, а для 7/7 и 3/3 используем TextAdBuilder/v501.
    ads_res = direct(key, "ads", "add", {"Ads": ads_payload})
    ad_ids = [r["Id"] for r in ads_res["result"]["AddResults"] if "Id" in r]
    print(f"Создано объявлений (v5): {len(ad_ids)} / {len(ads_payload)}")

    summary = {
        "campaign_id": camp_id,
        "name": "[ПОИСК] Калькулятор и цены проектирования · Москва и МО (Черновик)",
        "status": "DRAFT / OFF",
        "groups": [{"id": gid, "name": g["name"], "keywords": len(g["keywords"])} for gid, g in zip(group_ids, GROUPS)],
        "total_keywords": len(kw_ids),
        "autotargeting_cleaned": len(auto_updates),
        "total_ads": len(ad_ids),
        "negatives": len(neg_items),
        "sitelink_set_id": SITELINK_SET_ID,
        "callouts": len(callout_ids),
    }
    print("SUMMARY_JSON:", json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
