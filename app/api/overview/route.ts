import { handler, ok } from "@/lib/api";
import { requireAccount } from "@/lib/accounts";
import { getSnapshot } from "@/lib/snapshot-cache";

export const GET = handler(async (req) => {
  const sp = new URL(req.url).searchParams;
  const days = Math.min(90, Math.max(1, Number(sp.get("days") || 7)));
  const { account, client } = await requireAccount(sp.get("accountId"));
  // ข้อมูลถูกจำไว้ 15 นาทีเพื่อประหยัดโควตา ใส่ ?fresh=1 เพื่อดึงใหม่ทันที
  const { snapshot, cachedAt, fromCache } = await getSnapshot(account, client, days, { fresh: !!sp.get("fresh") });
  return ok({ account: { id: account.id, name: account.name, currency: account.currency }, snapshot, cachedAt, fromCache });
});
