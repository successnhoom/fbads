import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { MetaApiError } from "@/lib/meta/client";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(e: unknown, status = 500) {
  const err = e as Error;
  let message = err?.message || "เกิดข้อผิดพลาด";
  if (e instanceof ZodError) {
    message = `ค่าที่กรอกไม่ถูกต้อง: ${e.issues.map((i) => `${i.path.join(".") || "ข้อมูล"} – ${i.message}`).join(", ")}`;
    status = 400;
  }
  if (e instanceof MetaApiError) {
    message = `Meta API: ${e.userMessage || e.message}${e.code ? ` (code ${e.code})` : ""}`;
    if (e.code === 190) message += " – token หมดอายุหรือไม่ถูกต้อง กรุณาเชื่อมต่อใหม่";
    if (e.subcode === 1487225) message += " – ad set นี้ถูกปรับงบครบ 4 ครั้งใน 1 ชั่วโมงแล้ว รอ 60 นาทีแล้วลองใหม่";
    if (e.subcode === 1487194) message += " – งบต่ำกว่าขั้นต่ำที่ Meta กำหนดสำหรับเป้าหมายนี้";
    if (e.code === 17 || e.code === 613 || e.code === 80004) message += " – เรียก Meta ถี่เกินโควตา หยุดพักสักครู่แล้วค่อยลองใหม่ (อย่ากดซ้ำ)";
    if (e.code === 10 || e.code === 200) message += " – token ไม่มีสิทธิ์เข้าถึงเพจหรือบัญชีโฆษณานี้";
    status = e.status >= 400 && e.status < 600 ? e.status : 502;
  }
  if (isSecurityHold(message)) {
    const cleaned = /ลบแคมเปญที่สร้างค้างไว้ให้แล้ว/.test(message) ? " (ลบแคมเปญที่สร้างค้างไว้ให้แล้ว ไม่เสียเงิน)" : "";
    message = `Meta ระงับการสร้างและแก้ไขโฆษณาจากระบบภายนอกของบัญชีนี้ชั่วคราวเพื่อความปลอดภัย${cleaned} โฆษณาเดิมยังวิ่งปกติ วิธีแก้: เปิด Ads Manager ในหน้าต่างไม่ระบุตัวตน ล็อกอินใหม่ กดแก้ไขชุดโฆษณาตัวใดก็ได้ แล้วมองหาปุ่ม "เริ่มการยืนยันตัวตน" (Start authentication) ทางขวา ถ้าไม่มีปุ่ม Meta มักปลดเองใน 2-5 วัน ระหว่างนี้สร้างโฆษณาใน Ads Manager โดยตรงได้ และอย่ากดสร้างซ้ำหลายครั้ง`;
    status = 403;
  }
  if (/^ยิงโฆษณานี้ไม่ได้ เพราะผิดกฎโฆษณา/.test(message)) status = 422;
  else if (err?.name !== "ZodError" && typeof (err as { status?: unknown })?.status === "number" && status === 500) {
    const s = (err as unknown as { status: number }).status;
    if (s >= 400 && s < 600) status = s;
  }
  console.error("[api]", err);
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Meta ล็อกการเขียนของบัญชีไว้จนกว่าเจ้าของจะยืนยันตัวตน (ข้อความจาก Pipeboard) */
export function isSecurityHold(message: string) {
  return /security hold|Meta Account Authentication/i.test(message);
}

/** ครอบ handler ให้จับ error เป็น JSON เสมอ */
export function handler<Ctx>(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      return fail(e);
    }
  };
}

export function requireCronAuth(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error("ยังไม่ได้ตั้งค่า CRON_SECRET");
  const url = new URL(req.url);
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || url.searchParams.get("secret");
  if (given !== secret) {
    const err = new Error("unauthorized");
    (err as Error & { status: number }).status = 401;
    throw err;
  }
}
