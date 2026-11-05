# ย้ายระบบขึ้นเซิร์ฟเวอร์ของเราเอง (แทน Vercel + Hugging Face)

เครื่องเดียวรันครบ 3 ส่วนด้วย Docker Compose:

| ส่วน | หน้าที่ |
|---|---|
| `caddy` | รับ HTTPS (ขอใบรับรองให้เองอัตโนมัติ) · เสิร์ฟภาพที่อัปโหลด |
| `frontend` | Next.js หน้าเว็บ + API routes (ไม่มีลิมิตเวลา 60 วินาทีแบบ Vercel) |
| `backend` | FastAPI + โมเดลจำแนก 3 ตัว (เปิดเฉพาะในเครื่อง ไม่เปิดสู่ภายนอก) |

ฐานข้อมูลยังใช้ **Supabase** เหมือนเดิม ไม่ต้องย้าย
ภาพที่ผู้ใช้อัปโหลดเก็บบนดิสก์ของเครื่อง และถูกลบทันทีที่ใช้เสร็จ (เลิกใช้ Vercel Blob)

---

## 1. เช่าเครื่อง

- ระบบปฏิบัติการ **Ubuntu 24.04** · **2 vCPU / RAM 4 GB** · ดิสก์ 30 GB ขึ้นไป · region **Singapore**
- เปิดพอร์ต **22** (SSH), **80** และ **443** (HTTP/HTTPS) ในไฟร์วอลล์ของผู้ให้บริการ
- ขอ **IP คงที่** (AWS = Elastic IP, Lightsail = Static IP, DigitalOcean ได้คงที่อยู่แล้ว)
  ไม่งั้นปิดเปิดเครื่องแล้ว IP เปลี่ยน โดเมนจะชี้ผิด

| ผู้ให้บริการ | เลือกอะไร |
|---|---|
| AWS EC2 | `t3.medium` · Security Group เปิด 22 (เฉพาะ IP ตัวเอง), 80, 443 · ผูก Elastic IP |
| AWS Lightsail | แผน 4 GB · แท็บ Networking เปิด 80, 443 · สร้าง Static IP |
| DigitalOcean | Droplet แบบ Basic 4 GB · Singapore |

## 2. โดเมน

- มีโดเมนแล้ว: สร้าง **A record** ชี้ไปที่ IP ของเครื่อง
- ยังไม่มี: ใช้ **sslip.io** ฟรี — เอา IP มาเปลี่ยนจุดเป็นขีด เช่น IP `13.250.10.20` → `13-250-10-20.sslip.io` (ไม่ต้องตั้งค่าอะไร)

ถ้าใช้ Cloudflare ให้ตั้งเป็น **DNS only (เมฆสีเทา)** — แบบ proxy จะตัดคำขอที่เกิน 100 วินาที

## 3. ติดตั้งครั้งแรก

```bash
ssh ubuntu@<IP>                        # DigitalOcean ใช้ root@<IP>

mkdir -p ~/app && cd ~/app
git clone https://github.com/Kitsakon-ai/culicoides-ai-front.git
git clone https://github.com/Kitsakon-ai/culicoides-ai-back.git
# ถ้า repo เป็น private: ใช้ GitHub token แทนรหัสผ่านตอน git ถาม

sudo bash ~/app/culicoides-ai-front/deploy/setup-server.sh
exit                                    # ออกแล้ว ssh เข้าใหม่ 1 ครั้ง (ให้สิทธิ์ docker มีผล)
```

```bash
ssh ubuntu@<IP>
cd ~/app/culicoides-ai-front/deploy
cp env.example .env
nano .env                               # ใส่ DOMAIN และคีย์ต่าง ๆ (ค่าเดียวกับ .env ในเครื่อง)

docker compose up -d --build            # ครั้งแรกใช้เวลาราว 10–20 นาที
docker compose logs -f                  # ดูสถานะ (Ctrl+C เพื่อออก ระบบยังรันต่อ)
```

เปิด `https://<DOMAIN>` แล้วลองอัปโหลดภาพ จำแนก และถามแชต

## 4. อัปเดตเมื่อแก้โค้ด

push โค้ดขึ้น GitHub ตามปกติ แล้วบนเซิร์ฟเวอร์:

```bash
bash ~/app/culicoides-ai-front/deploy/update.sh
```

## 5. หลังย้ายสำเร็จ — หยุดจ่ายเงินที่เดิม

1. **Vercel**: ลดแผนเป็น Hobby หรือลบโปรเจกต์ · ลบ Blob store ได้ (ไม่ได้ใช้แล้ว)
2. **Hugging Face**: pause หรือลบ Space
3. Supabase ไม่ต้องทำอะไร

## แก้ปัญหา

| อาการ | ตรวจ |
|---|---|
| เปิดเว็บไม่ได้ / ไม่มี HTTPS | พอร์ต 80, 443 เปิดหรือยัง · DNS ชี้ IP ถูกไหม · `docker compose logs caddy` |
| จำแนกภาพไม่ได้ | `docker compose logs backend` · `docker compose ps` ดูว่า backend เป็น healthy |
| ภาพในแชต/ภาพติดป้ายพัง | `DOMAIN` ใน `.env` ตรงกับที่เปิดเว็บจริงไหม (ผู้ให้บริการ AI ดึงภาพผ่านโดเมนนี้) |
| build ค้างหรือถูกตัด | RAM ไม่พอ — `free -h` ดูว่ามี swap 2 GB (setup-server.sh สร้างให้) |
| ดิสก์เต็ม | `docker system df` · `docker image prune -f` |

คำสั่งที่ใช้บ่อย: `docker compose ps` · `docker compose restart frontend` · `docker compose down` (หยุดทั้งหมด)
