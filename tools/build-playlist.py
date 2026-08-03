#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
扫描 music/ 目录下的音频文件，生成 music/playlist.json。
以后往 music/ 里加歌后，重跑一次即可：
    python3 tools/build-playlist.py
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MUSIC_DIR = os.path.join(ROOT, "music")
EXTS = (".mp3", ".m4a", ".ogg", ".wav", ".flac", ".aac")

def main():
    files = []
    for fn in sorted(os.listdir(MUSIC_DIR)):
        if fn.lower().endswith(EXTS):
            # 文件名形如「歌手 - 曲名.mp3」，拆出显示用标题
            stem = os.path.splitext(fn)[0]
            if " - " in stem:
                artist, title = stem.split(" - ", 1)
            else:
                artist, title = "", stem
            files.append({"file": fn, "title": title.strip(), "artist": artist.strip()})

    out = os.path.join(MUSIC_DIR, "playlist.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(files, fh, ensure_ascii=False, indent=2)

    print(f"✓ 生成 {out}，共 {len(files)} 首：")
    for x in files:
        who = f"{x['artist']} - " if x["artist"] else ""
        print(f"  · {who}{x['title']}")

if __name__ == "__main__":
    main()
