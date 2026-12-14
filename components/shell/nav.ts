import {
  LayoutDashboard,
  Library,
  GraduationCap,
  ClipboardCheck,
  Sparkles,
  Presentation,
  Users,
  MessageSquareWarning,
  Shield,
  Settings,
  Bell,
  UserCircle,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/modules/access/roles";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  minRole?: Role;
  /** Đợt triển khai; dùng để hiển thị trạng thái trung thực trên trang chưa hoàn thiện. */
  wave: 1 | 2 | 3 | 4;
  /** Đã có chức năng hoạt động. Mục chưa sẵn sàng hiện nhãn "Đợt N" trung thực. */
  ready?: boolean;
  primaryOnMobile?: boolean;
};

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Trang chủ", icon: LayoutDashboard, wave: 1, primaryOnMobile: true },
  { href: "/library", label: "Thư viện", icon: Library, wave: 2, ready: true, primaryOnMobile: true },
  { href: "/learning", label: "Học tập", icon: GraduationCap, wave: 2, ready: true, primaryOnMobile: true },
  { href: "/exams", label: "Khảo thí", icon: ClipboardCheck, wave: 2, ready: true, primaryOnMobile: true },
  { href: "/ai", label: "AI Studio", icon: Sparkles, wave: 3, ready: true },
  { href: "/canva", label: "Canva Studio", icon: Presentation, wave: 3, minRole: "teacher", ready: true },
  { href: "/community", label: "Cộng đồng", icon: Users, wave: 3, ready: true },
  { href: "/feedback", label: "Góp ý & lỗi", icon: MessageSquareWarning, wave: 3, ready: true },
  { href: "/notifications", label: "Thông báo", icon: Bell, wave: 1 },
  { href: "/profile", label: "Hồ sơ", icon: UserCircle, wave: 1 },
  { href: "/settings", label: "Cài đặt", icon: Settings, wave: 1 },
  { href: "/admin", label: "Quản trị", icon: Shield, wave: 1, minRole: "admin" },
];
