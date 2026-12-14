import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const base =
  "ev-press inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold min-h-11 disabled:opacity-50 disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white shadow-[0_4px_0_0_var(--ev-accent-dark)] hover:bg-accent-dark",
  secondary: "bg-white text-plum border-2 border-blush shadow-[0_4px_0_0_var(--ev-blush)] hover:bg-pink",
  ghost: "text-plum hover:bg-pink",
  danger: "bg-danger text-white shadow-[0_4px_0_0_#8e2b20] hover:brightness-95",
};

export function buttonClass(variant: Variant = "primary", className?: string) {
  return cn(base, variants[variant], className);
}

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function LinkButton({
  variant = "primary",
  className,
  href,
  children,
}: {
  variant?: Variant;
  className?: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, className)}>
      {children}
    </Link>
  );
}
