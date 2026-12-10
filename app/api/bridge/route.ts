import { handler, ok } from "@/lib/api";
import { prisma, ensureSchema } from "@/lib/db";
import { getActiveAccount } from "@/lib/accounts";
import { bridgeInput, randomSlug } from "@/lib/bridge";

export const maxDuration = 60;

const LIST = { id: true, slug: true, title: true, price: true, targetUrl: true, pixelId: true, views: true, clicks: true, createdAt: true } as const;

/** รายการหน้าคั่นทั้งหมด */
export const GET = handler(async () => {
  await ensureSchema();
  const pages = await prisma.bridgePage.findMany({ orderBy: { createdAt: "desc" }, select: LIST });
  return ok({ pages });
});

/** สร้างหน้าคั่นใหม่ */
export const POST = handler(async (req) => {
  await ensureSchema();
  const input = bridgeInput.parse(await req.json());
  let slug = input.slug || randomSlug();
  if (input.slug) {
    if (await prisma.bridgePage.findUnique({ where: { slug } })) throw new Error("ชื่อลิงก์นี้ถูกใช้แล้ว ลองชื่ออื่น");
  } else {
    for (let i = 0; i < 5 && (await prisma.bridgePage.findUnique({ where: { slug } })); i++) slug = randomSlug(8);
  }
  const account = await getActiveAccount().catch(() => null);
  const page = await prisma.bridgePage.create({
    data: {
      slug,
      accountId: account?.id,
      title: input.title,
      description: input.description,
      price: input.price || null,
      targetUrl: input.targetUrl,
      pixelId: input.pixelId || null,
      buttonText: input.buttonText,
      imageData: input.imageData || null,
    },
    select: LIST,
  });
  return ok({ page });
});
