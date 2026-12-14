"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Eye, FileText, RotateCcw, Upload, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { parseOutline } from "@/modules/slides/outline";

const SAMPLE = `# Tên bài trình bày\n## Mục tiêu bài học\n- Hiểu khái niệm chính\n- Làm được bài tập cơ bản\n## Nội dung 1\n- Ý thứ nhất\n- Ý thứ hai\n## Tổng kết\n- Nhắc lại ý chính`;
const DRAFT_KEY = "eduverse.canva-studio.draft.v2";
type Theme = "eduverse" | "minimal" | "midnight";

export function OutlineForm() {
  const [text, setText] = useState(SAMPLE);
  const [theme, setTheme] = useState<Theme>("eduverse");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [restored, setRestored] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => parseOutline(text), [text]);

  useEffect(() => {
    // Đọc bản nháp sau khi hydrate (localStorage chỉ có ở trình duyệt); setState trong callback để tránh lệch hydrate.
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const draft = JSON.parse(raw) as { text?: unknown; theme?: unknown };
          if (typeof draft.text === "string" && draft.text.length <= 20000) setText(draft.text);
          if (draft.theme === "eduverse" || draft.theme === "minimal" || draft.theme === "midnight") setTheme(draft.theme);
          setRestored(true);
        }
      } catch {
        try { localStorage.removeItem(DRAFT_KEY); } catch { /* bỏ qua */ }
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ text, theme, savedAt: new Date().toISOString() }));
      setSavedAt(new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }));
      setError(null);
    } catch {
      setError("Không thể lưu bản nháp trên thiết bị này. Hãy sao chép dàn ý để tránh mất dữ liệu.");
    }
  }

  function resetDraft() {
    if (!window.confirm("Xóa bản nháp hiện tại và khôi phục dàn ý mẫu?")) return;
    localStorage.removeItem(DRAFT_KEY);
    setText(SAMPLE);
    setTheme("eduverse");
    setSavedAt("");
    setDone(false);
    setError(null);
  }

  async function importFile(file?: File) {
    if (!file) return;
    if (file.size > 100_000) { setError("Tệp dàn ý tối đa 100 KB."); return; }
    try {
      const content = await file.text();
      if (!content.trim()) { setError("Tệp không có nội dung."); return; }
      setText(content.slice(0, 20000));
      setDone(false);
      setError(null);
    } catch {
      setError("Không đọc được tệp. Hãy dùng tệp .txt hoặc .md.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setDone(false);
    try {
      const body = new FormData();
      body.set("outline", text);
      body.set("theme", theme);
      const res = await fetch("/canva/export", { method: "POST", body });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(j?.error ?? "Không tạo được tệp."); return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url;
      a.download = `${(parsed.ok ? parsed.deck.title : "bai-trinh-bay").normalize("NFC").replace(/[^\p{L}\p{N}._ -]/gu, "").trim().slice(0, 60) || "bai-trinh-bay"}.pptx`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setDone(true);
    } catch { setError("Không kết nối được máy chủ."); }
    finally { setBusy(false); }
  }

  return <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-bold">Dàn ý bài trình bày
        <textarea value={text} onChange={(e) => { setText(e.target.value); setDone(false); }} rows={17} maxLength={20000} className="w-full rounded-2xl border-2 border-blush bg-white p-3 font-mono text-sm focus:border-accent" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".txt,.md,text/plain,text/markdown" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} />
        <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="size-4"/> Nhập .txt/.md</Button>
        <Button type="button" variant="secondary" onClick={saveDraft}><Save className="size-4"/> Lưu bản nháp</Button>
        <Button type="button" variant="ghost" onClick={resetDraft}><RotateCcw className="size-4"/> Làm mới</Button>
      </div>
      <p className="text-xs text-plum-soft">{restored ? "Đã khôi phục bản nháp trên thiết bị nếu có." : "Bản nháp chỉ lưu trên trình duyệt hiện tại."}{savedAt ? ` Lưu lúc ${savedAt}.` : ""}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-bold">Phong cách trình bày</legend>
        <div className="grid grid-cols-3 gap-2">
          {([ ["eduverse", "EDUVERSE", "bg-[#F1D4D9]"], ["minimal", "Tối giản", "bg-[#EAF2F8]"], ["midnight", "Ban đêm", "bg-[#252C45]"] ] as const).map(([value, label, swatch]) => <button key={value} type="button" aria-pressed={theme === value} onClick={() => setTheme(value)} className={`rounded-xl border-2 p-2 text-left text-xs font-bold transition ${theme === value ? "border-accent shadow-sm" : "border-blush"}`}><span className={`mb-2 block h-7 rounded-lg ${swatch}`} /><span>{label}</span></button>)}
        </div>
      </fieldset>
      <p className="text-xs text-plum-soft">Dòng <code>#</code> là tên bài, <code>##</code> là tiêu đề slide, <code>-</code> là ý chính. Tối đa 40 slide, 12 ý mỗi slide.</p>
      {error && <StatusBanner level="danger" title={error} />}
      {done && <StatusBanner level="success" title="Đã tạo tệp .pptx và tải xuống." />}
      <Button type="submit" disabled={busy || !parsed.ok}><Download className="size-4" aria-hidden /> {busy ? "Đang tạo…" : "Tạo và tải PowerPoint"}</Button>
    </form>
    <section className="min-w-0 rounded-2xl border-2 border-blush bg-cream p-4">
      <div className="flex items-center gap-2"><Eye className="size-4"/><h3 className="font-extrabold">Xem trước nội dung</h3></div>
      {parsed.ok ? <>
        <p className="mt-2 text-lg font-extrabold">{parsed.deck.title}</p>
        <p className="mt-1 text-xs text-plum-soft">{parsed.deck.slides.length} slide nội dung + 1 slide bìa · {theme === "eduverse" ? "EDUVERSE" : theme === "minimal" ? "Tối giản" : "Ban đêm"}</p>
        <ol className="mt-3 flex max-h-[460px] flex-col gap-3 overflow-y-auto pr-1">{parsed.deck.slides.map((slide, i) => <li key={`${i}-${slide.title}`} className="rounded-2xl border border-blush bg-white p-3">
          <div className="flex items-center gap-2 text-xs font-bold text-accent-dark"><FileText className="size-3.5"/> SLIDE {i + 1}</div>
          <p className="mt-1 font-extrabold">{slide.title}</p>
          {slide.bullets.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{slide.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul> : <p className="mt-2 text-xs italic text-plum-soft">Slide chưa có ý chính.</p>}
        </li>)}</ol>
      </> : <StatusBanner level="warning" title="Chưa thể xem trước">{parsed.error}</StatusBanner>}
    </section>
  </div>;
}
