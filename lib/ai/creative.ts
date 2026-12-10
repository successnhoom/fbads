import { z } from "zod";
import { askJSON } from "./claude";

export const HOOK_MOVES = ["curiosity_gap", "bold_claim", "confession", "before_after", "pov", "question", "proof_first", "choice", "old_vs_new", "us_vs_them", "false_assumption"] as const;

export const CreativeVariantSchema = z.object({
  segment: z.string().describe("กลุ่มคนเฉพาะที่ตัวนี้พูดด้วย (แคบกว่ากลุ่มเป้าหมายรวม)"),
  motivation: z.string().describe("ความเจ็บปวด ความอยาก หรือข้อกังวลข้อเดียวของกลุ่มนี้ ในคำพูดแบบลูกค้า"),
  hook_move: z.enum(HOOK_MOVES).describe("รูปแบบการเปิด ห้ามซ้ำกันระหว่างแต่ละแบบ"),
  awareness: z.enum(["unaware", "problem_aware", "solution_aware", "product_aware"]).describe("ระดับการรับรู้ของคนอ่าน"),
  angle: z.string().describe("มุมการสื่อสารของตัวนี้ เช่น pain point / social proof / โปรโมชัน"),
  primary_text: z.string().describe("ข้อความหลัก (Primary text) 2-6 บรรทัด มี hook บรรทัดแรก"),
  headline: z.string().max(60).describe("พาดหัวสั้น ไม่เกิน 40 ตัวอักษร"),
  description: z.string().max(90).describe("คำอธิบายใต้พาดหัว"),
  call_to_action: z.enum(["SHOP_NOW", "LEARN_MORE", "SIGN_UP", "MESSAGE_PAGE", "CONTACT_US", "GET_OFFER", "BOOK_TRAVEL", "APPLY_NOW", "SUBSCRIBE", "ORDER_NOW"]),
  visual_direction: z.string().describe("แนะนำภาพ/วิดีโอที่ควรใช้ สั้น ๆ"),
});

const CreativeSetSchema = z.object({
  strategy: z.string().describe("สรุปกลยุทธ์ข้อความ 1-3 ประโยค"),
  variants: z.array(CreativeVariantSchema).min(3).max(6),
});
export type CreativeSet = z.infer<typeof CreativeSetSchema>;

export async function generateCreatives(p: {
  product: string;
  audience?: string;
  angle?: string;
  goal?: string;
  tone?: string;
  offer?: string;
  language?: string;
  count?: number;
}): Promise<CreativeSet> {
  return askJSON({
    schema: CreativeSetSchema,
    effort: "medium",
    user: `เขียนข้อความโฆษณา Meta Ads ${p.count ?? 4} แบบ ที่แตกต่างกันด้านมุมการสื่อสาร

สินค้า/บริการ: ${p.product}
กลุ่มเป้าหมาย: ${p.audience || "ทั่วไป"}
มุมหลักที่ต้องการ: ${p.angle || "ให้เลือกเอง"}
เป้าหมาย: ${p.goal || "ยอดขาย"}
ข้อเสนอ/โปรโมชัน: ${p.offer || "-"}
โทนเสียง: ${p.tone || "เป็นกันเอง น่าเชื่อถือ"}
ภาษา: ${p.language || "ไทย"}

วิธีคิด (ทำตามลำดับ):
1. แตกกลุ่มเป้าหมายเป็น segment ย่อยที่สถานการณ์ต่างกัน แล้วหา motivation ข้อเดียวของแต่ละกลุ่ม
2. แต่ละแบบต้องอยู่คนละช่องของตาราง segment x motivation ห้ามเขียนประโยคเดิมซ้ำด้วยคำใหม่
3. เลือก hook_move ไม่ซ้ำกัน: curiosity_gap (เว้นคำสำคัญให้อยากรู้ ต้องเฉลยในแอด), bold_claim (คำกล่าวที่เจาะจงและพิสูจน์ได้), confession (สารภาพจากประสบการณ์จริง), before_after, pov (สถานการณ์ที่เจาะจงมาก), question (คำถามที่ลูกค้าถามจริง), proof_first (เปิดด้วยหลักฐาน), choice (สองทางเลือกที่ลูกค้าชั่งใจจริง), old_vs_new, us_vs_them, false_assumption
4. เลือกข้อความตามระดับการรับรู้: คนยังไม่รู้จักปัญหาให้เปิดด้วยสถานการณ์ที่คุ้น คนรู้ปัญหาแล้วให้ชี้ทางออก คนรู้ทางออกแล้วให้บอกจุดต่าง คนรู้จักสินค้าแล้วให้ตอบข้อกังวลด้วยหลักฐาน

กติกา:
- บรรทัดแรกคือ hook ต้องจบใน 1 ประโยคและเห็นครบก่อนโดนตัด (ประมาณ 125 ตัวอักษรแรก)
- ห้ามแต่งตัวเลข รีวิว หรือคำรับรองที่ไม่ได้อยู่ในข้อมูลที่ให้มา ถ้าไม่มีหลักฐานให้ใช้รูปแบบที่ไม่ต้องอ้างตัวเลข
- ใช้ภาษาที่ลูกค้าพิมพ์ในคอมเมนต์หรือแชทจริง ไม่ใช้ภาษาโฆษณา เช่น "นวัตกรรมล้ำสมัย"
- ห้ามอ้างสรรพคุณเกินจริงหรือผิดนโยบาย Meta (ห้ามพูดถึงลักษณะส่วนบุคคลตรง ๆ เช่น "คุณอ้วนไหม")
- visual_direction ต้องเสริม hook ไม่ใช่พูดซ้ำข้อความ และควรดูเป็นธรรมชาติแบบโพสต์จริง ไม่ใช่ภาพโฆษณาขัดเงา
- ใช้อีโมจิพอประมาณ headline สั้น กระชับ`,
  });
}
