import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
  tone = "white",
}: {
  className?: string;
  children: React.ReactNode;
  tone?: "white" | "pink" | "mauve";
}) {
  const tones = { white: "bg-white", pink: "bg-pink", mauve: "bg-mauve" };
  return (
    <section className={cn("rounded-card border-2 border-blush/70 p-5 sm:p-6", tones[tone], className)}>
      {children}
    </section>
  );
}

export function CardTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h2 className={cn("text-base font-extrabold text-plum", className)}>{children}</h2>;
}

type Level = "success" | "warning" | "danger" | "info";
const LEVEL: Record<Level, string> = {
  success: "bg-green-50 border-success/40 text-success",
  warning: "bg-amber-50 border-warning/40 text-warning",
  danger: "bg-red-50 border-danger/40 text-danger",
  info: "bg-blue-50 border-info/40 text-info",
};

/** Banner trạng thái. Dùng "warning"/"info" cho các dịch vụ chưa kết nối; không bao giờ hiển thị thành công giả. */
export function StatusBanner({
  level,
  title,
  children,
}: {
  level: Level;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div role={level === "danger" ? "alert" : "status"} className={cn("rounded-2xl border-2 p-4 text-sm", LEVEL[level])}>
      <p className="font-bold">{title}</p>
      {children ? <div className="mt-1 text-plum">{children}</div> : null}
    </div>
  );
}
