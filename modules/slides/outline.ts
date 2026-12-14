export type Slide = { title: string; bullets: string[] };
export type Deck = { title: string; slides: Slide[] };
export type ParseResult = { ok: true; deck: Deck } | { ok: false; error: string };

export const LIMITS = { slides: 40, bullets: 12, titleLen: 120, bulletLen: 300, textLen: 20000 };

/**
 * Dàn ý → bộ slide.
 *   # Tên bài trình bày
 *   ## Tiêu đề slide
 *   - ý chính (hoặc * / •)
 * Dòng thường không có dấu được coi là một ý trong slide hiện tại.
 */
export function parseOutline(text: string): ParseResult {
  if (text.length > LIMITS.textLen) return { ok: false, error: `Dàn ý quá dài (tối đa ${LIMITS.textLen} ký tự).` };
  let title = "";
  const slides: Slide[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#{1}\s+/.test(line) && !line.startsWith("##")) {
      if (!title) title = line.replace(/^#\s+/, "").trim();
      continue;
    }
    if (/^#{2,}\s+/.test(line)) {
      slides.push({ title: line.replace(/^#{2,}\s+/, "").trim(), bullets: [] });
      continue;
    }
    const bullet = line.replace(/^[-*•]\s+/, "").trim();
    if (!bullet) continue;
    if (slides.length === 0) slides.push({ title: "Nội dung", bullets: [] });
    slides[slides.length - 1].bullets.push(bullet);
  }
  if (slides.length === 0) return { ok: false, error: "Dàn ý chưa có slide nào. Hãy bắt đầu một slide bằng dòng “## Tiêu đề”." };
  if (slides.length > LIMITS.slides) return { ok: false, error: `Tối đa ${LIMITS.slides} slide mỗi bộ.` };
  for (const s of slides) {
    if (!s.title) return { ok: false, error: "Có slide chưa có tiêu đề." };
    if (s.title.length > LIMITS.titleLen) return { ok: false, error: `Tiêu đề slide tối đa ${LIMITS.titleLen} ký tự.` };
    if (s.bullets.length > LIMITS.bullets) return { ok: false, error: `Slide “${s.title.slice(0, 30)}” có hơn ${LIMITS.bullets} ý; hãy tách thành hai slide.` };
    if (s.bullets.some((b) => b.length > LIMITS.bulletLen)) return { ok: false, error: `Mỗi ý tối đa ${LIMITS.bulletLen} ký tự.` };
  }
  title = (title || slides[0].title).slice(0, LIMITS.titleLen);
  return { ok: true, deck: { title, slides } };
}
