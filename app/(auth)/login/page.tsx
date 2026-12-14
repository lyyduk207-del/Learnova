import Link from "next/link";
import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthForm } from "@/components/auth/AuthForm";
import { signInAction } from "@/modules/access/actions";

export const metadata: Metadata = { title: "Đăng nhập" };

const ERRORS: Record<string, string> = {
  locked: "Tài khoản của bạn đang bị khóa. Hãy liên hệ quản trị viên.",
  callback: "Liên kết xác minh không hợp lệ hoặc đã hết hạn. Hãy thử lại.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <AuthLayout
      title="Chào mừng trở lại 👋"
      subtitle="Đăng nhập để tiếp tục hành trình học tập."
      notice={error ? ERRORS[error] : undefined}
      footer={
        <>
          Chưa có tài khoản?{" "}
          <Link href="/register" className="font-bold text-accent-dark underline">
            Đăng ký
          </Link>
        </>
      }
    >
      <AuthForm
        action={signInAction}
        submitLabel="Đăng nhập"
        fields={[
          { name: "email", label: "Email", type: "email", autoComplete: "email", placeholder: "ban@example.com" },
          { name: "password", label: "Mật khẩu", type: "password", autoComplete: "current-password" },
        ]}
      />
      <p className="mt-3 text-center text-sm">
        <Link href="/forgot-password" className="font-semibold text-plum-soft underline">
          Quên mật khẩu?
        </Link>
      </p>
    </AuthLayout>
  );
}
