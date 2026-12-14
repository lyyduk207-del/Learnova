import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { MfaLoginForm } from "@/components/auth/MfaLoginForm";
import { createClient } from "@/lib/supabase/server";
import { mfaSatisfied } from "@/lib/auth/mfa";

export const metadata: Metadata = { title: "Xác thực hai lớp" };

export default async function MfaLoginPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  if (await mfaSatisfied(supabase)) redirect("/dashboard");
  return (
    <AuthLayout title="Xác thực hai lớp 🔐" subtitle="Nhập mã 6 số trong ứng dụng xác thực của bạn." footer={null}>
      <MfaLoginForm />
    </AuthLayout>
  );
}
