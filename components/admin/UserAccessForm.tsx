"use client";

import { useActionState } from "react";
import { updateUserAccessAction } from "@/modules/access/admin-actions";
import { ROLES, ROLE_LABEL, type Role } from "@/modules/access/roles";
import { Button } from "@/components/ui/Button";

export function UserAccessForm({
  userId,
  role,
  status,
  disabled,
}: {
  userId: string;
  role: Role;
  status: string;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(updateUserAccessAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={role}
        disabled={disabled}
        aria-label="Vai trò"
        className="min-h-10 rounded-xl border-2 border-blush bg-white px-2 text-sm"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
      <select
        name="status"
        defaultValue={status}
        disabled={disabled}
        aria-label="Trạng thái"
        className="min-h-10 rounded-xl border-2 border-blush bg-white px-2 text-sm"
      >
        <option value="active">Hoạt động</option>
        <option value="locked">Khóa</option>
      </select>
      <Button type="submit" variant="secondary" disabled={disabled || pending} className="px-3 py-2 text-xs">
        {pending ? "Đang lưu…" : "Lưu"}
      </Button>
      {state?.error && (
        <span role="alert" className="text-xs font-semibold text-danger">
          {state.error}
        </span>
      )}
      {state?.message && (
        <span role="status" className="text-xs font-semibold text-success">
          {state.message}
        </span>
      )}
    </form>
  );
}
