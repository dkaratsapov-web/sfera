#!/usr/bin/env python3
"""
Глубокий парсер семантики Яндекс.Вордстат (Yandex Cloud Search API v2)
для проектной компании «Сфера» (проектирование-под-ключ.рф).

Собирает полное ядро по всем 11 направлениям бизнеса (Москва+МО и Тверь/область),
автоматически кластеризует, привязывает к посадочным страницам сайта,
раскладывает по контурам (Директ / SEO / Дзен / VC / Минус-слова)
и экспортирует в оформленный многолистовой Excel (.xlsx) + сводку (.md).
"""
import concurrent.futures
import json
import os
import re
import sys
import time
import urllib.request
from collections import defaultdict

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
ROOT = "/home/agywork/projects/sfera"
OUT_XLSX = os.path.join(ROOT, "docs/files/semantics/2026-12-15-sfera-deep-semantics.xlsx")
OUT_MD = os.path.join(ROOT, "docs/files/semantics/2026-12-15-sfera-deep-semantics.md")

# 11 бизнес-кластеров: (название, целевая страница, список базисов)
CLUSTERS = [
    ("01. Калькулятор и цены проектирования", "/kalkulyator-proektirovaniya/", [
        "сколько стоит проектирование",
        "стоимость проектирования здания",
        "стоимость проектирования коммерческого",
        "калькулятор проектирования",
        "калькулятор стоимости проектирования",
        "цена проекта склада",
        "стоимость проекта магазина",
        "стоимость проекта ангара",
        "стоимость проектирования производства",
        "стоимость разрешения на строительство",
        "цена проектной документации",
        "стоимость стадии п",
    ]),
    ("02. Склады и логистика", "/proektirovanie/sklada/", [
        "проектирование склада",
        "проект склада",
        "проектирование логистического комплекса",
        "проект складского здания",
        "проект холодного склада",
        "проект теплого склада",
        "разрешение на строительство склада",
        "проектирование склада под ключ",
    ]),
    ("03. Ангары и быстровозводимые здания", "/proektirovanie/angara/", [
        "проектирование ангара",
        "проект ангара",
        "проект быстровозводимого здания",
        "проектирование зданий из металлоконструкций",
        "проект ангара из сэндвич панелей",
        "разрешение на строительство ангара",
    ]),
    ("04. Производство, цеха и заводы", "/proektirovanie/proizvodstva/", [
        "проектирование производства",
        "проектирование цеха",
        "проект производственного здания",
        "промышленное проектирование",
        "проектирование заводов",
        "проект промышленного здания",
        "разрешение на строительство производства",
        "проектирование пищевого производства",
    ]),
    ("05. Магазины, ТЦ и торговые здания", "/proektirovanie/magazina/", [
        "проектирование магазина",
        "проект магазина",
        "проектирование торгового центра",
        "проект торгового здания",
        "проектирование коммерческой недвижимости",
        "проектирование коммерческих зданий",
        "разрешение на строительство магазина",
        "проектирование нежилых зданий",
    ]),
    ("06. Автосервисы, СТО и автомойки", "/proektirovanie/avtoservisa/", [
        "проектирование автосервиса",
        "проект автосервиса",
        "проектирование сто",
        "проект автомойки",
        "разрешение на строительство автосервиса",
        "проект мойки самообслуживания",
    ]),
    ("07. Офисы, АБК, отели, медцентры, спорт", "/proektirovanie/administrativnogo-zdaniya/", [
        "проектирование офисного здания",
        "проектирование административного здания",
        "проектирование гостиницы",
        "проектирование отеля",
        "проектирование медицинского центра",
        "проектирование спортивного комплекса",
        "проектирование физкультурно оздоровительного комплекса",
    ]),
    ("08. Разрешение на строительство (РНС) и ввод", "/razreshenie-na-stroitelstvo/", [
        "разрешение на строительство нежилого",
        "разрешение на строительство коммерческого",
        "получение разрешения на строительство",
        "получение рнс",
        "отказ в разрешении на строительство",
        "продление разрешения на строительство",
        "ввод в эксплуатацию нежилого здания",
        "разрешение на ввод в эксплуатацию",
        "получение зос",
    ]),
    ("09. Изменение ВРИ, ГПЗУ и анализ участка", "/uslugi/izmenenie-vri/", [
        "изменение ври",
        "изменение ври земельного участка",
        "стоимость изменения ври",
        "расчет платы за изменение ври",
        "получение гпзу",
        "что такое гпзу",
        "анализ земельного участка перед покупкой",
        "градплан земельного участка",
    ]),
    ("10. Согласования, экспертиза, СЗЗ, АГО, ТУ", "/uslugi/", [
        "экспертиза проектной документации",
        "негосударственная экспертиза проекта",
        "проект сзз",
        "санитарно защитная зона проект",
        "согласование аго",
        "архитектурно градостроительный облик",
        "согласование с росавиацией",
        "согласование с аэропортом",
        "согласование с фсо",
        "согласование культурного наследия",
        "инженерные изыскания для строительства",
        "инженерно геологические изыскания",
        "технические условия на примыкание к дороге",
        "получение технических условий",
        "специальные технические условия сту",
    ]),
    ("11. Реконструкция, самострой, обследование, ПД/РД", "/uslugi/rekonstrukciya/", [
        "проект реконструкции здания",
        "разрешение на реконструкцию нежилого",
        "легализация самостроя",
        "узаконить самострой",
        "штраф за самострой",
        "техническое обследование зданий",
        "технический заказчик в строительстве",
        "разработка стадии п",
        "разработка рабочей документации",
        "архитектурная концепция здания",
    ]),
]

