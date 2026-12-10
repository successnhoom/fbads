import { handler, ok } from "@/lib/api";
import { prisma, ensureSchema } from "@/lib/db";

/** ลบหน้าคั่น */
export const DELETE = handler<{ params: Promise<{ id: string }> }>(async (_req, ctx) => {
  await ensureSchema();
  const { id } = await ctx.params;
  await prisma.bridgePage.delete({ where: { id } });
  return ok({ id });
});
