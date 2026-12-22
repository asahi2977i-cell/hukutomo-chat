import type { Verdict } from "@/lib/chatResponse";
import type { SaveState } from "@/lib/useNotes";

// 複数の画面で使う小さな部品。

const VERDICT_STYLES: Record<Verdict, string> = {
  アリ: "bg-ink text-white ring-ink",
  一晩考えよう: "bg-white text-ink ring-ink",
  今回は見送り: "bg-zinc-100 text-muted ring-zinc-200",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <span
      className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${VERDICT_STYLES[verdict]}`}
    >
      {verdict}
    </span>
  );
}

/** 「英字 // 日本語」の見出し行 */
export function SectionTitle({ en, ja, aside }: { en: string; ja: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-3">
      <h2 className="flex min-w-0 items-baseline gap-2">
        <span className="meta shrink-0 text-muted">{en} {"//"}</span>
        <span className="truncate text-[13px] font-bold tracking-tight">{ja}</span>
      </h2>
      {aside && <span className="meta shrink-0 text-muted">{aside}</span>}
    </div>
  );
}

/** 四隅のL字枠。inset は親からの距離 */
export function FinderCorners({ className = "inset-4 text-ink" }: { className?: string }) {
  const corner = "absolute h-3.5 w-3.5 border-current";
  return (
    <span aria-hidden className={`pointer-events-none absolute ${className}`}>
      <span className={`${corner} left-0 top-0 border-l border-t`} />
      <span className={`${corner} right-0 top-0 border-r border-t`} />
      <span className={`${corner} bottom-0 left-0 border-b border-l`} />
      <span className={`${corner} bottom-0 right-0 border-b border-r`} />
    </span>
  );
}

/** 写真の上を上下に走る青いスキャンライン。親は relative にする */
export function ScanLine() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <span className="scan-line absolute inset-0">
        <span className="absolute inset-x-0 top-0 h-px bg-accent shadow-[0_0_12px_2px_rgb(37_99_235/0.55)]" />
      </span>
    </span>
  );
}

const SCAN_STEPS = {
  garment: ["SCANNING GARMENT...", "READING DETAILS...", "TRACING ROOTS..."],
  care_tag: ["DECODING CARE TAG...", "READING SYMBOLS...", "ESTIMATING ERA..."],
  wardrobe: ["SCANNING GARMENT...", "MATCHING WITH ARCHIVE...", "BUILDING OUTFITS..."],
  compare: ["SCANNING ITEM A...", "SCANNING ITEM B...", "COMPARING..."],
  text: ["THINKING...", "SEARCHING ROOTS...", "WRITING..."],
} as const;
export type ScanKind = keyof typeof SCAN_STEPS;

/** 解析中の等幅ステータス。3つの文言をCSSだけで順に見せる */
export function ScanStatus({ kind }: { kind: ScanKind }) {
  return (
    <div role="status" className="flex items-center gap-2.5 py-1">
      <span className="sr-only">考え中</span>
      <span aria-hidden className="scan-dot h-1.5 w-1.5 rounded-full bg-accent" />
      <span aria-hidden className="meta relative block h-4 flex-1 text-accent">
        {SCAN_STEPS[kind].map((step, i) => (
          <span key={step} className="scan-step absolute left-0 top-0 whitespace-nowrap" style={{ animationDelay: `${i * 1.8}s` }}>
            {step}
          </span>
        ))}
      </span>
    </div>
  );
}

export function SaveButton({
  state,
  onSave,
  className = "",
}: {
  state?: SaveState;
  onSave: () => void;
  className?: string;
}) {
  const saved = state?.status === "saved";
  return (
    <div className={className}>
      <button
        type="button"
        onClick={onSave}
        disabled={saved || state?.status === "saving"}
        className={`h-11 w-full rounded-full border text-[13px] font-bold ${
          saved ? "border-accent/30 text-accent disabled:opacity-100" : "border-ink/15 bg-white"
        }`}
      >
        {saved ? "図鑑に保存済み ✓" : state?.status === "saving" ? "保存中…" : "服ノートに保存"}
      </button>
      {state?.status === "error" && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {state.message}
        </p>
      )}
    </div>
  );
}

type IconProps = { className?: string };
const icon = (path: React.ReactNode) =>
  function Icon({ className = "h-6 w-6" }: IconProps) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round">
        {path}
      </svg>
    );
  };

export const CameraIcon = icon(<><path d="M3 8h4l1.8-3h6.4L17 8h4v11H3z" /><circle cx="12" cy="13" r="3.6" /></>);
export const ScanIcon = icon(<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16" />);
export const ArchiveIcon = icon(<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />);
export const CompareIcon = icon(<path d="M3 5h7v14H3zM14 5h7v14h-7zM12 3v18" />);
export const ChatIcon = icon(<path d="M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5" />);
export const TagIcon = icon(<><path d="M6 3h12v18H6zM9 7h6" /><path d="M8.5 11h3v3h-3zM13.5 14h3l-.6-2.5h-1.6zM9 17.5h6" /></>);
export const HangerIcon = icon(<path d="M10 6a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6 1V10L3 16.5c-.8.6-.4 1.5.5 1.5h17c.9 0 1.3-.9.5-1.5L12 10" />);
