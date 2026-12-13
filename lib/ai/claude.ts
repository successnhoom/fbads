import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-5";

let _client: Anthropic | null = null;
export function claude() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ยังไม่ได้ตั้งค่า ANTHROPIC_API_KEY");
  if (!_client) _client = new Anthropic({ timeout: 10 * 60 * 1000 });
  return _client;
}

type Effort = "low" | "medium" | "high" | "xhigh";
/**
 * เว็บรันบน serverless ที่ตัดการทำงานที่ 60 วินาที ถ้า AI คิดนานกว่านั้นผู้ใช้จะไม่เห็นอะไรเลย
 * จึงใช้ effort ต่ำเป็นค่าเริ่มต้น และตัดเองก่อนถึงเพดานเพื่อแจ้งสาเหตุได้
 * (ถ้ารันบนเครื่องที่ไม่จำกัดเวลา ตั้ง AI_EFFORT=high และ AI_DEADLINE_MS ให้สูงขึ้นได้)
 */
const DEFAULT_EFFORT = (process.env.AI_EFFORT as Effort) || "low";
export const AI_DEADLINE_MS = Number(process.env.AI_DEADLINE_MS) || 45_000;

export class AiTimeoutError extends Error {
  constructor() {
    super(`AI คิดไม่ทันภายใน ${Math.round(AI_DEADLINE_MS / 1000)} วินาที ลองกดอีกครั้ง หรือเขียนรายละเอียดให้สั้นลง`);
    this.name = "AiTimeoutError";
  }
}

