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

/** 見出し行。aside は右端の件数など */
export function SectionTitle({ children, aside }: { children: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-3">
      <h2 className="text-[15px] font-bold tracking-tight">{children}</h2>
      {aside && <span className="shrink-0 font-mono text-[11px] text-muted">{aside}</span>}
    </div>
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

/** 返事を待っているあいだのひとこと */
export function Thinking({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center gap-2.5 py-1 text-sm text-muted">
      <span aria-hidden className="scan-dot h-1.5 w-1.5 rounded-full bg-accent" />
      {children}
    </p>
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
        {saved ? "ノートに保存済み ✓" : state?.status === "saving" ? "保存中…" : "ノートに保存"}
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
export const ArchiveIcon = icon(<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />);
export const CompareIcon = icon(<path d="M3 5h7v14H3zM14 5h7v14h-7zM12 3v18" />);
export const ChatIcon = icon(<path d="M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5" />);
