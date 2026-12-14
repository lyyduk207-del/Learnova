/**
 * AI Gateway: một lớp mỏng gọi API tương thích OpenAI (`/chat/completions`).
 * Dùng được với Ollama chạy cục bộ, LM Studio, hoặc nhà cung cấp có gói miễn phí; đổi nhà cung cấp chỉ cần đổi biến môi trường.
 * Chỉ chạy phía máy chủ. Gateway KHÔNG ghi dữ liệu gì: nó chỉ trả văn bản để con người đọc và quyết định.
 */
export type AiConfig = { baseUrl: string; model: string; apiKey?: string; timeoutMs: number };
export type AiMessage = { role: "system" | "user" | "assistant"; content: string };
export type AiResult = { ok: true; text: string } | { ok: false; code: "not_configured" | "timeout" | "upstream" | "bad_response" | "empty"; message: string };

export const MAX_PROMPT_CHARS = 6000;
export const MAX_OUTPUT_CHARS = 8000;

export function getAiConfig(env: Record<string, string | undefined> = process.env): AiConfig | null {
  const baseUrl = env.AI_BASE_URL?.trim().replace(/\/+$/, "");
  const model = env.AI_MODEL?.trim();
  if (!baseUrl || !model) return null;
  if (!/^https?:\/\//i.test(baseUrl)) return null;
  const t = Number(env.AI_TIMEOUT_MS);
  return { baseUrl, model, apiKey: env.AI_API_KEY?.trim() || undefined, timeoutMs: Number.isFinite(t) && t >= 1000 && t <= 120000 ? t : 30000 };
}

export async function chat(config: AiConfig | null, messages: AiMessage[], fetchImpl: typeof fetch = fetch): Promise<AiResult> {
  if (!config) return { ok: false, code: "not_configured", message: "Chưa cấu hình nhà cung cấp AI (AI_BASE_URL, AI_MODEL)." };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), config.timeoutMs);
  try {
    const res = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "content-type": "application/json", ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}) },
      body: JSON.stringify({ model: config.model, messages, temperature: 0.3, stream: false, max_tokens: 1500 }),
    });
    if (!res.ok) return { ok: false, code: "upstream", message: `Nhà cung cấp AI trả lỗi (mã ${res.status}).` };
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      return { ok: false, code: "bad_response", message: "Phản hồi của nhà cung cấp AI không đọc được." };
    }
    const text = (json as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
    if (typeof text !== "string") return { ok: false, code: "bad_response", message: "Phản hồi của nhà cung cấp AI không đúng định dạng." };
    const clean = text.trim().slice(0, MAX_OUTPUT_CHARS);
    if (!clean) return { ok: false, code: "empty", message: "AI không trả về nội dung." };
    return { ok: true, text: clean };
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return { ok: false, code: "timeout", message: "AI phản hồi quá lâu. Hãy thử lại." };
    return { ok: false, code: "upstream", message: "Không kết nối được nhà cung cấp AI." };
  } finally {
    clearTimeout(timer);
  }
}

export const TUTOR_SYSTEM =
  "Bạn là gia sư thân thiện cho học viên Việt Nam. Trả lời bằng tiếng Việt, rõ ràng, từng bước, ngắn gọn. " +
  "Nếu không chắc chắn hoặc thiếu dữ kiện, hãy nói thẳng là chưa chắc và hỏi lại; không bịa số liệu, trích dẫn hay nguồn. " +
  "Không giải hộ bài thi đang diễn ra; ưu tiên gợi ý cách nghĩ để học viên tự làm.";

export const QUESTION_DRAFT_SYSTEM =
  "Bạn hỗ trợ giáo viên soạn câu hỏi. Chỉ trả về bản nháp bằng tiếng Việt, mỗi câu theo mẫu:\n" +
  "Câu N: <nội dung>\n*<phương án đúng>\n<phương án sai>\n<phương án sai>\nGiải thích: <ngắn gọn>\n" +
  "Dấu * đặt trước phương án đúng. Giáo viên sẽ tự kiểm tra từng câu trước khi dùng; không khẳng định đây là đáp án đã được xác minh.";
