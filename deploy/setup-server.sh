#!/usr/bin/env bash
# เตรียมเซิร์ฟเวอร์ Ubuntu ใหม่ (22.04/24.04) ครั้งแรก — รันด้วย sudo:  sudo bash setup-server.sh
set -euo pipefail

# 1) Docker + docker compose
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
if [ -n "${SUDO_USER:-}" ]; then
  usermod -aG docker "$SUDO_USER"   # ให้ใช้ docker ได้โดยไม่ต้อง sudo (มีผลหลัง login ใหม่)
fi

# 2) swap 2 GB — ตอน build Next.js บนเครื่อง RAM 4 GB จะได้ไม่ถูกตัดเพราะ RAM หมด
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# 3) ไฟร์วอลล์ในเครื่อง: SSH, HTTP, HTTPS
#    (ไฟร์วอลล์ฝั่งผู้ให้บริการ เช่น Security Group ของ AWS ต้องเปิดพอร์ตเดียวกันด้วย)
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw allow 443/udp
  ufw --force enable
fi

echo "เสร็จ — logout แล้ว login ใหม่ 1 ครั้ง จากนั้นทำขั้นต่อไปใน deploy/README.md"
