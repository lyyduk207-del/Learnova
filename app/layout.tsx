import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { ErrorReporter } from "@/components/monitoring/ErrorReporter";

export const metadata: Metadata = {
  title: { default: "EDUVERSE – Học tập & quản lý tri thức", template: "%s · EDUVERSE" },
  description:
    "EDUVERSE là nền tảng giáo dục và quản lý tri thức: thư viện tài liệu, khóa học, ngân hàng đề thi, thi trực tuyến, trợ lý AI và cộng đồng.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon.svg", apple: "/icons/icon.svg" },
  appleWebApp: { capable: true, title: "EDUVERSE", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f8e5e9",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Bắt buộc render động: nonce của CSP chỉ gắn được khi có request (trang tĩnh build sẵn không có nonce).
  await connection();
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <ServiceWorkerRegister />
        <ErrorReporter />
      </body>
    </html>
  );
}
