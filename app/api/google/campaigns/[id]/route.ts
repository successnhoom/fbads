import { z } from "zod";
import { handler, ok } from "@/lib/api";
import { googleClient } from "@/lib/google/client";

const Schema = z.object({ status: z.enum(["ENABLED", "PAUSED"]).optional(), dailyBudget: z.number().positive().max(100000).optional() });

/** หยุด เปิด หรือปรับงบแคมเปญ Google Ads */
export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[\w-]{1,30}$/.test(id)) throw new Error("รหัสแคมเปญไม่ถูกต้อง");
  const body = Schema.parse(await req.json());
  const { client, customer } = await googleClient();
  if (body.dailyBudget) await client.setCampaignBudget(customer.id, id, body.dailyBudget);
  if (body.status) await client.setCampaignStatus(customer.id, id, body.status);
  return ok({ id, ...body });
});
