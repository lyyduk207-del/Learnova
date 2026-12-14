import Link from "next/link";
import { Library, GraduationCap, ClipboardCheck, Sparkles, Presentation, Users, ShieldCheck, MessageSquareWarning } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { Mascot } from "@/components/ui/Mascot";

const FEATURES = [
  { icon: Library, title: "Thư viện tri thức", text: "Lưu trữ và phân loại tài liệu theo cấu trúc phổ thông, đại học hoặc chủ đề mở." },
  { icon: GraduationCap, title: "Học tập", text: "Khóa học, bài học, tiến độ cùng XP, streak và huy hiệu gắn với hoạt động thật." },
  { icon: ClipboardCheck, title: "Khảo thí", text: "Ngân hàng câu hỏi, tạo đề nhiều mã đề, thi trực tuyến và chấm tự động." },
  { icon: Sparkles, title: "Trợ lý AI", text: "Giải thích, tạo đề, soạn bài, có dẫn chiếu nguồn. Dùng dịch vụ miễn phí hoặc mô hình cục bộ." },
  { icon: Presentation, title: "Canva Studio", text: "Biến tài liệu thành dàn ý và slide, kết nối Canva khi đủ điều kiện." },
  { icon: Users, title: "Cộng đồng & lớp học", text: "Lớp học, nhóm, bài đăng, giao bài và nộp bài." },
  { icon: MessageSquareWarning, title: "Góp ý & báo lỗi", text: "Gửi báo cáo, theo dõi xử lý, mọi thay đổi quan trọng đều qua phê duyệt." },
  { icon: ShieldCheck, title: "An toàn", text: "Phân quyền phía máy chủ, Row Level Security và nhật ký hoạt động." },
];

export default function LandingPage() {
  return (
    <div className="flex flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-xl font-extrabold">
          <Mascot size={40} /> EDUVERSE
        </Link>
        <nav className="flex items-center gap-2" aria-label="Tài khoản">
          <LinkButton href="/login" variant="ghost">
            Đăng nhập
          </LinkButton>
          <LinkButton href="/register" className="hidden sm:inline-flex">
            Đăng ký
          </LinkButton>
        </nav>
      </header>

      <main id="main">
        <section className="relative overflow-hidden bg-pink">
          <div className="pointer-events-none absolute -left-20 top-16 size-64 rounded-full bg-mauve/70" aria-hidden />
          <div className="pointer-events-none absolute -right-16 bottom-0 size-80 rounded-full bg-blush/70" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 sm:px-6 md:grid-cols-2 md:py-20">
            <div>
              <p className="mb-3 inline-block rounded-full bg-white px-4 py-1 text-xs font-bold text-accent-dark">
                Nền tảng giáo dục & quản lý tri thức
              </p>
              <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">
                Lưu trữ, học tập, kiểm tra và sáng tạo — <span className="text-accent-dark">một nơi duy nhất</span>.
              </h1>
              <p className="mt-4 max-w-lg text-lg text-plum-soft">
                EDUVERSE giúp bạn gom tài liệu, xây khóa học, tạo đề thi và học cùng trợ lý AI, theo nhịp riêng của bạn.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <LinkButton href="/register">Bắt đầu miễn phí</LinkButton>
                <LinkButton href="/login" variant="secondary">
                  Tôi đã có tài khoản
                </LinkButton>
              </div>
            </div>
            <div className="grid place-items-center">
              <Mascot size={260} className="ev-float" />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6" aria-labelledby="features">
          <h2 id="features" className="text-center text-3xl font-extrabold">
            Mọi thứ cho hành trình học tập
          </h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <li key={f.title} className="rounded-card border-2 border-blush/70 bg-white p-5">
                  <span className="mb-3 grid size-11 place-items-center rounded-2xl bg-mauve">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="font-extrabold">{f.title}</h3>
                  <p className="mt-1 text-sm text-plum-soft">{f.text}</p>
                </li>
              );
            })}
          </ul>
          <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-plum-soft">
            EDUVERSE đang được xây dựng theo từng đợt. Hiện tại đã có đăng nhập, phân quyền và bảng điều khiển; các phân hệ còn lại sẽ
            mở dần.
          </p>
        </section>
      </main>

      <footer className="border-t-2 border-blush/70 py-6 text-center text-sm text-plum-soft">
        © {new Date().getFullYear()} EDUVERSE
      </footer>
    </div>
  );
}
