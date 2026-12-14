import { cn } from "@/lib/utils";

/** "Edu" – mascot riêng của EDUVERSE: chú mèo nhỏ đội mũ cử nhân. Thiết kế gốc, không dựa trên nhân vật có sẵn. */
export function Mascot({
  size = 120,
  mood = "happy",
  className,
}: {
  size?: number;
  mood?: "happy" | "thinking" | "sleepy";
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label="Edu, mascot của EDUVERSE"
      className={cn("shrink-0", className)}
    >
      {/* tai */}
      <path d="M52 78 L44 34 L88 62 Z" fill="#e9dce8" />
      <path d="M148 78 L156 34 L112 62 Z" fill="#e9dce8" />
      <path d="M56 70 L52 48 L74 62 Z" fill="#f1d4d9" />
      <path d="M144 70 L148 48 L126 62 Z" fill="#f1d4d9" />
      {/* thân + đầu */}
      <ellipse cx="100" cy="150" rx="46" ry="38" fill="#e9dce8" />
      <ellipse cx="100" cy="98" rx="64" ry="56" fill="#f8e5e9" stroke="#5b4652" strokeWidth="3" />
      {/* mũ cử nhân */}
      <path d="M44 56 L100 30 L156 56 L100 80 Z" fill="#5b4652" />
      <path d="M72 70 V86 C72 98 128 98 128 86 V70 L100 82 Z" fill="#5b4652" />
      <line x1="156" y1="56" x2="164" y2="86" stroke="#c2748b" strokeWidth="3" />
      <circle cx="164" cy="90" r="5" fill="#c2748b" />
      {/* mắt */}
      {mood === "sleepy" ? (
        <>
          <path d="M70 108 Q78 114 86 108" stroke="#5b4652" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M114 108 Q122 114 130 108" stroke="#5b4652" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx="78" cy="108" rx="7" ry={mood === "thinking" ? 5 : 8} fill="#5b4652" />
          <ellipse cx="122" cy="108" rx="7" ry={mood === "thinking" ? 5 : 8} fill="#5b4652" />
          <circle cx="80" cy="105" r="2.5" fill="#fff" />
          <circle cx="124" cy="105" r="2.5" fill="#fff" />
        </>
      )}
      {/* má hồng + mũi + miệng */}
      <ellipse cx="62" cy="124" rx="9" ry="5.5" fill="#c2748b" opacity=".35" />
      <ellipse cx="138" cy="124" rx="9" ry="5.5" fill="#c2748b" opacity=".35" />
      <path d="M96 120 L104 120 L100 126 Z" fill="#c2748b" />
      <path
        d={mood === "thinking" ? "M92 134 H108" : "M90 130 Q100 140 110 130"}
        stroke="#5b4652"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      {/* râu */}
      <g stroke="#5b4652" strokeWidth="2" strokeLinecap="round" opacity=".55">
        <line x1="40" y1="118" x2="58" y2="122" />
        <line x1="40" y1="130" x2="58" y2="128" />
        <line x1="160" y1="118" x2="142" y2="122" />
        <line x1="160" y1="130" x2="142" y2="128" />
      </g>
      {/* bàn chân */}
      <ellipse cx="78" cy="184" rx="16" ry="8" fill="#f1d4d9" />
      <ellipse cx="122" cy="184" rx="16" ry="8" fill="#f1d4d9" />
    </svg>
  );
}
