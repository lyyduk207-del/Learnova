"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { confirmTotpAction, disableTotpAction, startTotpEnrollAction, type MfaState } from "@/modules/access/mfa-actions";

const input = "min-h-12 rounded-2xl border-2 border-blush bg-white px-4 text-center text-lg font-bold tracking-[0.4em] text-plum";

export function MfaPanel({ enabledFactorId }: { enabledFactorId: string | null }) {
  const [enroll, setEnroll] = useState<NonNullable<MfaState>["enroll"]>();
  const [startError, setStartError] = useState<string>();
  const [starting, startTransition] = useTransition();
  const [confirmState, confirmAction, confirming] = useActionState(confirmTotpAction, undefined);
  const [disableState, disableAction, disabling] = useActionState(disableTotpAction, undefined);

  if (enabledFactorId) {
    return (
      <div className="flex flex-col gap-3">
        <StatusBanner level="success" title="Xác thực hai lớp đang BẬT" />
        <p className="text-sm text-plum-soft">Để tắt, nhập mã 6 số hiện tại trong ứng dụng xác thực của bạn.</p>
        <form action={disableAction} className="flex flex-col gap-3">
          <input type="hidden" name="factorId" value={enabledFactorId} />
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required aria-label="Mã 6 số" className={input} />
          {disableState?.error && <StatusBanner level="danger" title={disableState.error} />}
          {disableState?.message && <StatusBanner level="success" title={disableState.message} />}
          <Button type="submit" disabled={disabling}>{disabling ? "Đang xử lý…" : "Tắt xác thực hai lớp"}</Button>
        </form>
      </div>
    );
  }

  if (confirmState?.message) return <StatusBanner level="success" title={confirmState.message} />;

  if (!enroll) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-plum-soft">
          Thêm một lớp bảo vệ: ngoài mật khẩu, bạn cần mã 6 số từ ứng dụng xác thực (Google Authenticator, Authy, 1Password…). Khuyến nghị bật cho tài khoản giáo viên và quản trị.
        </p>
        {startError && <StatusBanner level="danger" title={startError} />}
        <Button type="button" disabled={starting} onClick={() => startTransition(async () => {
          const r = await startTotpEnrollAction();
          if (r?.enroll) { setEnroll(r.enroll); setStartError(undefined); } else setStartError(r?.error ?? "Không bắt đầu được.");
        })}>{starting ? "Đang tạo mã QR…" : "Bật xác thực hai lớp"}</Button>
      </div>
    );
  }

  return (
    <form action={confirmAction} className="flex flex-col gap-3">
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Mở ứng dụng xác thực và quét mã QR bên dưới (hoặc nhập khóa thủ công).</li>
        <li>Nhập mã 6 số mà ứng dụng hiển thị để xác nhận.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- mã QR là data URI, không qua tối ưu ảnh */}
      <img src={enroll.qr} alt="Mã QR để thêm EDUVERSE vào ứng dụng xác thực" width={176} height={176} className="mx-auto rounded-xl border-2 border-blush bg-white p-2" />
      <p className="break-all text-center text-xs text-plum-soft">Khóa nhập tay: <code className="font-bold text-plum">{enroll.secret}</code></p>
      <input type="hidden" name="factorId" value={enroll.factorId} />
      <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required aria-label="Mã 6 số" placeholder="••••••" className={input} />
      {confirmState?.error && <StatusBanner level="danger" title={confirmState.error} />}
      <Button type="submit" disabled={confirming}>{confirming ? "Đang xác nhận…" : "Xác nhận và bật"}</Button>
      <p className="text-xs text-plum-soft">Hãy lưu khóa nhập tay ở nơi an toàn: nếu mất điện thoại, khóa này giúp thêm lại tài khoản vào ứng dụng mới. EDUVERSE chưa có mã khôi phục dự phòng; nếu mất cả hai, quản trị Supabase phải gỡ yếu tố 2FA cho bạn (xem docs/OPERATIONS.md).</p>
    </form>
  );
}
