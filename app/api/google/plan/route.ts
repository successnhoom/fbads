import { handler, ok } from "@/lib/api";
import { googleClient } from "@/lib/google/client";
import { GPlanRequestSchema, planGoogleSearch } from "@/lib/google/plan";

export const maxDuration = 60;

export const POST = handler(async (req) => {
  const body = GPlanRequestSchema.parse(await req.json());
  const { client, customer } = await googleClient();
  const plan = await planGoogleSearch(client, customer.id, body, { currency: customer.currency });
  return ok({ plan, request: body });
});
