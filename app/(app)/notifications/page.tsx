import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { markNotificationReadAction } from "@/modules/access/account-actions";

export const metadata: Metadata = { title: "Thông báo" };

export default async function NotificationsPage() {
  await requireUser();
  const supabase = await createClient();
  const { data } = supabase
    ? await supabase
        .from("notifications")
        .select("id, title, body, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(50)
    : { data: null };

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold">Thông báo</h1>
      {!data || data.length === 0 ? (
        <Card>
          <p className="text-sm text-plum-soft">Bạn chưa có thông báo nào.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map((n) => (
            <li key={n.id}>
              <Card className={n.read_at ? "opacity-70" : ""}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{n.title}</p>
                    {n.body && <p className="mt-1 text-sm text-plum-soft">{n.body}</p>}
                    <time className="mt-1 block text-xs text-plum-soft" dateTime={n.created_at}>
                      {new Date(n.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                    </time>
                  </div>
                  {!n.read_at && (
                    <form action={markNotificationReadAction}>
                      <input type="hidden" name="id" value={n.id} />
                      <Button type="submit" variant="secondary" className="px-3 py-2 text-xs">
                        Đã đọc
                      </Button>
                    </form>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
