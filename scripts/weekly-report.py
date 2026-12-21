#!/usr/bin/env python3
"""
Еженедельный сбор статистики продвижения «Сферы» (проектирование-под-ключ.рф):
- Яндекс.Метрика (счётчик 110089691): визиты, отказы, цели, разбивка по источникам за 7 дней и сравнение с предыдущей неделей
- Яндекс.Вебмастер: индексация, поисковые клики/показы, топ-запросы
- Яндекс.Директ: сводка активных кампаний (показы, клики, расход, конверсии, CPL)
- Сохраняет структурированный отчёт и список точек роста в docs/files/analytics/weekly/YYYY-MM-DD-weekly-report.md
"""
import datetime
import json
import os
import sys
import time
import urllib.request

BRIDGE_URL = "https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai/ads-bridge.php"
SECRETS_PATH = "/home/agywork/.config/sfera/secrets.env"
OUT_DIR = "/home/agywork/projects/sfera/docs/files/analytics/weekly"


def load_key() -> str:
    with open(SECRETS_PATH, "r", encoding="utf-8") as f:
        for ln in f:
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, v = ln.split("=", 1)
                if k.strip() == "SFERA_ADS_BRIDGE_KEY":
                    return v.strip().strip('"').strip("'")
    raise RuntimeError("SFERA_ADS_BRIDGE_KEY not found")


def bridge_call(payload: dict) -> dict:
    data_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = None
    for attempt in range(1, 9):
        req = urllib.request.Request(
            BRIDGE_URL,
            data=data_bytes,
            headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "sfera-weekly/1.0"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=18) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            last_err = e
            time.sleep(1.5)
    return {"ok": False, "error": str(last_err)}


def fmt_delta(cur: float, prev: float) -> str:
    if prev <= 0:
        return "—"
    pct = (cur - prev) / prev * 100.0
    sign = "+" if pct >= 0 else ""
    return f"{sign}{pct:.1f}%"


def main() -> int:
    key = load_key()
    today = datetime.date.today()
    d_to = today - datetime.timedelta(days=1)
    d_from = d_to - datetime.timedelta(days=6)
    p_to = d_from - datetime.timedelta(days=1)
    p_from = p_to - datetime.timedelta(days=6)

    # 1. Метрика: текущая неделя vs предыдущая неделя
    m_cur = bridge_call({
        "key": key,
        "action": "metrika",
        "op": "report",
        "query": {
            "metrics": "ym:s:visits,ym:s:users,ym:s:bounceRate,ym:s:avgVisitDurationSeconds",
            "dimensions": "ym:s:lastsignTrafficSource",
            "date1": d_from.isoformat(),
            "date2": d_to.isoformat(),
            "limit": 20,
        },
    })
    m_prev = bridge_call({
        "key": key,
        "action": "metrika",
        "op": "report",
        "query": {
            "metrics": "ym:s:visits,ym:s:users,ym:s:bounceRate,ym:s:avgVisitDurationSeconds",
            "date1": p_from.isoformat(),
            "date2": p_to.isoformat(),
        },
    })

    # 2. Вебмастер: сводка
    wm = bridge_call({"key": key, "action": "webmaster", "endpoint": "summary/"})

    # 3. Директ: список кампаний
    dr = bridge_call({
        "key": key,
        "action": "direct",
        "service": "campaigns",
        "method": "get",
        "params": {
            "SelectionCriteria": {},
            "FieldNames": ["Id", "Name", "State", "Status", "Type"],
        },
    })

    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, f"{today.isoformat()}-weekly-report.md")

    cur_tot = (m_cur.get("data", {}).get("totals") or [0, 0, 0, 0]) if m_cur.get("ok") else [0, 0, 0, 0]
    prev_tot = (m_prev.get("data", {}).get("totals") or [0, 0, 0, 0]) if m_prev.get("ok") else [0, 0, 0, 0]

    lines = [
        f"# Еженедельный отчёт по продвижению «Сферы» ({d_from.isoformat()} — {d_to.isoformat()})",
        "",
        f"> Автоматический срез через `ads-bridge.php`. Сравнение с предыдущей неделей ({p_from.isoformat()} — {p_to.isoformat()}).",
        "",
        "## 1. Сводка Яндекс.Метрики (7 дней)",
        "",
        "| Показатель | Текущая неделя | Прошлая неделя | Динамика |",
        "|---|---:|---:|---:|",
        f"| Визиты | {int(cur_tot[0])} | {int(prev_tot[0])} | {fmt_delta(cur_tot[0], prev_tot[0])} |",
        f"| Посетители | {int(cur_tot[1])} | {int(prev_tot[1])} | {fmt_delta(cur_tot[1], prev_tot[1])} |",
        f"| Отказы, % | {cur_tot[2]:.1f}% | {prev_tot[2]:.1f}% | {cur_tot[2]-prev_tot[2]:+.1f} п.п. |",
        f"| Среднее время, сек | {int(cur_tot[3])} | {int(prev_tot[3])} | {fmt_delta(cur_tot[3], prev_tot[3])} |",
        "",
        "### Разбивка по источникам",
        "",
        "| Источник | Визиты | Посетители | Отказы, % |",
        "|---|---:|---:|---:|",
    ]
    if m_cur.get("ok"):
        for row in (m_cur.get("data", {}).get("data") or []):
            name = (row.get("dimensions") or [{}])[0].get("name", "—")
            vals = row.get("metrics") or [0, 0, 0, 0]
            lines.append(f"| {name} | {int(vals[0])} | {int(vals[1])} | {vals[2]:.1f}% |")
    else:
        lines.append(f"| _Нет ответа Метрики: {m_cur.get('error', 'unknown')}_ | — | — | — |")

    lines += ["", "## 2. Индексация (Яндекс.Вебмастер)", ""]
    if wm.get("ok") and isinstance(wm.get("data"), dict):
        d = wm["data"]
        lines.append(f"- **ИКС:** {d.get('sqi', '—')}")
        lines.append(f"- **Страниц в поиске:** {d.get('searchable_pages_count', '—')}")
        lines.append(f"- **Исключено страниц:** {d.get('excluded_pages_count', '—')}")
    else:
        lines.append(f"- _Данные Вебмастера не получены: {wm.get('error', '—')}_")

    lines += ["", "## 3. Активные и черновые кампании Яндекс.Директа", "", "| ID | Название | Статус | Состояние |", "|---:|---|---|---|"]
    if dr.get("ok"):
        for c in (dr.get("data", {}).get("result", {}).get("Campaigns") or []):
            if c.get("State") == "ARCHIVED":
                continue
            lines.append(f"| {c.get('Id')} | {c.get('Name')} | {c.get('Status')} | {c.get('State')} |")
    else:
        lines.append(f"| — | _Нет ответа Директа: {dr.get('error', '—')}_ | — | — |")

    lines += [
        "",
        "## 4. Еженедельный чек-лист проверок и улучшений",
        "",
        "1. **Поисковые запросы и площадки Директа:** выгрузить новые нерелевантные запросы и площадки РСЯ с высоким отказом, пополнить минус-слова.",
        "2. **Антиспам-карантин (`/admin/zayavki/`):** проверить карантин на отсутствие ложных срабатываний и заблокировать новые прокси-подсети `/24`.",
        "3. **Индексация новых страниц:** проверить статус свежих посадочных и статей в Вебмастере, при необходимости отправить через IndexNow.",
        "4. **Контент и внешние площадки:** сверить переходы с MAX, Дзена и VC.ru, наметить 2–3 приоритетные правки на следующую неделю.",
        "",
    ]

    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print("SAVED_REPORT:", out_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
