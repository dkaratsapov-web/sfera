#!/usr/bin/env python3
"""
Обновление всех 10 объявлений РК 717533514 в формат ЕПК ResponsiveAd (v501):
- 7/7 заголовков (каждый строго <= 56 знаков, целые фразы без обрезки слов)
- 3/3 текстов (каждый строго <= 81 знака, целые предложения без обрезки слов)
- 8/8 быстрых ссылок (1532354931) + 5 уточнений
- Повторная проверка и очистка автотаргетинга через v501=True в 5/5 группах
"""
import json
import sys
import time
import urllib.request

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
CAMP_ID = 717533514

GROUP_ADS = {
    5843319968: {  # Калькулятор стоимости проектирования
        "narrow": False,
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
                    "Рассчитайте цену стадии П, Р, изысканий, экспертизы и РНС за 1 минуту онлайн.",
                    "Калькулятор проектирования коммерческих зданий. Сразу видно цену и сроки. СРО.",
                    "Смета на проект склада, магазина или цеха. Фиксируем цену, посадка в подарок.",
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
                    "Введите площадь и тип объекта — узнайте цену проекта, изысканий и срок РНС.",
                    "Учтём порог 1 500 м², СЗЗ, АГО и согласования. 1 500+ проектов в Москве и МО.",
                    "Проверьте бюджет проекта до стройки. Бесплатный разбор участка по кадастру.",
                ],
            },
        ],
    },
    5843319969: {  # Сколько стоит проектирование зданий
        "narrow": False,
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
                    "Рассчитайте стоимость проектирования здания онлайн: стадия П, РД, РНС и ввод.",
                    "Прозрачный прайс на проектирование нежилых зданий в МО. СРО, опыт с 2014 г.",
                    "Покажем, как сэкономить до 2,7 млн ₽ на экспертизе. КП с ценой за 24 часа.",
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
                    "Откройте калькулятор и получите расчёт цены проекта по площади и этажности.",
                    "Весь цикл: ГПЗУ, изыскания, проект, согласования и РНС. Без скрытых доплат.",
                    "Сравните бюджет с экспертизой и без. Бесплатно проверим ВРИ и ГПЗУ участка.",
                ],
            },
        ],
    },
    5843319970: {  # Цена проектной документации (ПД, ПСД, стадия П)
        "narrow": True,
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
                    "Рассчитайте цену проектной (стадия П) и рабочей документации по ПП РФ № 87.",
                    "Полный комплект ПСД для экспертизы и РНС в Москве и МО. Фиксируем цену. СРО.",
                    "Узнайте стоимость ПД и РД в калькуляторе. Аудит участка и посадка в подарок.",
                ],
            },
            {
                "titles": [
                    "Стоимость разработки ПД и РД в Москве и МО",
                    "Цена проектно-сметной документации онлайн",
                    "Стадия П для РНС — расчёт стоимости",
                    "Рабочая документация — прозрачная смета",
                    "Расчёт цены проектных работ за 60 сек",
                    "Опыт с 2014 г., 1 500+ проектов, СРО",
                    "Аудит ГПЗУ и ВРИ до оплаты — 0 ₽",
                ],
                "texts": [
                    "Калькулятор посчитает цену стадии П, РД, изысканий и сопровождения до РНС.",
                    "Оптимальный состав ПД без лишних разделов. Учитываем требования ГСН МО.",
                    "Пришлите параметры объекта или кадастр — подготовим точную смету за 24 часа.",
                ],
            },
        ],
    },
    5843319971: {  # Цена проекта склада, магазина, ангара, цеха
        "narrow": True,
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
                    "Рассчитайте цену проекта склада, магазина, ангара, цеха или СТО за 1 минуту.",
                    "Реальные кейсы в МО с номерами РНС и РнВ. Учтём порог 1 500 м², доки и СЗЗ.",
                    "Фиксированная цена в договоре с допуском СРО. Проверим участок бесплатно.",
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
                    "Выберите тип здания и площадь — калькулятор сразу покажет стоимость и сроки.",
                    "Честная экономика: проект, изыскания, экспертиза и ввод. Без скрытых доплат.",
                    "Посадим здание без лишней экспертизы. Пришлите кадастровый номер на разбор.",
                ],
            },
        ],
    },
    5843319972: {  # Стоимость экспертизы ПД, РНС, изысканий и ВРИ
        "narrow": True,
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
                    "Узнайте цену экспертизы ПД, изысканий, смены ВРИ и получения РНС онлайн.",
                    "Сравните бюджет с экспертизой и без (порог 1 500 м²). Ведём под ключ до РНС.",
                    "Прозрачная смета за 1 минуту + проверка ГПЗУ, СЗЗ, АГО и аэродромов. СРО.",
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
                    "Посчитайте стоимость геологии, геодезии, экспертизы и РНС для вашего объекта.",
                    "Знаем требования Главгосстройнадзора МО. 16 свежих кейсов с номерами РНС.",
                    "Сначала бесплатно проверим участок и назовём реальную цену, потом — договор.",
                ],
            },
        ],
    },
}

