export type OutlineChapter = {
  id: string;
  title: string;
  position: number;
  lessons: { id: string; title: string; position: number }[];
};

export type Progress = { done: number; total: number; percent: number };

/** Tiến độ chỉ tính trên các bài học hiện có; bài đã xóa không làm sai phần trăm. */
export function computeProgress(lessonIds: string[], completedIds: Iterable<string>): Progress {
  const completed = new Set(completedIds);
  const total = lessonIds.length;
  const done = lessonIds.filter((id) => completed.has(id)).length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** Sắp xếp phẳng toàn bộ bài học theo thứ tự chương rồi bài. */
export function flattenLessons(chapters: OutlineChapter[]) {
  return [...chapters]
    .sort((a, b) => a.position - b.position)
    .flatMap((c) =>
      [...c.lessons].sort((a, b) => a.position - b.position).map((l) => ({ ...l, chapterId: c.id, chapterTitle: c.title })),
    );
}

/** Bài học đầu tiên chưa hoàn thành; null nếu đã xong hết hoặc chưa có bài. */
export function nextLesson(chapters: OutlineChapter[], completedIds: Iterable<string>) {
  const completed = new Set(completedIds);
  return flattenLessons(chapters).find((l) => !completed.has(l.id)) ?? null;
}

export function neighbours(chapters: OutlineChapter[], lessonId: string) {
  const flat = flattenLessons(chapters);
  const i = flat.findIndex((l) => l.id === lessonId);
  if (i === -1) return { prev: null, next: null };
  return { prev: flat[i - 1] ?? null, next: flat[i + 1] ?? null };
}

/** Gom hàng chương/bài học thô từ database thành dàn bài. */
export function buildOutline(
  chapters: { id: string; title: string; position: number }[],
  lessons: { id: string; chapter_id: string; title: string; position: number }[],
): OutlineChapter[] {
  return chapters
    .map((c) => ({
      ...c,
      lessons: lessons
        .filter((l) => l.chapter_id === c.id)
        .map((l) => ({ id: l.id, title: l.title, position: l.position })),
    }))
    .sort((a, b) => a.position - b.position);
}

/**
 * Đổi chỗ một mục với mục liền kề (lên/xuống) và đánh số lại 1..n.
 * Trả về chỉ các mục có vị trí thay đổi; mảng rỗng nếu đã ở đầu/cuối hoặc không tìm thấy.
 */
export function reorder(items: { id: string; position: number }[], id: string, dir: "up" | "down") {
  const sorted = [...items].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const i = sorted.findIndex((x) => x.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i === -1 || j < 0 || j >= sorted.length) return [];
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  const before = new Map(items.map((x) => [x.id, x.position]));
  return sorted.map((x, k) => ({ id: x.id, position: k + 1 })).filter((x) => before.get(x.id) !== x.position);
}
