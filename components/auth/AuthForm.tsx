"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import type { AuthFormState } from "@/modules/access/actions";

type Field = {
  name: string;
  label: string;
  type: string;
  autoComplete: string;
  placeholder?: string;
};

export function AuthForm({
  action,
  fields,
  submitLabel,
}: {
  action: (s: AuthFormState, f: FormData) => Promise<AuthFormState>;
  fields: Field[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {fields.map((f) => (
        <label key={f.name} className="flex flex-col gap-1.5 text-sm font-bold">
          {f.label}
          <input
            name={f.name}
            type={f.type}
            autoComplete={f.autoComplete}
            placeholder={f.placeholder}
            required
            className="min-h-12 rounded-2xl border-2 border-blush bg-white px-4 text-base font-normal text-plum placeholder:text-plum-soft/60 focus:border-accent"
          />
        </label>
      ))}
      {state?.error && <StatusBanner level="danger" title={state.error} />}
      {state?.message && <StatusBanner level="success" title={state.message} />}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Đang xử lý…" : submitLabel}
      </Button>
    </form>
  );
}
