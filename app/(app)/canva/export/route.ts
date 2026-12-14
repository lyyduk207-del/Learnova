import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/modules/access/roles";
import { parseOutline } from "@/modules/slides/outline";
import { buildPptx, type SlideTheme } from "@/modules/slides/pptx";

export const runtime = "nodejs";

function safeName(title: string) {
  const n = title.normalize("NFC").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\.{2,}/g, ".").trim().slice(0, 60);
  return n || "bai-trinh-bay";
}

export async function POST(req: Request) {
  const session = await getSession();
  if (session.state !== "ok" || session.user.status !== "active" || !hasRoleAtLeast(session.user.role, "teacher")) return NextResponse.json({ error: "Bạn không có quyền." }, { status: 403 });
  const form = await req.formData().catch(() => null);
  const text = form?.get("outline");
  if (typeof text !== "string") return NextResponse.json({ error: "Thiếu dàn ý." }, { status: 400 });
  const parsed = parseOutline(text);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const requestedTheme = form?.get("theme");
  const theme: SlideTheme = requestedTheme === "minimal" || requestedTheme === "midnight" ? requestedTheme : "eduverse";
  const buf = await buildPptx(parsed.deck, theme);
  const name = safeName(parsed.deck.title);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "content-disposition": `attachment; filename="slides.pptx"; filename*=UTF-8''${encodeURIComponent(name)}.pptx`,
      "cache-control": "no-store",
    },
  });
}
