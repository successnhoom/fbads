import { z } from "zod";
import { handler, ok } from "@/lib/api";
import { invalidateSnapshots } from "@/lib/snapshot-cache";
import { requireAccount } from "@/lib/accounts";
import { BoostPlanSchema, BoostRequestSchema, launchBoost, STRATEGIES } from "@/lib/ai/boost";
import { prisma } from "@/lib/db";

export const maxDuration = 60;

const Schema = z.object({ request: BoostRequestSchema, plan: BoostPlanSchema, status: z.enum(["ACTIVE", "PAUSED"]).default("PAUSED") });

export const POST = handler(async (req) => {
  const body = Schema.parse(await req.json());
  const { account, client } = await requireAccount(body.request.accountId);
  const result = await launchBoost(client, { accountId: account.id, currency: account.currency, req: body.request, plan: body.plan, status: body.status });
  await prisma.actionLog.create({
    data: {
      accountId: account.id,
      entityType: "campaign",
      entityId: result.campaignId,
      entityName: body.plan.campaignName,
      actionType: "create",
      afterJson: JSON.stringify({ ...result, postId: body.request.postId, dailyBudget: body.request.dailyBudget, days: body.request.days, strategy: body.plan.strategy }),
      reason: `ยิงแอดจากโพสต์: ${STRATEGIES[body.plan.strategy].label} – ${body.request.goal}`.slice(0, 500),
      status: "applied",
      appliedAt: new Date(),
    },
  });
  await invalidateSnapshots(account.id);
  return ok(result);
});
