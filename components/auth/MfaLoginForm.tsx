"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { mfaLoginAction } from "@/modules/access/mfa-actions";

export function MfaLoginForm() {
  const [state, action, pending] = useActionState(mfaLoginAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus aria-label="Mã 6 số" placeholder="••••••"
        className="min-h-12 rounded-2xl border-2 border-blush bg-white px-4 text-center text-xl font-bold tracking-[0.4em] text-plum" />
      {state?.error && <StatusBanner level="danger" title={state.error} />}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Đang xác thực…" : "Xác thực"}</Button>
    </form>
  );
}