# Минус-слова: отсев учёбы, ИЖС/частных домов, вакансий, софта и нерелевантного
MINUS_PATTERNS = [
    r"\bскачать\b", r"\bбесплатно\b", r"\bдиплом\w*\b", r"\bкурсов\w*\b", r"\bреферат\w*\b",
    r"\bваканси\w*\b", r"\bработа\b", r"\bрезюме\b", r"\bобучени\w*\b", r"\bкурс[ыов]\b",
    r"\bкниг[аиу]\b", r"\bучебник\w*\b", r"\bсвоими руками\b", r"\bфорум\w*\b",
    r"\bпрезентаци\w*\b", r"\bавтокад\w*\b", r"\bautocad\b", r"\brevit\b", r"\bdwg\b",
    r"\bархикад\b", r"\barchicad\b", r"\bкомпас\b", r"\b3d\s*max\b", r"\bфото\b", r"\bкартинк\w*\b",
    r"\bчастного дома\b", r"\bжилого дома\b", r"\bдачного\b", r"\bижс\b", r"\bснт\b",
    r"\bбани\b", r"\bгаража\b", r"\bкоттедж\w*\b", r"\bквартир\w*\b", r"\bсадового\b",
    r"\bмайнкрафт\b", r"\bminecraft\b", r"\bонлайн бесплатно\b", r"\bобразец\b", r"\bпример заполнения\b",
    r"\bбланк\b", r"\bшаблон\b", r"\bгост\s+скачать\b", r"\bсп\s+\d+.*скачать\b",
    r"\bаренда\b", r"\bкупить готовый\b", r"\bб/у\b", r"\bпожарный щит\b", r"\bигруш\w*\b",
]
MINUS_RE = re.compile("|".join(MINUS_PATTERNS), re.IGNORECASE)

