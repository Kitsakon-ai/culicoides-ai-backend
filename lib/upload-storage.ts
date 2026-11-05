import { randomUUID } from "node:crypto";
import { mkdir, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

// ── ที่เก็บภาพที่ผู้ใช้อัปโหลด ─────────────────────────────────────────
// ภาพต้องมี URL สาธารณะให้ OpenAI/Claude/Gemini ดึงไปดูระหว่างตอบ และถูกลบทันทีที่ใช้เสร็จ
//
//   มี BLOB_READ_WRITE_TOKEN  → Vercel Blob (ตอน deploy บน Vercel)
//   ไม่มี                     → เขียนลงดิสก์ที่ UPLOAD_DIR แล้วให้ Caddy เสิร์ฟที่ /uploads/<ไฟล์>
//                              (ตอนรันบนเซิร์ฟเวอร์ของเราเอง — ดู deploy/README.md)

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
const BLOB_HOST = ".public.blob.vercel-storage.com";
// ไฟล์ที่ลบไม่ทัน (ผู้ใช้ปิดแท็บกลางทาง) จะถูกกวาดทิ้งเมื่ออายุเกินนี้
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
// ชื่อไฟล์ที่เราสร้างเองเท่านั้น — กันการส่ง "../" มาให้ลบไฟล์อื่น
const SAFE_NAME = /^[0-9a-f-]{36}-[\w.-]{1,120}$/;

// URL สาธารณะของเว็บ: ตั้งใน PUBLIC_BASE_URL ได้ ไม่ตั้งจะอ่านจาก header ที่ Caddy ส่งต่อมา
function publicBase(req: Request): string {
  const env = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, "");
  if (env) return env;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function saveUpload(
  req: Request,
  name: string,
  body: Buffer,
  contentType: string
): Promise<{ url: string; pathname: string }> {
  if (useBlob()) {
    const { put } = await import("@vercel/blob");
    const blob = await put(`${Date.now()}-${name}`, body, { access: "public", addRandomSuffix: true, contentType });
    return { url: blob.url, pathname: blob.pathname };
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  const safe = name.replace(/[^\w.-]+/g, "_").slice(-120) || "image";
  const file = `${randomUUID()}-${safe}`;
  await writeFile(path.join(UPLOAD_DIR, file), body);
  void sweepOldUploads();
  return { url: `${publicBase(req)}/uploads/${file}`, pathname: file };
}

export async function deleteUploads(urls: string[]): Promise<number> {
  if (useBlob()) {
    const safe = urls.filter((u) => u.includes(BLOB_HOST));
    if (!safe.length) return 0;
    const { del } = await import("@vercel/blob");
    await del(safe);
    return safe.length;
  }

  let n = 0;
  for (const u of urls) {
    let name: string;
    try {
      const { pathname } = new URL(u);
      if (!pathname.startsWith("/uploads/")) continue;
      name = decodeURIComponent(pathname.slice("/uploads/".length));
    } catch {
      continue;
    }
    if (!SAFE_NAME.test(name)) continue;
    try {
      await unlink(path.join(UPLOAD_DIR, name));
      n++;
    } catch {
      // ไม่มีไฟล์แล้วก็ถือว่าลบสำเร็จ
    }
  }
  return n;
}

// กวาดไฟล์ค้าง — เรียกแบบไม่รอผลทุกครั้งที่มีอัปโหลด ไม่ต้องพึ่ง cron
async function sweepOldUploads(): Promise<void> {
  try {
    const now = Date.now();
    for (const name of await readdir(UPLOAD_DIR)) {
      if (!SAFE_NAME.test(name)) continue;
      const p = path.join(UPLOAD_DIR, name);
      if (now - (await stat(p)).mtimeMs > MAX_AGE_MS) await unlink(p).catch(() => {});
    }
  } catch (err) {
    console.error("sweepOldUploads failed:", err);
  }
}
