import { z } from "zod";
import { handler, ok } from "@/lib/api";
import { googleClient } from "@/lib/google/client";
import { GPlanRequestSchema, GPlanSchema, googlePolicy, toCampaignInput } from "@/lib/google/plan";

export const maxDuration = 60;

const Schema = z.object({ request: GPlanRequestSchema, plan: GPlanSchema, status: z.enum(["ENABLED", "PAUSED"]).default("PAUSED") });

export const POST = handler(async (req) => {
  const body = Schema.parse(await req.json());
  // ตรวจกฎซ้ำที่ฝั่งเซิร์ฟเวอร์กับข้อความสุดท้ายที่ผู้ใช้แก้แล้ว
  const blocks = googlePolicy(body.plan).findings.filter((f) => f.severity === "block");
  if (blocks.length) throw new Error(`ยิงโฆษณานี้ไม่ได้ เพราะผิดกฎโฆษณา: ${blocks.map((f) => `${f.title} ("${f.match}")`).join(", ")} ระบบจึงไม่สร้างโฆษณาให้ และไม่มีการตัดเงิน`);
  const { client, customer } = await googleClient();
  const result = await client.createSearchCampaign(customer.id, toCampaignInput(body.request, body.plan, body.status));
  return ok({ ...result, customerId: customer.id });
});
