import { handler, ok } from "@/lib/api";
import { generateCreatives } from "@/lib/ai/creative";

// เพดานของ Vercel แผน Hobby คือ 60 วินาที (เปิด Fluid Compute หรือแผน Pro แล้วค่อยเพิ่มได้)
export const maxDuration = 60;

export const POST = handler(async (req) => {
  const body = await req.json();
  if (!body.product) throw new Error("กรุณาระบุสินค้า/บริการ");
  return ok(await generateCreatives(body));
});
