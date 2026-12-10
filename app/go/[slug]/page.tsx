import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma, ensureSchema } from "@/lib/db";
import { OutButton } from "./out-button";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  await ensureSchema();
  return prisma.bridgePage.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, description: true, price: true, pixelId: true, buttonText: true, imageData: true } });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await load(slug).catch(() => null);
  if (!p) return { title: "ไม่พบหน้านี้" };
  return {
    title: p.title,
    description: p.description.slice(0, 160),
    robots: { index: false },
    openGraph: { title: p.title, description: p.description.slice(0, 160), images: p.imageData ? [`/go/${p.slug}/img`] : [] },
  };
}

export default async function BridgePublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) notFound();
  await prisma.bridgePage.update({ where: { id: p.id }, data: { views: { increment: 1 } } }).catch(() => null);

  const pixel = p.pixelId && /^\d{5,20}$/.test(p.pixelId) ? p.pixelId : null;
  const pixelCode = pixel
    ? `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');fbq('track','ViewContent',{content_name:${JSON.stringify(p.title).replace(/</g, "\\u003c")}});`
    : "";

  return (
    <div style={{ position: "fixed", inset: 0, overflowY: "auto", background: "#f5f5f7", color: "#1d1d1f", zIndex: 50 }}>
      {pixel && <script dangerouslySetInnerHTML={{ __html: pixelCode }} />}
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "16px 16px 40px" }}>
        <div style={{ background: "#fff", borderRadius: 20, overflow: "hidden", boxShadow: "0 4px 24px rgba(0,0,0,.08)" }}>
          {p.imageData && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/go/${p.slug}/img`} alt={p.title} style={{ display: "block", width: "100%", height: "auto" }} />
          )}
          <div style={{ padding: 20 }}>
            <h1 style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.35, margin: 0 }}>{p.title}</h1>
            {p.price && <div style={{ color: "#ee4d2d", fontSize: 26, fontWeight: 700, marginTop: 8 }}>{p.price}</div>}
            {p.description && <p style={{ whiteSpace: "pre-wrap", fontSize: 16, lineHeight: 1.7, color: "#444", margin: "14px 0 0" }}>{p.description}</p>}
            <div style={{ marginTop: 20 }}>
              <OutButton href={`/go/${p.slug}/out`} label={p.buttonText} name={p.title} />
            </div>
            <p style={{ fontSize: 12, color: "#888", marginTop: 12, textAlign: "center" }}>ราคาและโปรโมชันอาจเปลี่ยนแปลง โปรดตรวจสอบในหน้าร้านค้าอีกครั้ง</p>
          </div>
        </div>
        <p style={{ fontSize: 12, color: "#888", lineHeight: 1.6, marginTop: 16, textAlign: "center" }}>
          หน้านี้มีลิงก์พันธมิตร เราอาจได้รับค่าคอมมิชชันเมื่อคุณสั่งซื้อ โดยคุณไม่เสียค่าใช้จ่ายเพิ่ม
          {pixel && " · หน้านี้ใช้คุกกี้เพื่อวัดผลโฆษณา"}
        </p>
      </div>
    </div>
  );
}
