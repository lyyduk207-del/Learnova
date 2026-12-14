import Link from "next/link";
import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthForm } from "@/components/auth/AuthForm";
import { signUpAction } from "@/modules/access/actions";

export const metadata: Metadata = { title: "Đăng ký" };

export default function RegisterPage() {
  return (
    <AuthLayout
      title="Tạo tài khoản"
      subtitle="Bắt đầu lưu trữ, học tập và quản lý tri thức của bạn."
      footer={
        <>
          Đã có tài khoản?{" "}
          <Link href="/login" className="font-bold text-accent-dark underline">
            Đăng nhập
          </Link>
        </>
      }
    >
      <AuthForm
        action={signUpAction}
        submitLabel="Đăng ký"
        fields={[
          { name: "fullName", label: "Họ và tên", type: "text", autoComplete: "name" },
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Mật khẩu (tối thiểu 8 ký tự)", type: "password", autoComplete: "new-password" },
        ]}
      />
    </AuthLayout>
  );
}
