#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
下载 Natural Earth 10m 行政区(省/州/都道府县)数据，按国家拆分成
data/adm1/{ISO3}.json，供网站同源加载（GitHub Pages 直出，无需 VPN/CDN）。

用法（在项目根目录 旅记/ 下运行）：
    python3 tools/build-adm1.py

需要能访问 raw.githubusercontent.com（你的 VPN 环境即可）。
纯标准库，无需 pip 安装任何东西。
"""
import json, os, sys, ssl, time, urllib.request
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "data", "adm1")

# 完整版 10m 行政区（约 40MB，含日本/韩国/法国/台湾等全部国家）
SOURCES = [
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
    "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson",
    "https://media.githubusercontent.com/media/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
]

def _bar(done, total, extra=""):
    # 画一个 30 格进度条
    if total > 0:
        ratio = done / total
        filled = int(30 * ratio)
        bar = "█" * filled + "░" * (30 - filled)
        pct = f"{ratio*100:5.1f}%"
        size = f"{done/1048576:5.1f}/{total/1048576:.1f}MB"
    else:
        bar = "░" * 30
        pct = "  ?  "
        size = f"{done/1048576:5.1f}MB"
    sys.stdout.write(f"\r  [{bar}] {pct}  {size} {extra}")
    sys.stdout.flush()

def download():
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    for url in SOURCES:
        try:
            print(f"\n→ 正在下载：{url}")
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            t0 = time.time()
            with urllib.request.urlopen(req, timeout=120, context=ctx) as r:
                total = int(r.headers.get("Content-Length", 0))
                chunks, done, last = [], 0, 0
                while True:
                    buf = r.read(65536)
                    if not buf:
                        break
                    chunks.append(buf)
                    done += len(buf)
                    now = time.time()
                    if now - last > 0.1:          # 每 0.1s 刷新一次
                        spd = done / max(now - t0, 0.001) / 1048576
                        _bar(done, total, f"{spd:4.1f}MB/s")
                        last = now
                raw = b"".join(chunks)
            _bar(done, total or done, "完成")
            print(f"\n  ✓ 下载完成：{len(raw)/1048576:.1f} MB，用时 {time.time()-t0:.0f}s")
            return json.loads(raw)
        except Exception as e:
            print(f"\n  ✗ 失败：{e}")
    print("\n所有源都下载失败。请确认 VPN 已开启后重试。")
    sys.exit(1)

def main():
    gj = download()
    feats = gj.get("features", [])
    print(f"共 {len(feats)} 个行政区，开始按国家拆分…")

    by_country = defaultdict(list)
    for f in feats:
        p = f.get("properties", {}) or {}
        iso3 = p.get("adm0_a3") or p.get("iso_a3") or p.get("sov_a3")
        if not iso3 or iso3 == "-99":
            continue
        # 优先简体中文名(name_zh)，其次繁体，最后英文
        name = (p.get("name_zh") or p.get("name_zht")
                or p.get("name") or p.get("name_en") or p.get("gn_name") or "")
        name_en = p.get("name_en") or p.get("name") or ""
        lon, lat = p.get("longitude"), p.get("latitude")
        by_country[iso3].append({
            "type": "Feature",
            "properties": {
                "name": name,          # 显示用(中文优先)
                "name_en": name_en,    # 英文备用/搜索用
                "center": [lon, lat] if lon is not None and lat is not None else None,
            },
            "geometry": f.get("geometry"),
        })

    os.makedirs(OUT_DIR, exist_ok=True)
    total, n = 0, len(by_country)
    for iso3, features in sorted(by_country.items()):
        out = {"type": "FeatureCollection", "features": features}
        with open(os.path.join(OUT_DIR, f"{iso3}.json"), "w", encoding="utf-8") as fh:
            json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
        total += 1
        _bar(total, n, f"写入 {iso3}      ")

    print(f"\n✓ 完成：生成 {total} 个国家文件到 {OUT_DIR}")
    for iso3 in ["JPN", "KOR", "TWN", "FRA", "DEU", "GBR", "ITA", "ESP", "USA", "THA"]:
        feats = by_country.get(iso3, [])
        n = len(feats)
        flag = "✓" if n else "✗ 缺失!"
        sample = "、".join(x["properties"]["name"] for x in feats[:4])
        print(f"  {iso3}: {n} 个行政区 {flag}  例:{sample}")

if __name__ == "__main__":
    main()
