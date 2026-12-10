import { z } from "zod";

/** ขนาดรูปสูงสุดหลังย่อ (data URL) */
export const MAX_IMAGE_CHARS = 600_000;

export const bridgeInput = z.object({
  title: z.string().trim().min(3, "ใส่ชื่อสินค้าอย่างน้อย 3 ตัวอักษร").max(120),
  description: z.string().trim().max(1500).default(""),
  price: z.string().trim().max(40).optional(),
  targetUrl: z.string().trim().max(2000).refine(isSafeTarget, "ลิงก์ต้องขึ้นต้นด้วย https://"),
  pixelId: z.string().trim().regex(/^\d{5,20}$/, "รหัสพิกเซลต้องเป็นตัวเลข").optional().or(z.literal("")),
  buttonText: z.string().trim().min(2).max(60).default("ดูราคาล่าสุดใน Shopee"),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,40}$/, "ชื่อลิงก์ใช้ได้เฉพาะ a-z 0-9 และ - ยาว 3-40 ตัว").optional().or(z.literal("")),
  imageData: z.string().max(MAX_IMAGE_CHARS, "รูปใหญ่เกินไป").regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, "รูปไม่ถูกต้อง").optional().or(z.literal("")),
});
export type BridgeInput = z.infer<typeof bridgeInput>;

/** ปลายทางต้องเป็น https เท่านั้น (กัน javascript: และลิงก์แปลก ๆ) */
export function isSafeTarget(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !!u.hostname.includes(".");
  } catch {
    return false;
  }
}

export function randomSlug(len = 6): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function parseDataUrl(data: string): { mime: string; bytes: Buffer } | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(data);
  return m ? { mime: m[1], bytes: Buffer.from(m[2], "base64") } : null;
}

/** อัตราคนกดไปร้านค้า (%) */
export function clickRate(views: number, clicks: number): number {
  return views > 0 ? Math.round((clicks / views) * 1000) / 10 : 0;
}
