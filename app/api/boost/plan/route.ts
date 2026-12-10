import { handler, ok } from "@/lib/api";
import { requireAccount } from "@/lib/accounts";
import { BoostRequestSchema, planBoost } from "@/lib/ai/boost";

// เพดานของ Vercel แผน Hobby คือ 60 วินาที
export const maxDuration = 60;

export const POST = handler(async (req) => {
  const body = BoostRequestSchema.parse(await req.json());
  const { account, client } = await requireAccount(body.accountId);
  const plan = await planBoost(client, body, { currency: account.currency, minDailyBudget: 40 });
  return ok({ plan, request: body });
});
