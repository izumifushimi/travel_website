#!/usr/bin/env bash
# 压缩图片：长边缩到 MAX_EDGE 以内，jpg 重编码为指定质量，png 保持格式只缩尺寸。
# 用法: tools/compress-images.sh <图片目录>
# 依赖 macOS 自带的 sips。原地修改，请确保图片已提交 git 以便回退。
set -euo pipefail

MAX_EDGE=2000
JPG_QUALITY=80

DIR="${1:-}"
if [[ -z "$DIR" || ! -d "$DIR" ]]; then
  echo "用法: $0 <图片目录>" >&2
  exit 1
fi

shopt -s nullglob nocaseglob
before_total=0
after_total=0

for f in "$DIR"/*.jpg "$DIR"/*.jpeg "$DIR"/*.png; do
  before=$(stat -f%z "$f")
  w=$(sips -g pixelWidth  "$f" | awk '/pixelWidth/{print $2}')
  h=$(sips -g pixelHeight "$f" | awk '/pixelHeight/{print $2}')
  long=$(( w > h ? w : h ))

  # 长边超限才缩放
  if (( long > MAX_EDGE )); then
    sips -Z "$MAX_EDGE" "$f" >/dev/null
  fi

  # jpg 额外重编码降质量（png 保持无损）
  ext=$(printf '%s' "${f##*.}" | tr '[:upper:]' '[:lower:]')
  case "$ext" in
    jpg|jpeg) sips -s format jpeg -s formatOptions "$JPG_QUALITY" "$f" >/dev/null ;;
  esac

  after=$(stat -f%z "$f")
  before_total=$((before_total + before))
  after_total=$((after_total + after))
  printf '%6dKB -> %6dKB  %s\n' "$((before/1024))" "$((after/1024))" "$(basename "$f")"
done

printf '\n合计: %dMB -> %dMB\n' "$((before_total/1024/1024))" "$((after_total/1024/1024))"
