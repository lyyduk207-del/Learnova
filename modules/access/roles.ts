/**
 * Module 09 – User & Access Management
 * Vai trò và quyền hạn. Nguồn sự thật phía ứng dụng; bảng roles/permissions
 * trong database được seed từ cùng danh sách này (xem supabase/migrations).
 */
export const ROLES = ["super_admin", "admin", "teacher", "student", "guest"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  admin: "Quản trị viên",
  teacher: "Giáo viên",
  student: "Học viên",
  guest: "Khách",
};

/** Thứ bậc: số lớn hơn = quyền cao hơn. */
const RANK: Record<Role, number> = {
  guest: 0,
  student: 1,
  teacher: 2,
  admin: 3,
  super_admin: 4,
};

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

export function hasRoleAtLeast(role: Role | null | undefined, min: Role): boolean {
  if (!role) return false;
  return RANK[role] >= RANK[min];
}

export type Permission =
  | "library.read"
  | "library.write"
  | "course.read"
  | "course.manage"
  | "exam.take"
  | "exam.manage"
  | "ai.use"
  | "ai.configure"
  | "canva.use"
  | "community.post"
  | "feedback.submit"
  | "feedback.triage"
  | "users.manage"
  | "system.manage";

const PERMISSIONS: Record<Role, Permission[]> = {
  guest: [],
  student: [
    "library.read",
    "library.write", // chỉ cho tài liệu cá nhân; chia sẻ cần giáo viên trở lên (trigger database)
    "course.read",
    "exam.take",
    "ai.use",
    "community.post",
    "feedback.submit",
  ],
  teacher: [
    "library.read",
    "library.write",
    "course.read",
    "course.manage",
    "exam.take",
    "exam.manage",
    "ai.use",
    "canva.use",
    "community.post",
    "feedback.submit",
  ],
  admin: [
    "library.read",
    "library.write",
    "course.read",
    "course.manage",
    "exam.take",
    "exam.manage",
    "ai.use",
    "canva.use",
    "community.post",
    "feedback.submit",
    "feedback.triage",
    "users.manage",
  ],
  super_admin: [
    "library.read",
    "library.write",
    "course.read",
    "course.manage",
    "exam.take",
    "exam.manage",
    "ai.use",
    "ai.configure",
    "canva.use",
    "community.post",
    "feedback.submit",
    "feedback.triage",
    "users.manage",
    "system.manage",
  ],
};

export function can(role: Role | null | undefined, perm: Permission): boolean {
  if (!role) return false;
  return PERMISSIONS[role].includes(perm);
}
