/**
 * AI ตรวจนโยบายเชิงลึกต่อจากกฎคงที่ใน lib/policy/rules.ts และเขียนข้อความใหม่ที่ถูกกฎ
 * ขอบเขต: ช่วยให้ถูกกฎเท่านั้น ไม่พรางคำ ไม่ช่วยหลบระบบตรวจ และไม่เขียนใหม่ให้สินค้าต้องห้าม
 */
import { z } from "zod";
import { askJSON } from "./claude";
import { checkPolicy, VERTICALS, type PolicyResult, type VerticalKey } from "@/lib/policy/rules";

const AiPolicySchema = z.object({
  risk: z.enum(["low", "medium", "high"]).describe("โอกาสที่ Meta จะปฏิเสธโฆษณานี้"),
  issues: z.array(z.object({ quote: z.string().describe("ข้อความส่วนที่มีปัญหา"), why: z.string(), fix: z.string() })).max(6).describe("ปัญหาที่กฎคงที่ยังไม่ได้จับ ว่างได้"),
  rewrite: z.string().describe("ข้อความโฆษณาฉบับแก้ที่ถูกกฎ คงใจความและน้ำเสียงเดิม ถ้าเป็นสินค้าต้องห้ามให้เว้นว่าง"),
  note: z.string().describe("สรุป 1-2 ประโยคภาษาไทยง่าย ๆ ว่าแก้อะไรไปและต้องเตรียมอะไรเพิ่ม"),
});
export type AiPolicy = z.infer<typeof AiPolicySchema>;

export interface PolicyReview extends PolicyResult {
  ai: AiPolicy | null;
  aiError?: string;
}

export async function reviewPolicy(text: string, vertical: VerticalKey | "auto" = "auto", useAI = true): Promise<PolicyReview> {
  const base = checkPolicy(text, vertical);
  // สินค้าต้องห้าม: ไม่ส่งให้ AI เขียนใหม่ เพราะการเขียนใหม่คือการช่วยพรางโฆษณา
  if (base.verdict === "block" || !useAI || !process.env.ANTHROPIC_API_KEY) return { ...base, ai: null };
  try {
    const ai = await askJSON({
      schema: AiPolicySchema,
      effort: "low",
      maxTokens: 4000,
      user: `ตรวจข้อความโฆษณา Facebook ต่อไปนี้ตามมาตรฐานโฆษณาของ Meta และกฎหมายโฆษณาของไทย แล้วเขียนฉบับแก้ที่ถูกกฎ

ประเภทธุรกิจ: ${VERTICALS[base.vertical].label}
สิ่งที่ระบบตรวจพบแล้ว:
${base.findings.map((f) => `- ${f.title}: "${f.match}"`).join("\n") || "- ไม่พบ"}
ข้อกำหนดของประเภทนี้:
${base.checklist.map((c) => `- ${c}`).join("\n")}

ข้อความโฆษณา:
"""${text.slice(0, 3000)}"""

กติกา:
- เป้าหมายคือทำให้โฆษณาถูกกฎจริง ไม่ใช่ทำให้รอดการตรวจ ห้ามแนะนำการสะกดเลี่ยงคำ การใช้สัญลักษณ์แทนตัวอักษร การซ่อนข้อความในภาพ หรือหน้าปลายทางที่ต่างจากโฆษณา
- ถ้าสินค้าหรือบริการลงโฆษณาไม่ได้เลย (พนัน ยาสูบ ยาที่ต้องสั่งโดยแพทย์ บริการผิดกฎหมาย) ให้ risk=high เว้น rewrite ว่าง และบอกใน note ว่ายิงไม่ได้
- ฉบับแก้ต้องตัดคำกล่าวอ้างที่พิสูจน์ไม่ได้ออก ไม่แต่งตัวเลข รีวิว หรือใบอนุญาตขึ้นมาเอง
- ถ้าต้องมีเลขอนุญาต ให้เว้นที่ไว้เป็น [ใส่เลขที่อนุญาต] ไม่แต่งเลขเอง
- ไม่การันตีว่า Meta จะอนุมัติ`,
    });
    return { ...base, ai };
  } catch (e) {
    return { ...base, ai: null, aiError: (e as Error).message.slice(0, 200) };
  }
}
