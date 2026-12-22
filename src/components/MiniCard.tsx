import { VERDICT_STYLES } from "@/components/NoteSheet";
import type { ChatCard } from "@/lib/chatResponse";

export type SaveState = { status: "saving" } | { status: "saved"; noteId: string };

/** 判定＆ルーツのミニカード。細い枠線と余白だけのシンプルな見た目 */
export function MiniCard({
  card,
  saveState,
  onSave,
}: {
  card: ChatCard;
  saveState?: SaveState;
  onSave: () => void;
}) {
  return (
    <div className="w-full max-w-[88%] rounded-2xl border border-zinc-200/80 bg-white/85 text-sm">
      <div className="flex flex-col items-start gap-2 px-4 pb-3 pt-3.5">
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${VERDICT_STYLES[card.verdict]}`}
        >
          {card.verdict}
        </span>
        <p className="text-[15px] font-bold leading-snug">{card.headline}</p>
      </div>
      <dl className="mx-4 flex flex-col gap-2.5 border-t border-line py-3 leading-relaxed">
        <div>
          <dt className="text-xs font-medium text-muted">ルーツ・元ネタ</dt>
          <dd className="mt-0.5">{card.story}</dd>
        </div>
        <div className="text-[13px] text-muted">
          <dt className="text-xs font-bold">サイズ・ひとこと</dt>
          <dd className="mt-0.5">{card.fitNote}</dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={onSave}
        disabled={!!saveState}
        className={`w-full rounded-b-2xl border-t border-line py-2.5 text-[13px] font-bold transition-colors active:bg-sub ${
          saveState?.status === "saved" ? "text-accent" : saveState ? "text-muted" : "text-ink"
        }`}
      >
        {saveState?.status === "saved" ? "保存済み ✓" : saveState?.status === "saving" ? "保存中…" : "ノートに保存"}
      </button>
    </div>
  );
}
