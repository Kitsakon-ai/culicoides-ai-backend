#!/usr/bin/env bash
# ดึงโค้ดล่าสุดของทั้งสอง repo แล้ว build + เปิดใหม่ — รันจากโฟลเดอร์ไหนก็ได้:  bash update.sh
set -euo pipefail
cd "$(dirname "$0")"

git -C .. pull --ff-only
git -C ../../culicoides-ai-back pull --ff-only

docker compose up -d --build
docker image prune -f   # ลบ image รุ่นเก่าที่ไม่ใช้แล้ว กันดิสก์เต็ม
docker compose ps
