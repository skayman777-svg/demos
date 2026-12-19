"""
Парсер интернет-магазина books.toscrape.com (учебный сайт для парсинга).

Собирает весь каталог: название, категорию, цену, налог, остаток,
рейтинг, число отзывов, описание, фото и ссылку на карточку.
Сохраняет в Excel (.xlsx), CSV и JSON.

Запуск:
    pip install -r requirements.txt
    python parser.py --out data
"""
import argparse
import csv
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

BASE = "https://books.toscrape.com/"
START = urljoin(BASE, "catalogue/page-1.html")
RATING = {"One": 1, "Two": 2, "Three": 3, "Four": 4, "Five": 5}
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; demo-parser/1.0)"}

session = requests.Session()
session.headers.update(HEADERS)


def get(url, tries=4):
    """Загрузка страницы с повторами при сбоях."""
    for attempt in range(1, tries + 1):
        try:
            r = session.get(url, timeout=20)
            r.raise_for_status()
            r.encoding = "utf-8"
            return BeautifulSoup(r.text, "html.parser")
        except requests.RequestException as e:
            if attempt == tries:
                raise
            print(f"  повтор {attempt} для {url}: {e}")
            time.sleep(1.5 * attempt)


def money(text):
    return float(re.sub(r"[^\d.]", "", text or "0") or 0)


def collect_links():
    """Проходит все страницы каталога и собирает ссылки на карточки."""
    links, url, page = [], START, 0
    while url:
        page += 1
        soup = get(url)
        for a in soup.select("article.product_pod h3 a"):
            links.append(urljoin(url, a["href"]))
        nxt = soup.select_one("li.next a")
        url = urljoin(url, nxt["href"]) if nxt else None
        print(f"страница каталога {page}: всего ссылок {len(links)}")
    return links


def parse_product(url):
    """Разбирает одну карточку товара."""
    soup = get(url)
    main = soup.select_one(".product_main")
    info = {
        tr.th.get_text(strip=True): tr.td.get_text(strip=True)
        for tr in soup.select("table.table-striped tr")
    }
    crumbs = [li.get_text(strip=True) for li in soup.select("ul.breadcrumb li")]
    desc = soup.select_one("#product_description + p")
    img = soup.select_one("#product_gallery img")
    stars = main.select_one(".star-rating")["class"]
    stock = re.search(r"\d+", info.get("Availability", ""))
    return {
        "upc": info.get("UPC", ""),
        "title": main.h1.get_text(strip=True),
        "category": crumbs[2] if len(crumbs) > 2 else "",
        "price": money(info.get("Price (incl. tax)")),
        "price_excl": money(info.get("Price (excl. tax)")),
        "tax": money(info.get("Tax")),
        "stock": int(stock.group()) if stock else 0,
        "rating": next((RATING[c] for c in stars if c in RATING), 0),
        "reviews": int(info.get("Number of reviews", "0") or 0),
        "description": desc.get_text(strip=True) if desc else "",
        "image": urljoin(url, img["src"]) if img else "",
        "url": url,
    }


COLUMNS = [
    ("upc", "Артикул (UPC)", 20),
    ("title", "Название", 45),
    ("category", "Категория", 20),
    ("price", "Цена, £", 10),
    ("price_excl", "Цена без налога, £", 12),
    ("tax", "Налог, £", 9),
    ("stock", "Остаток, шт", 11),
    ("rating", "Рейтинг (1–5)", 11),
    ("reviews", "Отзывов", 9),
    ("description", "Описание", 70),
    ("image", "Фото", 30),
    ("url", "Ссылка на товар", 30),
]


def save_excel(items, path):
    wb = Workbook()
    ws = wb.active
    ws.title = "Товары"
    head_fill = PatternFill("solid", fgColor="1D7A4F")
    ws.append([c[1] for c in COLUMNS])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = head_fill
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    for it in items:
        ws.append([it[c[0]] for c in COLUMNS])
    for i, (_, _, width) in enumerate(COLUMNS, 1):
        ws.column_dimensions[get_column_letter(i)].width = width
    for row in ws.iter_rows(min_row=2):
        for cell in row[-2:]:
            if cell.value:
                cell.hyperlink = cell.value
                cell.font = Font(color="0563C1", underline="single")
    ws.freeze_panes = "B2"
    ws.auto_filter.ref = ws.dimensions

    # Сводка по категориям
    cs = wb.create_sheet("Категории")
    cs.append(["Категория", "Товаров", "Средняя цена, £", "Остаток, шт"])
    for cell in cs[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = head_fill
    stats = {}
    for it in items:
        s = stats.setdefault(it["category"], [0, 0.0, 0])
        s[0] += 1
        s[1] += it["price"]
        s[2] += it["stock"]
    for cat, (n, total, stock) in sorted(stats.items(), key=lambda x: -x[1][0]):
        cs.append([cat, n, round(total / n, 2), stock])
    for col, w in zip("ABCD", (28, 10, 16, 12)):
        cs.column_dimensions[col].width = w
    cs.freeze_panes = "A2"
    wb.save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data")
    ap.add_argument("--workers", type=int, default=12)
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    links = collect_links()
    items, errors = [], []
    with ThreadPoolExecutor(args.workers) as pool:
        futures = {pool.submit(parse_product, u): u for u in links}
        for n, f in enumerate(as_completed(futures), 1):
            try:
                items.append(f.result())
            except Exception as e:  # noqa: BLE001
                errors.append({"url": futures[f], "error": str(e)})
            if n % 100 == 0:
                print(f"карточек обработано: {n}/{len(links)}")

    # убираем дубли по артикулу и сортируем
    uniq = {it["upc"]: it for it in items}
    items = sorted(uniq.values(), key=lambda x: (x["category"], x["title"]))
    took = round(time.time() - t0, 1)

    with open(out / "products.json", "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, separators=(",", ":"))
    with open(out / "products.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow([c[1] for c in COLUMNS])
        for it in items:
            w.writerow([it[c[0]] for c in COLUMNS])
    save_excel(items, out / "products.xlsx")

    meta = {
        "source": BASE,
        "items": len(items),
        "categories": len({it["category"] for it in items}),
        "pages": len(links) // 20,
        "errors": len(errors),
        "seconds": took,
        "finished_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }
    with open(out / "meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print(json.dumps(meta, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
