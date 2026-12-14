export const KIND_LABEL = {
  bug: "Báo lỗi",
  idea: "Đề xuất tính năng",
  question: "Câu hỏi",
  other: "Khác",
} as const;

export const STATUS_LABEL = {
  new: "Mới gửi",
  triaged: "Đã tiếp nhận",
  in_progress: "Đang xử lý",
  resolved: "Đã giải quyết",
  wont_fix: "Không xử lý",
} as const;
