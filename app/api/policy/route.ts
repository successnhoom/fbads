import { z } from "zod";
import { handler, ok } from "@/lib/api";
import { reviewPolicy } from "@/lib/ai/policy";

export const maxDuration = 60;

const Schema = z.object({
  text: z.string().min(3, "พิมพ์ข้อความโฆษณาก่อน").max(5000),
  vertical: z.enum(["auto", "general", "clinic", "health", "game", "finance", "restricted"]).default("auto"),
  useAI: z.boolean().default(true),
});

/** ตรวจข้อความโฆษณาตามกฎ Meta และกฎหมายโฆษณาไทย พร้อมฉบับแก้ที่ถูกกฎ */
export const POST = handler(async (req) => {
  const body = Schema.parse(await req.json());
  return ok(await reviewPolicy(body.text, body.vertical, body.useAI));
});