# Более точная привязка подкластера к URL сайта
URL_RULES = [
    (r"калькулятор|сколько стоит|стоимость|цена|смета|расчет|расчёт", "/kalkulyator-proektirovaniya/"),
    (r"склад|логистич", "/proektirovanie/sklada/"),
    (r"ангар|быстровозвод|металлоконструкц|сэндвич", "/proektirovanie/angara/"),
    (r"производств|цех|завод|промышлен", "/proektirovanie/proizvodstva/"),
    (r"магазин|торгов", "/proektirovanie/magazina/"),
    (r"автосервис|сто\b|автомойк|мойк", "/proektirovanie/avtoservisa/"),
    (r"гостиниц|отел", "/proektirovanie/otelya/"),
    (r"медцентр|медицин", "/proektirovanie/medcentra/"),
    (r"спорт|фок\b|физкультур", "/proektirovanie/sportkompleksa/"),
    (r"офис|административ|абк\b", "/proektirovanie/administrativnogo-zdaniya/"),
    (r"изменени\w*\s+ври|\bври\b", "/uslugi/izmenenie-vri/"),
    (r"гпзу|градплан", "/uslugi/gpzu/"),
    (r"сзз|санитарно\s+защит", "/uslugi/sez/"),
    (r"\bаго\b|архитектурно\s+градостроительн", "/uslugi/ago/"),
    (r"росавиац|аэропорт|аэродром", "/uslugi/soglasovanie-aeroport/"),
    (r"\bфсо\b", "/uslugi/soglasovanie-fso/"),
    (r"культурн\w*\s+наслед", "/uslugi/soglasovanie-kulturnoe-nasledie/"),
    (r"экспертиз", "/uslugi/ekspertiza/"),
    (r"геолог", "/uslugi/izyskaniya-geologiya/"),
    (r"геодез", "/uslugi/izyskaniya-geodeziya/"),
    (r"эколог", "/uslugi/izyskaniya-ekologiya/"),
    (r"примыкани", "/uslugi/tu-na-primykanie/"),
    (r"техническ\w*\s+услов|\bту\b", "/uslugi/tehnicheskie-usloviya/"),
    (r"\bсту\b|специальн\w*\s+техническ", "/uslugi/stu/"),
    (r"самостро", "/uslugi/legalizaciya-samostroya/"),
    (r"реконструкц", "/uslugi/rekonstrukciya/"),
    (r"обследован", "/uslugi/obsledovanie-zdaniy/"),
    (r"техническ\w*\s+заказчик", "/uslugi/tehnicheskiy-zakazchik/"),
    (r"рабоч\w*\s+документац", "/uslugi/rabochaya-dokumentaciya/"),
    (r"стади\w*\s+п\b|проектн\w*\s+документац", "/uslugi/proekt-stadiya-p/"),
    (r"концепц", "/uslugi/arhitekturnaya-koncepciya/"),
    (r"отказ\s+в\s+(выдаче\s+)?разрешен|отказ.*рнс", "/uslugi/otkaz-v-razreshenii/"),
    (r"продлени.*разрешен|продлени.*рнс", "/uslugi/prodlenie-rns/"),
    (r"ввод\s+в\s+эксплуатац|\bзос\b", "/uslugi/vvod-v-ekspluataciyu/"),
    (r"разрешени\w*\s+на\s+строительств|\bрнс\b", "/razreshenie-na-stroitelstvo/"),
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


def call_ws(key: str, phrase: str, regions: list[str], num: int = 150) -> list[dict]:
    body = json.dumps({
        "key": key,
        "action": "wordstat",
        "op": "topRequests",
        "payload": {
            "phrase": phrase,
            "regions": regions,
            "numPhrases": num,
            "devices": ["DEVICE_ALL"],
        },
    }, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        BRIDGE_URL,
        data=body,
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "sfera-deep-ws/2.0"},
        method="POST",
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                j = json.loads(resp.read().decode("utf-8"))
                if j.get("ok"):
                    d = j.get("data") or {}
                    return d.get("results") or d.get("topRequests") or []
        except Exception:
            time.sleep(0.5 * (attempt + 1))
    return []


def classify_contour(phrase: str) -> str:
    p = phrase.lower()
    if MINUS_RE.search(p):
        return "Минус-слова"
    if any(w in p for w in ("цена", "стоимость", "сколько стоит", "калькулятор", "заказать", "под ключ", "смета", "расчет", "расчёт", "прайс", "москва", "московск")):
        return "Директ + Калькулятор"
    if any(w in p for w in ("отказ", "штраф", "самострой", "узаконить", "легализ", "ошибка", "суд", "проблема", "причины", "основания")):
        return "VC.ru / Дзен (Боли)"
    if any(w in p for w in ("что такое", "как получить", "как изменить", "как оформить", "сроки", "документы", "порядок", "нужно ли", "требования", "нормы", "правила", "этапы", "состав")):
        return "Дзен / Статьи сайта"
    return "SEO коммерческий"


def map_target_url(phrase: str, default_url: str, contour: str) -> str:
    if contour == "Минус-слова":
        return "—"
    p = phrase.lower()
    for pat, url in URL_RULES:
        if re.search(pat, p):
            return url
    return default_url


def calc_priority(count: int, contour: str) -> str:
    if contour == "Минус-слова":
        return "Минус"
    if contour == "Директ + Калькулятор" and count >= 20:
        return "A — Горячий"
    if count >= 150:
        return "A — Горячий"
    if count >= 25:
        return "B — Рабочий"
    return "C — Хвост"


def main() -> int:
    import openpyxl
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    key = load_key()
    tasks = []
    for cl_name, cl_url, seeds in CLUSTERS:
        for s in seeds:
            tasks.append((cl_name, cl_url, s))

    print(f"Всего базисов: {len(tasks)}. Запускаю парсинг Москва+МО (regions=1,213)...")
    t0 = time.time()
    raw_msk = {}

    def fetch_msk(item):
        cl_name, cl_url, seed = item
        res = call_ws(key, seed, ["1", "213"], num=120)
        return cl_name, cl_url, seed, res

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        for cl_name, cl_url, seed, items in ex.map(fetch_msk, tasks):
            for it in items:
                ph = (it.get("phrase") or "").strip().lower()
                cnt = int(it.get("count") or 0)
                if not ph or cnt < 5:
                    continue
                if ph not in raw_msk or cnt > raw_msk[ph]["cnt_msk"]:
                    raw_msk[ph] = {
                        "phrase": ph,
                        "cnt_msk": cnt,
                        "cnt_tver": 0,
                        "cluster": cl_name,
                        "default_url": cl_url,
                        "seed": seed,
                    }

    print(f"Москва+МО готова за {time.time()-t0:.1f}с: {len(raw_msk)} уникальных фраз (>= 5/мес).")

    # Второй проход: Тверь и Тверская область (region 14 + 10819) по ключевым базисам
    tver_seeds = [s for _, _, seeds in CLUSTERS for s in seeds[:3]]
    print(f"Парсинг Твери и области ({len(tver_seeds)} базисов, regions=14,10819)...")

    def fetch_tver(seed):
        return seed, call_ws(key, seed, ["14", "10819"], num=80)

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        for seed, items in ex.map(fetch_tver, tver_seeds):
            for it in items:
                ph = (it.get("phrase") or "").strip().lower()
                cnt = int(it.get("count") or 0)
                if not ph or cnt < 2:
                    continue
                if ph in raw_msk:
                    if cnt > raw_msk[ph]["cnt_tver"]:
                        raw_msk[ph]["cnt_tver"] = cnt

    # Кластеризация и разметка
    all_rows = []
    for rec in raw_msk.values():
        contour = classify_contour(rec["phrase"])
        url = map_target_url(rec["phrase"], rec["default_url"], contour)
        prio = calc_priority(rec["cnt_msk"], contour)
        rec["contour"] = contour
        rec["url"] = url
        rec["priority"] = prio
        all_rows.append(rec)

    clean_rows = [r for r in all_rows if r["contour"] != "Минус-слова"]
    minus_rows = [r for r in all_rows if r["contour"] == "Минус-слова"]
    direct_rows = [r for r in clean_rows if r["contour"] == "Директ + Калькулятор"]
    seo_rows = [r for r in clean_rows if r["contour"] == "SEO коммерческий"]
    content_rows = [r for r in clean_rows if r["contour"] in ("Дзен / Статьи сайта", "VC.ru / Дзен (Боли)")]

    for grp in (clean_rows, minus_rows, direct_rows, seo_rows, content_rows):
        grp.sort(key=lambda x: (x["cluster"], -x["cnt_msk"], x["phrase"]))

    # Сборка Excel (.xlsx)
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # Стили «Сфера»
    hdr_fill = PatternFill("solid", fgColor="141824")
    hdr_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    sub_fill = PatternFill("solid", fgColor="F3F5F9")
    bold_font = Font(name="Calibri", size=10, bold=True, color="151822")
    reg_font = Font(name="Calibri", size=10, color="1E2433")
    thin = Side(style="thin", color="E2E6EE")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    prio_fills = {
        "A — Горячий": PatternFill("solid", fgColor="FFE6DC"),
        "B — Рабочий": PatternFill("solid", fgColor="E7F0FD"),
        "C — Хвост": PatternFill("solid", fgColor="F2F4F8"),
        "Минус": PatternFill("solid", fgColor="FEE2E2"),
    }
    contour_fills = {
        "Директ + Калькулятор": PatternFill("solid", fgColor="FFF1EB"),
        "SEO коммерческий": PatternFill("solid", fgColor="EEF7F0"),
        "Дзен / Статьи сайта": PatternFill("solid", fgColor="EEF2FF"),
        "VC.ru / Дзен (Боли)": PatternFill("solid", fgColor="FEF3C7"),
        "Минус-слова": PatternFill("solid", fgColor="FEE2E2"),
    }

    # Лист 1: Сводка по кластерам
    ws_sum = wb.create_sheet("Сводка по кластерам")
    sum_headers = [
        "Кластер", "Всего чистых фраз", "Суммарная частотность (МСК+МО)",
        "Суммарная частотность (Тверь)", "Директ + Калькулятор", "SEO коммерческий",
        "Дзен / Статьи", "VC.ru (Боли)", "Базовая страница сайта"
    ]
    ws_sum.append(sum_headers)
    for col_idx in range(1, len(sum_headers) + 1):
        c = ws_sum.cell(1, col_idx)
        c.fill = hdr_fill
        c.font = hdr_font
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = border
    ws_sum.row_dimensions[1].height = 30

    by_cl = defaultdict(list)
    for r in clean_rows:
        by_cl[r["cluster"]].append(r)

    tot_cnt = tot_msk = tot_tv = tot_dir = tot_seo = tot_dz = tot_vc = 0
    for cl_name, cl_url, _ in CLUSTERS:
        items = by_cl.get(cl_name, [])
        n = len(items)
        s_msk = sum(x["cnt_msk"] for x in items)
        s_tv = sum(x["cnt_tver"] for x in items)
        n_dir = sum(1 for x in items if x["contour"] == "Директ + Калькулятор")
        n_seo = sum(1 for x in items if x["contour"] == "SEO коммерческий")
        n_dz = sum(1 for x in items if x["contour"] == "Дзен / Статьи сайта")
        n_vc = sum(1 for x in items if x["contour"] == "VC.ru / Дзен (Боли)")
        tot_cnt += n; tot_msk += s_msk; tot_tv += s_tv
        tot_dir += n_dir; tot_seo += n_seo; tot_dz += n_dz; tot_vc += n_vc
        ws_sum.append([cl_name, n, s_msk, s_tv, n_dir, n_seo, n_dz, n_vc, cl_url])
        r_idx = ws_sum.max_row
        for ci in range(1, 10):
            cell = ws_sum.cell(r_idx, ci)
            cell.font = bold_font if ci == 1 else reg_font
            cell.border = border
            if ci in (2, 3, 4, 5, 6, 7, 8):
                cell.number_format = "#,##0"
                cell.alignment = Alignment(horizontal="right")

    ws_sum.append(["ИТОГО (чистое ядро)", tot_cnt, tot_msk, tot_tv, tot_dir, tot_seo, tot_dz, tot_vc, f"Минус-слов отсеяно: {len(minus_rows)}"])
    r_tot = ws_sum.max_row
    for ci in range(1, 10):
        cell = ws_sum.cell(r_tot, ci)
        cell.fill = sub_fill
        cell.font = bold_font
        cell.border = border
        if ci in (2, 3, 4, 5, 6, 7, 8):
            cell.number_format = "#,##0"
            cell.alignment = Alignment(horizontal="right")

    sum_widths = [44, 18, 24, 22, 20, 18, 16, 15, 36]
    for i, w in enumerate(sum_widths, 1):
        ws_sum.column_dimensions[get_column_letter(i)].width = w
    ws_sum.freeze_panes = "A2"

    # Хелпер для листов со списками запросов
    def add_data_sheet(title: str, rows: list[dict]):
        ws = wb.create_sheet(title)
        headers = [
            "Запрос", "Частотность (МСК+МО)", "Частотность (Тверь)",
            "Кластер", "Контур", "Приоритет", "Целевая страница сайта", "Исходный базис"
        ]
        ws.append(headers)
        for ci in range(1, len(headers) + 1):
            c = ws.cell(1, ci)
            c.fill = hdr_fill
            c.font = hdr_font
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            c.border = border
        ws.row_dimensions[1].height = 28

        for r in rows:
            ws.append([
                r["phrase"], r["cnt_msk"], r["cnt_tver"],
                r["cluster"], r["contour"], r["priority"], r["url"], r["seed"]
            ])
            ri = ws.max_row
            for ci in range(1, 9):
                c = ws.cell(ri, ci)
                c.font = reg_font
                c.border = border
                if ci in (2, 3):
                    c.number_format = "#,##0"
                    c.alignment = Alignment(horizontal="right")
                elif ci == 5 and r["contour"] in contour_fills:
                    c.fill = contour_fills[r["contour"]]
                elif ci == 6 and r["priority"] in prio_fills:
                    c.fill = prio_fills[r["priority"]]
                    c.font = bold_font

        widths = [46, 20, 18, 38, 22, 16, 36, 32]
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = f"A1:H{max(1, ws.max_row)}"

    add_data_sheet("Всё ядро (чистое)", clean_rows)
    add_data_sheet("Директ и Калькулятор", direct_rows)
    add_data_sheet("SEO — Услуги и Объекты", seo_rows)
    add_data_sheet("Дзен и VC.ru (Контент)", content_rows)
    add_data_sheet("Минус-слова (Отсев)", minus_rows)

    os.makedirs(os.path.dirname(OUT_XLSX), exist_ok=True)
    wb.save(OUT_XLSX)

    # Краткая MD-сводка рядом
    with open(OUT_MD, "w", encoding="utf-8") as f:
        f.write("# Полное глубокое семантическое ядро «Сфера» (Wordstat API v2)\n\n")
        f.write(f"- **Регионы:** Москва и МО (`1, 213`, от 5 показов/мес) + Тверь и область (`14, 10819`)\n")
        f.write(f"- **Чистое ядро:** **{len(clean_rows)}** уникальных фраз (суммарная частотность МСК+МО: **{tot_msk:,}**)\n")
        f.write(f"- **Директ + Калькулятор:** {len(direct_rows)} | **SEO коммерческий:** {len(seo_rows)} | **Дзен/VC (Контент):** {len(content_rows)} | **Минус-слова (отсев):** {len(minus_rows)}\n")
        f.write(f"- **Excel-файл:** `docs/files/semantics/2026-12-15-sfera-deep-semantics.xlsx` (6 листов)\n\n")
        f.write("## Сводка по 11 кластерам\n\n")
        f.write("| Кластер | Чистых фраз | Частотность МСК+МО | Тверь | Директ | SEO | Дзен/VC |\n|---|---:|---:|---:|---:|---:|---:|\n")
        for cl_name, _, _ in CLUSTERS:
            items = by_cl.get(cl_name, [])
            f.write(f"| {cl_name} | {len(items)} | {sum(x['cnt_msk'] for x in items)} | {sum(x['cnt_tver'] for x in items)} | "
                    f"{sum(1 for x in items if x['contour']=='Директ + Калькулятор')} | "
                    f"{sum(1 for x in items if x['contour']=='SEO коммерческий')} | "
                    f"{sum(1 for x in items if x['contour'] in ('Дзен / Статьи сайта','VC.ru / Дзен (Боли)'))} |\n")

    print(f"ГОТОВО! Excel: {OUT_XLSX} ({os.path.getsize(OUT_XLSX)} байт)")
    print(f"Чистых фраз: {len(clean_rows)} (МСК+МО суммарно {tot_msk}), Директ: {len(direct_rows)}, SEO: {len(seo_rows)}, Дзен/VC: {len(content_rows)}, Минус: {len(minus_rows)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
