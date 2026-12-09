import { handler, ok } from "@/lib/api";
import { connectWithToken } from "@/lib/accounts";

/** เชื่อมต่อด้วย access token ตรง ๆ (System User token / long-lived token) */
export const POST = handler(async (req) => {
  const body = (await req.json().catch(() => ({}))) as { token?: string; provider?: "meta" | "pipeboard" };
  const provider = body.provider === "pipeboard" ? "pipeboard" : "meta";
  const token = body.token?.trim() || (provider === "pipeboard" ? process.env.PIPEBOARD_API_TOKEN : process.env.META_ACCESS_TOKEN);
  if (!token) throw new Error(provider === "pipeboard" ? "กรุณาใส่ Pipeboard API token" : "กรุณาใส่ access token หรือตั้งค่า META_ACCESS_TOKEN");
  const accounts = await connectWithToken(token, undefined, provider);
  return ok({ count: accounts.length, accounts: accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency })) });
});
