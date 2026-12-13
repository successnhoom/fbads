import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

export const metadata: Metadata = {
  title: "AI Ads Expert – Facebook Ads Autopilot",
  description: "ระบบ AI บริหารโฆษณา Facebook/Instagram อัตโนมัติ: หากลุ่มเป้าหมาย ปรับงบ เขียนแอด รายงานผล",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen">
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="min-w-0 flex-1 overflow-x-hidden p-4 pt-20 md:p-8 md:pt-8">{children}</main>
        </div>
        <Toaster richColors closeButton theme="dark" position="top-right" toastOptions={{ classNames: { error: "!items-start" } }} duration={6000} />
      </body>
    </html>
  );
}
