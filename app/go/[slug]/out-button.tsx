"use client";

/** ปุ่มไปร้านค้า: ส่งเหตุการณ์ให้พิกเซลก่อน แล้วค่อยพาไปปลายทาง */
export function OutButton({ href, label, name }: { href: string; label: string; name: string }) {
  const go = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const fbq = (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq;
    if (!fbq) return;
    e.preventDefault();
    try { fbq("track", "Lead", { content_name: name }); } catch { /* ไม่ให้พิกเซลขวางการไปร้านค้า */ }
    setTimeout(() => { window.location.href = href; }, 300);
  };
  return (
    <a href={href} onClick={go} rel="nofollow sponsored" style={{ display: "block", background: "#ee4d2d", color: "#fff", textAlign: "center", padding: "16px 20px", borderRadius: 14, fontSize: 18, fontWeight: 700, textDecoration: "none", boxShadow: "0 8px 20px rgba(238,77,45,.35)" }}>
      {label}
    </a>
  );
}