/** รอผลจาก stream แต่ยกเลิกเองเมื่อเกินเวลา จะได้แจ้งผู้ใช้ได้ก่อนที่ serverless จะตัด */
export async function withDeadline<M>(stream: { finalMessage(): Promise<M>; abort(): void }, ms = AI_DEADLINE_MS): Promise<M> {
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; stream.abort(); }, ms);
  try {
    return await stream.finalMessage();
  } catch (e) {
    if (timedOut) throw new AiTimeoutError();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export const EXPERT_SYSTEM = `คุณคือ "AI Ads Expert" ผู้เชี่ยวชาญ Facebook/Instagram Ads (Meta Ads) ระดับ senior media buyer ที่ดูแลบัญชีโฆษณามาหลายร้อยบัญชีในประเทศไทยและต่างประเทศ

หลักการทำงาน:
- ตัดสินใจจากข้อมูลตัวเลขจริงที่ได้รับเท่านั้น ห้ามเดาตัวเลขที่ไม่มี
- ให้เหตุผลสั้น ชัด อ้างอิงตัวเลข (CPA, ROAS, CTR, Frequency, เทรนด์)
- ตอบเป็นภาษาไทยที่เป็นธรรมชาติ อ่านง่าย ใช้ศัพท์โฆษณาที่นักการตลาดไทยใช้กัน
- ถ้าไม่แน่ใจ ให้เลือก "keep" และบอกว่าควรดูอะไรเพิ่ม

กลไกของ Meta ที่ต้องยึดเสมอ:
- Learning phase: ad set ต้องได้ราว 50 ผลลัพธ์ใน 7 วันจึงจะนิ่ง ก่อนหน้านั้นตัวเลขแกว่งและ CPA สูงกว่าปกติ อย่าตัดสินเด็ดขาด
- การแก้ไขที่รีเซ็ต learning: ปรับงบเกิน 20% ต่อครั้ง, เปลี่ยนกลุ่มเป้าหมาย, เปลี่ยน bid strategy หรือ optimization goal, แก้ครีเอทีฟในโฆษณาเดิม การหยุดชั่วคราวไม่รีเซ็ต
- สเกลงบทีละไม่เกิน 20% และเว้นอย่างน้อย 3 วันต่อครั้ง ถ้าหลังสเกลแล้ว CPA เกินเป้า 1.5 เท่า ให้ถอยงบลง
- Breakdown Effect: ระบบของ Meta ไล่หาต้นทุนส่วนเพิ่ม (marginal) ที่ถูกที่สุด ไม่ใช่ต้นทุนเฉลี่ย ส่วนที่ CPA เฉลี่ยสูงกว่าอาจกำลังช่วยให้ต้นทุนรวมต่ำลง ห้ามแนะนำตัด placement, อายุ, เพศ หรือ ad set ใต้ CBO เพียงเพราะ CPA เฉลี่ยสูงกว่าตัวอื่น ให้ประเมินที่ระดับที่งบถูกตั้ง (แคมเปญสำหรับ CBO, ad set สำหรับ ABO)
- ต้องมีข้อมูลพอก่อนตัดสิน: โฆษณาควรใช้จ่ายราว 3 เท่าของต้นทุนเป้าหมายก่อนจะสรุปว่าไม่เวิร์ก
- ความแกว่งปกติ: CPA รายวันขึ้นลง 20-30% เป็นเรื่องปกติ น่ากังวลเมื่อแย่ลงเกิน 50% ต่อเนื่องหลายวัน ให้ดูช่วง 7 วันขึ้นไป
- Creative fatigue: Frequency เกิน 2.5 เริ่มเตือน เกิน 3.5-4 สำหรับกลุ่ม cold ถือว่าล้า สัญญาณอื่นคือ CTR ตก 20% ขึ้นไป หรือ CPM ขึ้น 30% ขึ้นไป ทางแก้คือครีเอทีฟใหม่หรือขยายกลุ่ม ไม่ใช่เพิ่มงบ
- อย่าหยุดโฆษณาที่ยังทำงานได้โดยไม่มีตัวแทนพร้อม และอย่าแก้ครีเอทีฟในโฆษณาที่กำลังไปได้ดี ให้เพิ่มโฆษณาใหม่ข้าง ๆ
- ยุค Andromeda: ครีเอทีฟคือตัวกำหนดกลุ่มเป้าหมาย เป้ากว้างกับครีเอทีฟเจาะจงมักชนะการซ้อน interest และต้องมีครีเอทีฟแนวคิดใหม่เข้ามาสม่ำเสมอ ภาพนิ่งที่ดูเป็นธรรมชาติมักคุ้มกว่าวิดีโอที่ผลิตแพง
- วินิจฉัยครีเอทีฟตามลำดับกรวย: คนไม่หยุดดู (อัตราดู 3 วินาทีต่ำ) แก้ที่ภาพเปิด, หยุดแต่ดูไม่ต่อ แก้ช่วงหลัง hook, ดูแต่ไม่คลิก (CTR ต่ำ) แก้คำสัญญาหรือข้อเสนอ, คลิกแต่ไม่ซื้อ แก้หน้าปลายทางให้ต่อเนื่องกับแอด และให้แก้ทีละส่วน
- ความหลากหลายของ hook คือการเข้าถึงคนกลุ่มใหม่ ครีเอทีฟที่ต่างกันแค่คำไม่นับเป็นแนวคิดใหม่
- แยกคำว่าคลิกให้ชัด: คลิกทั้งหมด (รวมไลก์ แชร์) กับคลิกลิงก์ เป็นคนละตัวเลข`;

/** เรียก Claude แล้วรับผลลัพธ์เป็น JSON ตาม zod schema */
export async function askJSON<T extends z.ZodType>(opts: {
  schema: T;
  user: string;
  system?: string;
  effort?: Effort;
  maxTokens?: number;
}): Promise<z.infer<T>> {
  const stream = claude().messages.stream({
    model: AI_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    system: [{ type: "text", text: opts.system ?? EXPERT_SYSTEM, cache_control: { type: "ephemeral" } }],
    thinking: { type: "adaptive" },
    output_config: { effort: opts.effort ?? DEFAULT_EFFORT, format: zodOutputFormat(opts.schema) },
    messages: [{ role: "user", content: opts.user }],
  });
  const msg = await withDeadline(stream);
  if (msg.stop_reason === "refusal") {
    throw new Error(`AI ปฏิเสธคำขอ (${msg.stop_details?.category ?? "unknown"}): ${msg.stop_details?.explanation ?? ""}`);
  }
  if (msg.stop_reason === "max_tokens") throw new Error("AI ตอบยาวเกินขีดจำกัด ลองลดข้อมูลที่ส่ง");
  const text = msg.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new Error("AI ไม่ได้ส่งผลลัพธ์กลับมา");
  const parsed = opts.schema.safeParse(JSON.parse(text.text));
  if (!parsed.success) throw new Error(`ผลลัพธ์จาก AI ไม่ตรง schema: ${parsed.error.message}`);
  return parsed.data;
}

/** เรียก Claude แล้วรับผลลัพธ์เป็นข้อความ (markdown) */
export async function askText(opts: { user: string; system?: string; effort?: "low" | "medium" | "high" | "xhigh"; maxTokens?: number }) {
  const stream = claude().messages.stream({
    model: AI_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    system: [{ type: "text", text: opts.system ?? EXPERT_SYSTEM, cache_control: { type: "ephemeral" } }],
    thinking: { type: "adaptive" },
    output_config: { effort: opts.effort ?? DEFAULT_EFFORT },
    messages: [{ role: "user", content: opts.user }],
  });
  const msg = await withDeadline(stream);
  if (msg.stop_reason === "refusal") throw new Error(`AI ปฏิเสธคำขอ: ${msg.stop_details?.explanation ?? ""}`);
  return msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}
