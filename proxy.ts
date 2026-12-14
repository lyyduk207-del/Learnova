import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, newNonce } from "@/lib/security/csp";

const PUBLIC_PREFIXES = ["/", "/login", "/register", "/forgot-password", "/auth", "/api/health", "/api/client-error"];

function isPublic(path: string) {
  if (path === "/") return true;
  return PUBLIC_PREFIXES.some((p) => p !== "/" && (path === p || path.startsWith(p + "/")));
}

/** Làm mới phiên Supabase và chặn khu vực riêng tư khi chưa đăng nhập. */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const path = request.nextUrl.pathname;

  // CSP có nonce theo từng request: Next.js đọc nonce từ header yêu cầu để gắn vào script của nó.
  // CSP_REPORT_ONLY=true chuyển sang chế độ chỉ báo (không chặn) để gỡ lỗi trên môi trường lạ.
  const csp = buildCsp({ nonce: newNonce(), isDev: process.env.NODE_ENV === "development", supabaseUrl: url });
  const cspHeader = process.env.CSP_REPORT_ONLY === "true" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  const withCsp = (r: NextResponse) => {
    r.headers.set(cspHeader, csp);
    return r;
  };

  if (!url || !anon) {
    // Chưa cấu hình: khu vực riêng tư chuyển về trang đăng nhập (nơi hiển thị trạng thái chưa kết nối).
    if (!isPublic(path)) return withCsp(NextResponse.redirect(new URL("/login", request.url)));
    return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.headers.get("cookie") ?? ""); // giữ cookie vừa làm mới trong yêu cầu
        response = NextResponse.next({ request: { headers: requestHeaders } });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  if (!data.user && !isPublic(path)) {
    return withCsp(NextResponse.redirect(new URL("/login", request.url)));
  }
  return withCsp(response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|fonts/|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
