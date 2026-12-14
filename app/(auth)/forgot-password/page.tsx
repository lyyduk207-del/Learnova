import Link from "next/link";
import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthForm } from "@/components/auth/AuthForm";
import { forgotPasswordAction } from "@/modules/access/actions";

export const metadata: Metadata = { title: "Quên mật khẩu" };

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Quên mật khẩu?"
      subtitle="Nhập email, chúng mình sẽ gửi liên kết đặt lại mật khẩu."
      footer={
        <Link href="/login" className="font-bold text-accent-dark underline">
          ← Quay lại đăng nhập
        </Link>
      }
    >
      <AuthForm
        action={forgotPasswordAction}
        submitLabel="Gửi liên kết"
        fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]}
      />
    </AuthLayout>
  );
}
