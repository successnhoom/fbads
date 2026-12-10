import { handler, ok } from "@/lib/api";
import { requireAccount } from "@/lib/accounts";

/** โพสต์ล่าสุดของเพจ สำหรับเลือกมายิงแอด */
export const GET = handler(async (req) => {
  const sp = new URL(req.url).searchParams;
  const { account, client } = await requireAccount(sp.get("accountId"));
  const pageId = sp.get("pageId") || account.pageId;
  if (!pageId) throw new Error("กรุณาเลือกเพจก่อน");
  const posts = await client.pagePosts(pageId, account.id, 30);
  return ok({ pageId, posts });
});
