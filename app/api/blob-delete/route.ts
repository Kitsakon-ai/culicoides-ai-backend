import { NextResponse } from "next/server";
import { deleteUploads } from "@/lib/upload-storage";

export const runtime = "nodejs";

// ── ลบภาพที่อัปโหลดทันทีที่ใช้เสร็จ ────────────────────────────────
// ภาพมี URL สาธารณะแค่เพื่อให้ OpenAI/Claude ดึงไปดูระหว่างตอบ
// พอตอบเสร็จแล้วไฟล์นั้นไม่มีประโยชน์อีก ถ้าไม่ลบจะสะสมจนเต็มที่
// (Vercel Blob มีโควตา 1 GB และไม่มี TTL ในตัว · บนเซิร์ฟเวอร์เองก็กินดิสก์)
//
// ลบทันทีแบบนี้ทำให้พื้นที่ที่ใช้เท่ากับจำนวน request ที่วิ่งพร้อมกันเท่านั้น
// รับเฉพาะ URL ของที่เก็บเราเอง (Blob ของเรา หรือ /uploads/ ที่ชื่อไฟล์ตรงรูปแบบ) — ดู lib/upload-storage.ts

export async function POST(req: Request) {
  try {
    const { urls } = (await req.json()) as { urls?: unknown };
    if (!Array.isArray(urls) || urls.length === 0) {
      return NextResponse.json({ deleted: 0 });
    }
    const deleted = await deleteUploads(urls.filter((u): u is string => typeof u === "string"));
    return NextResponse.json({ deleted });
  } catch (error) {
    // ลบไม่สำเร็จไม่ควรทำให้ผู้ใช้เห็น error — ผลลัพธ์ที่เขาต้องการได้ไปแล้ว
    // อย่างแย่ที่สุดคือมีไฟล์ค้าง ซึ่งไม่กระทบการใช้งาน
    console.error("POST /api/blob-delete error:", error);
    return NextResponse.json({ deleted: 0 }, { status: 200 });
  }
}
