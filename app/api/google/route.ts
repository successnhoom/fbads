import { handler, ok } from "@/lib/api";
import { googleClient } from "@/lib/google/client";

export const maxDuration = 60;
const RANGES = ["TODAY", "LAST_7_DAYS", "LAST_30_DAYS"];

/** ภาพรวม Google Ads: บัญชี สถานะการชำระเงิน และแคมเปญพร้อมตัวเลข */
export const GET = handler(async (req) => {
  const range = new URL(req.url).searchParams.get("range") || "LAST_7_DAYS";
  const { client, customer } = await googleClient();
  const [billing, campaigns] = await Promise.all([client.billing(customer.id), client.campaigns(customer.id, RANGES.includes(range) ? range : "LAST_7_DAYS")]);
  return ok({ customer, billing, campaigns, range });
});
