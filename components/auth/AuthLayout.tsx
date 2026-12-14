import Link from "next/link";
import { Mascot } from "@/components/ui/Mascot";
import { StatusBanner } from "@/components/ui/Card";
import { getSupabaseConfig } from "@/lib/supabase/env";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  notice,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
  notice?: string;
}) {
  const configured = getSupabaseConfig().configured;
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-pink px-4 py-10">
      <div className="pointer-events-none absolute -left-16 top-10 size-56 rounded-full bg-mauve/70" aria-hidden />
      <div className="pointer-events-none absolute -right-10 bottom-10 size-72 rounded-full bg-blush/70" aria-hidden />
      <div className="relative w-full max-w-md">
        <Link href="/" className="mb-5 flex items-center justify-center gap-2 text-xl font-extrabold">
          <Mascot size={44} /> EDUVERSE
        </Link>
        <div className="rounded-card border-2 border-blush bg-white p-6 shadow-[0_8px_0_0_var(--ev-blush)] sm:p-8">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          <p className="mb-5 mt-1 text-sm text-plum-soft">{subtitle}</p>
          <div className="mb-4 flex flex-col gap-3">
            {!configured && (
              <StatusBanner level="warning" title="Chưa kết nối hệ thống xác thực">
                Cần cấu hình Supabase trong file <code>.env.local</code> để đăng nhập/đăng ký hoạt động. Xem README.
              </StatusBanner>
            )}
            {notice && <StatusBanner level="danger" title={notice} />}
          </div>
          {children}
          <div className="mt-5 text-center text-sm text-plum-soft">{footer}</div>
        </div>
      </div>
    </div>
  );
}
