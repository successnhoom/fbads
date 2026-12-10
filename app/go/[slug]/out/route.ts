import { NextResponse } from "next/server";
import { prisma, ensureSchema } from "@/lib/db";
import { isSafeTarget } from "@/lib/bridge";

export const dynamic = "force-dynamic";

/** นับคลิกแล้วส่งต่อไปร้านค้าปลายทาง */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  await ensureSchema();
  const page = await prisma.bridgePage.findUnique({ where: { slug }, select: { id: true, targetUrl: true } });
  if (!page || !isSafeTarget(page.targetUrl)) return NextResponse.redirect(new URL("/go/" + encodeURIComponent(slug), req.url));
  await prisma.bridgePage.update({ where: { id: page.id }, data: { clicks: { increment: 1 } } }).catch(() => null);
  return NextResponse.redirect(page.targetUrl, { status: 302, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });
}
