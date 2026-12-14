"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Không đăng ký được: website vẫn hoạt động bình thường, chỉ không cài đặt offline.
    });
  }, []);
  return null;
}
