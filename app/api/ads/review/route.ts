import { handler, ok } from "@/lib/api";
import { requireAccount } from "@/lib/accounts";
import { getSnapshot } from "@/lib/snapshot-cache";
import { reviewAds } from "@/lib/automation/ad-review";

/** ตัดสินโฆษณารายชิ้น: ตัวไหนควรหยุด ตัวไหนควรต่อยอด (ใช้ข้อมูลชุดเดียวกับแดชบอร์ด) */
export const GET = handler(async (req) => {
  const sp = new URL(req.url).searchParams;
  const days = Math.min(30, Math.max(3, Number(sp.get("days") || 7)));
  const { account, client, settings } = await requireAccount(sp.get("accountId"));
  const { snapshot, cachedAt } = await getSnapshot(account, client, days);
  return ok({ reviews: reviewAds(snapshot.ads, { minSpend: settings.minSpendToJudge, targetCpa: settings.targetCpa }), cachedAt, currency: account.currency });
});