# Жёсткая проверка лимитов ДО отправки в API (ни одного обрезанного слова!)
for gid, g in GROUP_ADS.items():
    for idx, ad in enumerate(g["ads"]):
        assert len(ad["titles"]) == 7, f"Group {gid} ad {idx}: expected 7 titles"
        assert len(ad["texts"]) == 3, f"Group {gid} ad {idx}: expected 3 texts"
        for t in ad["titles"]:
            assert len(t) <= 56, f"Title too long ({len(t)} > 56): {t}"
        for tx in ad["texts"]:
            assert len(tx) <= 81, f"Text too long ({len(tx)} > 81): {tx}"


def load_key() -> str:
    with open(SECRETS_PATH, "r", encoding="utf-8") as f:
        for ln in f:
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, v = ln.split("=", 1)
                if k.strip() == "SFERA_ADS_BRIDGE_KEY":
                    return v.strip().strip('"').strip("'")
    raise RuntimeError("SFERA_ADS_BRIDGE_KEY not found")


def direct(key: str, service: str, method: str, params: dict, v501: bool = True) -> dict:
    payload = {"key": key, "action": "direct", "service": service, "method": method, "params": params, "v501": v501}
    data_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = None
    for attempt in range(1, 11):
        req = urllib.request.Request(
            BRIDGE_URL,
            data=data_bytes,
            headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "sfera-direct/2.1"},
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


def main() -> int:
    key = load_key()

    # 1. Получаем все 10 объявлений РК 717533514
    ads_get = direct(key, "ads", "get", {
        "SelectionCriteria": {"CampaignIds": [CAMP_ID]},
        "FieldNames": ["Id", "AdGroupId", "Type"],
    }, v501=True)
    ads_by_group = {}
    for ad in (ads_get.get("result", {}).get("Ads") or []):
        ads_by_group.setdefault(ad["AdGroupId"], []).append(ad["Id"])

    upd_payload = []
    for gid, ad_ids in ads_by_group.items():
        if gid not in GROUP_ADS:
            continue
        ad_ids.sort()
        for idx, aid in enumerate(ad_ids):
            spec = GROUP_ADS[gid]["ads"][idx % len(GROUP_ADS[gid]["ads"])]
            upd_payload.append({
                "Id": aid,
                "ResponsiveAd": {
                    "Titles": spec["titles"],
                    "Texts": spec["texts"],
                },
            })

    upd_res = direct(key, "ads", "update", {"Ads": upd_payload}, v501=True)
    ok_ads = sum(1 for r in upd_res["result"]["UpdateResults"] if not r.get("Errors"))
    errs_ads = [r for r in upd_res["result"]["UpdateResults"] if r.get("Errors")]
    print(f"Обновлено ResponsiveAd (7/7 заголовков × 3/3 текстов): {ok_ads}/{len(upd_payload)}")
    if errs_ads:
        print("AD_ERRORS:", json.dumps(errs_ads, ensure_ascii=False))

    # 2. Проверяем и чистим автотаргетинг через v501=True в 5/5 группах
    kw_get = direct(key, "keywords", "get", {
        "SelectionCriteria": {"CampaignIds": [CAMP_ID]},
        "FieldNames": ["Id", "AdGroupId", "Keyword"],
    }, v501=True)
    auto_upd = []
    for item in (kw_get.get("result", {}).get("Keywords") or []):
        if item.get("Keyword") == "---autotargeting":
            gid = item["AdGroupId"]
            narrow = GROUP_ADS.get(gid, {}).get("narrow", False)
            auto_upd.append({
                "Id": item["Id"],
                "AutotargetingSettings": {
                    "Categories": {
                        "Exact": "YES",
                        "Narrow": "YES" if narrow else "NO",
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
    if auto_upd:
        au_res = direct(key, "keywords", "update", {"Keywords": auto_upd}, v501=True)
        ok_au = sum(1 for r in au_res["result"]["UpdateResults"] if not r.get("Errors"))
        print(f"Очищен автотаргетинг (v501=True): {ok_au}/{len(auto_upd)} групп")

    # 3. Верификация чтением обратно
    verify = direct(key, "ads", "get", {
        "SelectionCriteria": {"CampaignIds": [CAMP_ID]},
        "FieldNames": ["Id", "AdGroupId", "Type"],
        "ResponsiveAdFieldNames": ["Titles", "Texts", "SitelinkSetId"],
    }, v501=True)
    for ad in (verify.get("result", {}).get("Ads") or []):
        ra = ad.get("ResponsiveAd") or {}
        t_cnt = len(ra.get("Titles") or [])
        tx_cnt = len(ra.get("Texts") or [])
        max_t = max((len(x.get("Title", x) if isinstance(x, dict) else x) for x in (ra.get("Titles") or [])), default=0)
        max_tx = max((len(x.get("Text", x) if isinstance(x, dict) else x) for x in (ra.get("Texts") or [])), default=0)
        print(f"  Ad {ad['Id']} (grp {ad['AdGroupId']}): {t_cnt}/7 titles (max {max_t}ch), {tx_cnt}/3 texts (max {max_tx}ch), sitelinks={ra.get('SitelinkSetId')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
