# ── Next.js (หน้าเว็บ + API routes) สำหรับรันบนเซิร์ฟเวอร์ของเราเอง ─────────────
# ใช้คู่กับ deploy/docker-compose.yml · บน Vercel ไม่ได้ใช้ไฟล์นี้
#
# ใช้ `next start` กับ node_modules ครบชุด แทนโหมด standalone เพราะมีไฟล์ที่อ่านจากดิสก์ตอนรัน
# (ฟอนต์ไทยใน data/fonts, ไฟล์ .afm ของ pdfkit, engine ของ Prisma) ถ้าโหมด standalone
# คัดไฟล์ไม่ครบจะพังเฉพาะฟีเจอร์นั้นแบบเงียบ ๆ — image ใหญ่ขึ้นแต่ไม่มีไฟล์หาย
FROM node:22-bookworm-slim

# Prisma engine ต้องใช้ openssl
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ติดตั้งก่อนคัดลอกโค้ด — แก้โค้ดแล้ว build ใหม่จะไม่ต้องลง package ซ้ำ
# (postinstall ของ @prisma/client รัน prisma generate จึงต้องมี schema กับ config ก่อน)
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN npm run build

# SELF_HOSTED=1 → ปิดการบีบอัดของ Next.js (ดู next.config.ts) ให้แชตไหลออกทีละคำได้
# Caddy เป็นตัวบีบอัดหน้าเว็บแทน
ENV NODE_ENV=production SELF_HOSTED=1 HOSTNAME=0.0.0.0 PORT=3000 UPLOAD_DIR=/data/uploads

# รันด้วยผู้ใช้ node (ไม่ใช่ root) — เปิดสิทธิ์เขียนเฉพาะแคชของ Next กับที่เก็บภาพ
RUN mkdir -p /data/uploads && chown -R node:node /app/.next /data/uploads
USER node

EXPOSE 3000
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
