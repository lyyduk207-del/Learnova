import PptxGenJS from "pptxgenjs";
import type { Deck } from "./outline";

export type SlideTheme = "eduverse" | "minimal" | "midnight";

const THEMES: Record<SlideTheme, { bg: string; title: string; accent: string; soft: string; band: string; body: string }> = {
  eduverse: { bg: "FFF8F5", title: "5B4652", accent: "C2748B", soft: "F1D4D9", band: "E9DCE8", body: "5B4652" },
  minimal: { bg: "FFFFFF", title: "20242B", accent: "3976A8", soft: "EAF2F8", band: "F1F4F7", body: "303741" },
  midnight: { bg: "171B2B", title: "FFFFFF", accent: "A9B8FF", soft: "252C45", band: "303958", body: "E8ECFF" },
};
const FONT = "Be Vietnam Pro";

export async function buildPptx(deck: Deck, theme: SlideTheme = "eduverse"): Promise<Buffer> {
  const pptx = new PptxGenJS();
  const c = THEMES[theme] ?? THEMES.eduverse;
  pptx.layout = "LAYOUT_16x9";
  pptx.title = deck.title;
  pptx.company = "EDUVERSE";
  pptx.subject = "Bài trình bày được tạo bằng EDUVERSE Studio";
  pptx.author = "EDUVERSE";

  const cover = pptx.addSlide();
  cover.background = { color: c.soft };
  cover.addShape("roundRect", { x: 0.65, y: 1.15, w: 8.7, h: 3.0, rectRadius: 0.18, fill: { color: c.bg }, line: { color: c.accent, width: 1.8 } });
  cover.addShape("rect", { x: 0.65, y: 1.15, w: 0.16, h: 3.0, fill: { color: c.accent }, line: { color: c.accent } });
  cover.addText(deck.title, { x: 1.05, y: 1.65, w: 7.9, h: 1.55, fontFace: FONT, fontSize: 32, bold: true, color: c.title, align: "center", valign: "middle", fit: "shrink", breakLine: false, margin: 0.08 });
  cover.addText("TẠO BỞI EDUVERSE STUDIO", { x: 1.1, y: 3.35, w: 7.8, h: 0.35, fontFace: FONT, fontSize: 10, charSpacing: 2, bold: true, color: c.accent, align: "center" });

  deck.slides.forEach((s, i) => {
    const slide = pptx.addSlide();
    slide.background = { color: c.bg };
    slide.addShape("rect", { x: 0, y: 0, w: 10, h: 1.12, fill: { color: c.band }, line: { color: c.band } });
    slide.addShape("rect", { x: 0, y: 0, w: 0.12, h: 1.12, fill: { color: c.accent }, line: { color: c.accent } });
    slide.addText(s.title, { x: 0.55, y: 0.12, w: 8.9, h: 0.85, fontFace: FONT, fontSize: 25, bold: true, color: c.title, valign: "middle", fit: "shrink", margin: 0.04 });
    if (s.bullets.length) {
      slide.addText(s.bullets.map((b) => ({ text: b, options: { bullet: { indent: 18 }, hanging: 4, breakLine: true } })), {
        x: 0.8, y: 1.55, w: 8.45, h: 3.75, fontFace: FONT, fontSize: 19, color: c.body, valign: "top", paraSpaceAfter: 13, breakLine: false, fit: "shrink", margin: 0.08,
      });
    } else {
      slide.addText("Bổ sung nội dung cho slide này", { x: 0.85, y: 1.7, w: 8.2, h: 0.5, fontFace: FONT, fontSize: 16, italic: true, color: c.accent });
    }
    slide.addShape("line", { x: 0.55, y: 5.15, w: 8.9, h: 0, line: { color: c.band, width: 1 } });
    slide.addText("EDUVERSE", { x: 0.58, y: 5.22, w: 2.0, h: 0.22, fontFace: FONT, fontSize: 8, bold: true, charSpacing: 1, color: c.accent });
    slide.addText(`${String(i + 1).padStart(2, "0")} / ${String(deck.slides.length).padStart(2, "0")}`, { x: 8.2, y: 5.19, w: 1.2, h: 0.25, fontFace: FONT, fontSize: 9, color: c.accent, align: "right" });
  });

  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}
