import { prisma, ensureSchema } from "@/lib/db";
import { parseDataUrl } from "@/lib/bridge";

/** รูปสินค้าของหน้าคั่น */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  await ensureSchema();
  const page = await prisma.bridgePage.findUnique({ where: { slug }, select: { imageData: true } });
  const img = page?.imageData ? parseDataUrl(page.imageData) : null;
  if (!img) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(img.bytes), { headers: { "content-type": img.mime, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
}
